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
