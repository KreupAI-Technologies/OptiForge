import { effectiveGrants } from '../../../src/modules/auth/auth.service';

const now = new Date('2026-12-20T12:00:00Z');
const role = (code: string, perms: string[], extra: Record<string, unknown> = {}) => ({
  code,
  status: 'Active',
  rolePermissions: perms.map((p) => ({
    isGranted: true,
    permission: { code: p, status: 'Active' },
  })),
  ...extra,
});

describe('effectiveGrants', () => {
  it('counts only active, in-date assignments of active roles', () => {
    const { roles, permissions } = effectiveGrants(
      [
        { status: 'Active', role: role('SALES', ['SALES_VIEW']) },
        { status: 'Inactive', role: role('FIN', ['FINANCE_VIEW']) }, // revoked
        { status: 'Active', effectiveUntil: '2026-12-01', role: role('OLD', ['HR_VIEW']) }, // ended
        { status: 'Active', effectiveFrom: '2027-01-01', role: role('NEXT', ['ADMIN_VIEW']) }, // not yet
        { status: 'Active', role: role('OFF', ['PROJECT_VIEW'], { status: 'Inactive' }) }, // role switched off
      ],
      now,
    );
    expect(roles).toEqual(['SALES']);
    expect([...permissions]).toEqual(['SALES_VIEW']);
  });

  it('skips role permissions that are not granted, expired or inactive', () => {
    const { permissions } = effectiveGrants(
      [
        {
          status: 'Active',
          role: {
            code: 'MIX',
            status: 'Active',
            rolePermissions: [
              { isGranted: true, permission: { code: 'A', status: 'Active' } },
              { isGranted: false, permission: { code: 'B', status: 'Active' } },
              {
                isGranted: true,
                expiresAt: '2026-12-19',
                permission: { code: 'C', status: 'Active' },
              },
              { isGranted: true, permission: { code: 'D', status: 'Inactive' } },
            ],
          },
        },
      ],
      now,
    );
    expect([...permissions]).toEqual(['A']);
  });
});
