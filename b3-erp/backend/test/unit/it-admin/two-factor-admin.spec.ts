import { twoFactorRows, twoFactorSummary } from '../../../src/modules/it-admin/services/two-factor';
import { isMfaEnrolled, roleRequiresMfa } from '../../../src/modules/auth/mfa/mfa-policy';

const u = (over: Partial<Parameters<typeof twoFactorRows>[0][0]>) => ({
  id: 'u',
  name: 'User',
  username: 'user',
  email: null,
  status: 'Active',
  enrolled: false,
  requiredByRole: false,
  recoveryCodesLeft: 0,
  lastLoginAt: null,
  ...over,
});

describe('two-factor admin rules', () => {
  it('only a stored secret counts as enrolled', () => {
    expect(isMfaEnrolled({ twoFactorEnabled: true, twoFactorSecret: null })).toBe(false);
    expect(isMfaEnrolled({ twoFactorEnabled: true, twoFactorSecret: 'sealed' })).toBe(true);
    expect(isMfaEnrolled({ twoFactorEnabled: false, twoFactorSecret: 'sealed' })).toBe(false);
  });

  it('requires two-factor for admin roles unless the server switches it off', () => {
    const read = (env: Record<string, string>) => (k: string) => env[k];
    expect(roleRequiresMfa(read({}), { roles: ['admin'] })).toBe(true);
    expect(roleRequiresMfa(read({}), { roles: ['MANAGER'] })).toBe(false);
    expect(roleRequiresMfa(read({}), { permissions: ['*'] })).toBe(true);
    expect(
      roleRequiresMfa(read({ MFA_REQUIRED_FOR_ADMINS: 'false' }), { isSystemAdmin: true }),
    ).toBe(false);
    expect(
      roleRequiresMfa(read({ MFA_REQUIRED_ROLES: 'FINANCE_HEAD' }), { roles: ['finance_head'] }),
    ).toBe(true);
  });

  it('lists required-but-missing first and flags low recovery codes', () => {
    const rows = twoFactorRows(
      [
        u({ id: 'a', name: 'Ann', enrolled: true, recoveryCodesLeft: 2 }),
        u({ id: 'b', name: 'Bob' }),
        u({ id: 'c', name: 'Cid', requiredByRole: true }),
      ],
      false,
    );
    expect(rows.map((r) => [r.id, r.state])).toEqual([
      ['c', 'required_missing'],
      ['b', 'optional_missing'],
      ['a', 'set_up'],
    ]);
    expect(rows.find((r) => r.id === 'a')!.lowRecoveryCodes).toBe(true);
    expect(twoFactorSummary(rows)).toEqual({
      users: 3,
      setUp: 1,
      requiredMissing: 1,
      lowRecoveryCodes: 1,
    });
  });

  it('company-wide requirement makes every missing user required', () => {
    const rows = twoFactorRows([u({ id: 'b' })], true);
    expect(rows[0]).toMatchObject({ required: true, state: 'required_missing' });
  });
});
