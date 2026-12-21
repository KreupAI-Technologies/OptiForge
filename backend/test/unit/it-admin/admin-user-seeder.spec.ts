import { resolveInitialAdminPassword } from '../../../src/modules/it-admin/services/admin-user-seeder.service';

describe('resolveInitialAdminPassword', () => {
  it('uses INITIAL_ADMIN_PASSWORD when supplied', () => {
    expect(
      resolveInitialAdminPassword({
        INITIAL_ADMIN_PASSWORD: 'a-long-secret-123',
        NODE_ENV: 'production',
      }),
    ).toEqual({
      password: 'a-long-secret-123',
      generated: false,
    });
  });

  it('rejects a short INITIAL_ADMIN_PASSWORD', () => {
    expect(() => resolveInitialAdminPassword({ INITIAL_ADMIN_PASSWORD: 'Admin@123' })).toThrow(
      /12 characters/,
    );
  });

  it('creates no admin in production without a supplied password', () => {
    expect(resolveInitialAdminPassword({ NODE_ENV: 'production' })).toBeNull();
  });

  it('generates a random one-time password elsewhere', () => {
    const a = resolveInitialAdminPassword({ NODE_ENV: 'development' });
    const b = resolveInitialAdminPassword({});
    expect(a?.generated).toBe(true);
    expect(a!.password.length).toBeGreaterThanOrEqual(16);
    expect(a!.password).not.toBe(b!.password);
    expect(a!.password).not.toBe('Admin@123');
  });
});

describe('AdminUserSeederService with an existing admin', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const bcrypt = require('bcryptjs');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const {
    AdminUserSeederService,
  } = require('../../../src/modules/it-admin/services/admin-user-seeder.service');

  it('flags the legacy default password after the promotion save, so the save cannot undo it', async () => {
    const calls: string[] = [];
    const existing = { id: 'admin-1', isSystemAdmin: false, mustChangePassword: false };
    const legacyHash = await bcrypt.hash('Admin@123', 4);
    const userRepository: any = {
      findOne: jest.fn().mockResolvedValue(existing),
      save: jest.fn(async () => calls.push('save')),
      update: jest.fn(async (_id: string, patch: any) =>
        calls.push(`update:${JSON.stringify(patch)}`),
      ),
      createQueryBuilder: jest.fn(() => {
        const qb: any = {};
        qb.addSelect = jest.fn().mockReturnValue(qb);
        qb.where = jest.fn().mockReturnValue(qb);
        qb.getOne = jest.fn().mockResolvedValue({ id: 'admin-1', passwordHash: legacyHash });
        return qb;
      }),
    };
    const roleRepository: any = { findOne: jest.fn().mockResolvedValue(null) };
    const seeder = new AdminUserSeederService(userRepository, roleRepository, {} as any);

    await seeder.seedAdminUser();

    expect(calls).toEqual(['save', 'update:{"mustChangePassword":true}']);
  });
});
