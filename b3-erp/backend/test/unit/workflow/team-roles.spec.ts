import { DEFAULT_TEAM_ROLES, teamRoles } from '../../../src/modules/workflow/services/role-members';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { NotificationService } from '../../../src/modules/workflow/services/notification.service';

describe('workflow teams', () => {
  it('maps a team to RBAC roles, with per-deployment overrides', () => {
    expect(teamRoles('procurement')).toEqual(DEFAULT_TEAM_ROLES.procurement);
    expect(teamRoles('sales', { WORKFLOW_TEAM_ROLES: '{"sales":["SALES_HEAD"]}' })).toEqual([
      'SALES_HEAD',
    ]);
    expect(teamRoles('sales', { WORKFLOW_TEAM_ROLES: 'not json' })).toEqual(
      DEFAULT_TEAM_ROLES.sales,
    );
    expect(teamRoles('stores')).toEqual(['STORES']);
  });

  it('notifies role holders once each, and admins when nobody holds the roles', async () => {
    const queue = { add: jest.fn() };
    const prefs = { find: jest.fn().mockResolvedValue([]) };
    const holders: Record<string, string[]> = { SALES_MANAGER: ['u-sales'], ADMIN: ['u-admin'] };
    const qb: any = {
      innerJoin: () => qb,
      select: () => qb,
      andWhere: () => qb,
      where: (_sql: string, p: { wanted: string[] }) => ((qb.wanted = p.wanted), qb),
      getRawMany: async () =>
        qb.wanted.flatMap((r: string) => (holders[r] ?? []).map((userId) => ({ userId }))),
    };
    const dataSource = { getRepository: () => ({ createQueryBuilder: () => qb }) };
    const service = new NotificationService(
      queue as any,
      {} as any,
      prefs as any,
      {} as any,
      {} as any,
      {} as any,
      dataSource as any,
    );

    await TenantContext.run({ companyId: 'c1' } as any, async () => {
      await service.notifyTeam('sales', {
        title: 'Order confirmed',
        message: 'SO-1',
        priority: 'normal',
      });
      await service.notifyTeam('quality', {
        title: 'QC failed',
        message: 'GRN-1',
        priority: 'high',
      });
    });
    const users = queue.add.mock.calls
      .filter(([name]) => name === 'create-in-app-notification')
      .map(([, d]) => d.userId);
    expect(users).toEqual(['u-sales', 'u-admin']);
    expect(queue.add.mock.calls.some(([name]) => name === 'send-team-notification')).toBe(false);
  });
});
