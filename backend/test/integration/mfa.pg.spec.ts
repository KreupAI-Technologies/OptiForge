import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { DataSource, Repository } from 'typeorm';
import { User } from '../../src/modules/it-admin/entities/user.entity';
import { MfaService } from '../../src/modules/auth/mfa/mfa.service';
import { currentStep, totpAt } from '../../src/modules/auth/mfa/totp';

/**
 * Two-factor sign-in against a real PostgreSQL (atomic replay protection,
 * recovery codes, lockout). Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('MfaService on a real PostgreSQL', () => {
  let ds: DataSource;
  let users: Repository<User>;
  let mfa: MfaService;
  const jwt = new JwtService({ secret: 'access-secret' });
  const env: Record<string, string> = { JWT_SECRET: 'access-secret' };
  const config = { get: (k: string, d?: string) => env[k] ?? d } as unknown as ConfigService;
  const admin = { isSystemAdmin: true, roles: ['SUPER_ADMIN'], permissions: ['*'] };
  const clerk = { isSystemAdmin: false, roles: ['SALES'], permissions: ['SALES_VIEW'] };

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [__dirname + '/../../src/modules/it-admin/entities/*.entity.ts'],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    users = ds.getRepository(User);
    mfa = new MfaService(users, jwt, config);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  let n = 0;
  const newUser = async () => {
    n++;
    return users.save(
      users.create({
        username: `user${n}`,
        email: `user${n}@example.test`,
        passwordHash: 'x',
        firstName: 'U',
        lastName: String(n),
        fullName: `U ${n}`,
      } as Partial<User>),
    );
  };

  /** Enrol a user through setup + enable; returns secret and recovery codes. */
  const enrol = async (userId: string) => {
    const setup = await mfa.beginSetup({ userId });
    const step = currentStep();
    const { recoveryCodes } = await mfa.enable(setup.setupToken, totpAt(setup.secret, step));
    return { secret: setup.secret, recoveryCodes, enabledStep: step };
  };

  it('asks admins without MFA to enrol, and lets others in on password', async () => {
    const u = await newUser();
    expect(await mfa.challengeFor(u.id, admin)).toMatchObject({ mfaSetupRequired: true });
    expect(await mfa.challengeFor(u.id, clerk)).toBeNull();
  });

  it('enrols from the login enrolment token, stores the secret encrypted, and then requires a code', async () => {
    const u = await newUser();
    const challenge = (await mfa.challengeFor(u.id, admin)) as any;
    const setup = await mfa.beginSetup({ mfaToken: challenge.mfaToken });
    expect(setup.otpauthUrl).toContain(`secret=${setup.secret}`);

    const { userId, recoveryCodes } = await mfa.enable(
      setup.setupToken,
      totpAt(setup.secret, currentStep()),
    );
    expect(userId).toBe(u.id);
    expect(recoveryCodes).toHaveLength(10);

    const stored = await users.findOneByOrFail({ id: u.id });
    expect(stored.twoFactorSecret).toMatch(/^v1:/);
    expect(stored.twoFactorSecret).not.toContain(setup.secret);
    expect(stored.twoFactorBackupCodes).not.toContain(recoveryCodes[0]);

    // Even a non-admin who enrolled gets a code prompt.
    expect(await mfa.challengeFor(u.id, clerk)).toMatchObject({ mfaRequired: true });
    await expect(mfa.beginSetup({ userId: u.id })).rejects.toThrow(/already/);
  });

  it('does not accept the login token for anything but login, or as an access token', async () => {
    const u = await newUser();
    const { mfaToken } = (await mfa.challengeFor(u.id, admin)) as any;
    await expect(mfa.verifyLogin(mfaToken, '000000')).rejects.toThrow(/Wrong MFA token/);
    expect(() => jwt.verify(mfaToken)).toThrow(); // different signing key
  });

  it('accepts a fresh code once; the same code cannot be replayed, even concurrently', async () => {
    const u = await newUser();
    const { secret, enabledStep } = await enrol(u.id);
    // The enrolment used the current step, so wait for the code of the next.
    const nextStep = enabledStep + 1;
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(nextStep * 30_000 + 1_000);
    try {
      const code = totpAt(secret, nextStep);
      const token = () => (mfa.challengeFor(u.id, admin) as Promise<any>).then((c) => c.mfaToken);
      const [a, b] = await Promise.allSettled([
        token().then((t) => mfa.verifyLogin(t, code)),
        token().then((t) => mfa.verifyLogin(t, code)),
      ]);
      expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected']);
      await expect(mfa.verifyLogin(await token(), code)).rejects.toThrow(/not valid/);
    } finally {
      nowSpy.mockRestore();
    }
  });

  it('accepts each recovery code once', async () => {
    const u = await newUser();
    const { recoveryCodes } = await enrol(u.id);
    const token = async () => ((await mfa.challengeFor(u.id, admin)) as any).mfaToken;
    await expect(mfa.verifyLogin(await token(), recoveryCodes[3].toLowerCase())).resolves.toBe(
      u.id,
    );
    await expect(mfa.verifyLogin(await token(), recoveryCodes[3])).rejects.toThrow(/not valid/);
    expect((await mfa.status(u.id, admin)).recoveryCodesLeft).toBe(9);
  });

  it('locks the account after five wrong codes', async () => {
    const u = await newUser();
    const { secret } = await enrol(u.id);
    const token = async () => ((await mfa.challengeFor(u.id, admin)) as any).mfaToken;
    for (let i = 0; i < 5; i++) {
      await expect(mfa.verifyLogin(await token(), 'WRONG-CODE')).rejects.toThrow(/not valid/);
    }
    const good = totpAt(secret, currentStep() + 1);
    await expect(mfa.verifyLogin(await token(), good)).rejects.toThrow(/Too many attempts/);
  });

  it('lets a non-admin turn MFA off with a code, but not an admin', async () => {
    const u = await newUser();
    const { secret, enabledStep } = await enrol(u.id);
    await expect(mfa.disable(u.id, totpAt(secret, enabledStep), admin)).rejects.toThrow(/required/);
    const nowSpy = jest.spyOn(Date, 'now').mockReturnValue((enabledStep + 1) * 30_000 + 1_000);
    try {
      await mfa.disable(u.id, totpAt(secret, enabledStep + 1), clerk);
    } finally {
      nowSpy.mockRestore();
    }
    expect(await mfa.challengeFor(u.id, clerk)).toBeNull();
  });

  it('can be switched off for admins by configuration', async () => {
    const u = await newUser();
    env.MFA_REQUIRED_FOR_ADMINS = 'false';
    try {
      expect(await mfa.challengeFor(u.id, admin)).toBeNull();
    } finally {
      delete env.MFA_REQUIRED_FOR_ADMINS;
    }
  });
});
