import {
  base32Decode,
  base32Encode,
  otpauthUrl,
  totpAt,
  verifyTotp,
} from '../../../src/modules/auth/mfa/totp';
import { SecretBox } from '../../../src/modules/auth/mfa/secret-box';
import { JwtStrategy } from '../../../src/modules/auth/strategies/jwt.strategy';

// RFC 6238 appendix B, SHA-1 key "12345678901234567890" (last 6 of 8 digits).
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));
const VECTORS: Array<[number, string]> = [
  [59, '287082'],
  [1111111109, '081804'],
  [1111111111, '050471'],
  [1234567890, '005924'],
  [2000000000, '279037'],
  [20000000000, '353130'],
];

describe('TOTP (RFC 6238)', () => {
  it.each(VECTORS)('t=%i -> %s', (t, code) => {
    expect(totpAt(RFC_SECRET, Math.floor(t / 30))).toBe(code);
  });

  it('round-trips base32', () => {
    expect(base32Decode(RFC_SECRET).toString()).toBe('12345678901234567890');
  });

  it('accepts one step of drift, refuses more and refuses replays', () => {
    const nowMs = 1111111111 * 1000;
    const step = Math.floor(1111111111 / 30);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step - 1), { nowMs })).toBe(step - 1);
    expect(verifyTotp(RFC_SECRET, totpAt(RFC_SECRET, step + 2), { nowMs })).toBeNull();
    expect(verifyTotp(RFC_SECRET, '050471', { nowMs, lastUsedStep: step })).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abc', { nowMs })).toBeNull();
  });

  it('builds an otpauth URI', () => {
    expect(otpauthUrl('ABC', 'a@b.c', 'ManufacturingOS')).toBe(
      'otpauth://totp/ManufacturingOS%3Aa%40b.c?secret=ABC&issuer=ManufacturingOS&algorithm=SHA1&digits=6&period=30',
    );
  });
});

describe('SecretBox', () => {
  it('encrypts and decrypts, and fails with another key', () => {
    const box = new SecretBox({ fallbackSecret: 'jwt-secret' });
    const sealed = box.seal('JBSWY3DPEHPK3PXP');
    expect(sealed).not.toContain('JBSWY3DPEHPK3PXP');
    expect(sealed.length).toBeLessThanOrEqual(100); // fits it_users.twoFactorSecret
    expect(box.open(sealed)).toBe('JBSWY3DPEHPK3PXP');
    expect(() => new SecretBox({ fallbackSecret: 'other' }).open(sealed)).toThrow();
  });

  it('rejects a short explicit key', () => {
    expect(() => new SecretBox({ encryptionKey: 'abcd' })).toThrow(/32 bytes/);
  });
});

describe('JwtStrategy', () => {
  const sessions = { isActive: jest.fn(async (sid: string) => sid === 'open') };
  const current: Record<string, any> = {
    u: {
      permissions: ['SALES_VIEW'],
      isSystemAdmin: false,
      companyId: 'c1',
      employeeId: null,
      mustChangePassword: false,
      status: 'Active',
    },
    blocked: {
      permissions: ['*'],
      isSystemAdmin: true,
      companyId: null,
      employeeId: null,
      mustChangePassword: false,
      status: 'Suspended',
    },
  };
  const auth = {
    currentIdentity: jest.fn(async (id: string) => current[id] ?? null),
    assertNetworkAllowed: jest.fn(async () => undefined),
  };
  const REQ = { ip: '203.0.113.5' };
  const strategy = new JwtStrategy({ get: () => 'secret' } as any, sessions as any, auth as any);
  it('refuses refresh and MFA-step tokens as access tokens', async () => {
    await expect(
      strategy.validate(REQ, { sub: 'u', type: 'refresh', sid: 'open' }),
    ).rejects.toThrow();
    await expect(
      strategy.validate(REQ, { sub: 'u', type: 'mfa-login', sid: 'open' }),
    ).rejects.toThrow();
    await expect(
      strategy.validate(REQ, { sub: 'u', username: 'x', sid: 'open' }),
    ).resolves.toMatchObject({
      id: 'u',
      username: 'x',
      sid: 'open',
    });
  });

  it('uses the roles and company the user has now, not the ones in the token', async () => {
    await expect(
      strategy.validate(REQ, {
        sub: 'u',
        username: 'x',
        sid: 'open',
        permissions: ['*'],
        isSystemAdmin: true,
        companyId: 'other',
      }),
    ).resolves.toMatchObject({
      permissions: ['SALES_VIEW'],
      isSystemAdmin: false,
      companyId: 'c1',
    });
    await expect(
      strategy.validate(REQ, { sub: 'blocked', username: 'b', sid: 'open' }),
    ).rejects.toThrow(/session has ended/);
    await expect(
      strategy.validate(REQ, { sub: 'deleted', username: 'd', sid: 'open' }),
    ).rejects.toThrow(/session has ended/);
  });

  it('refuses a token whose session has ended, or that names none', async () => {
    await expect(strategy.validate(REQ, { sub: 'u', username: 'x', sid: 'ended' })).rejects.toThrow(
      /session has ended/,
    );
    await expect(strategy.validate(REQ, { sub: 'u', username: 'x' })).rejects.toThrow(
      /session has ended/,
    );
  });
});
