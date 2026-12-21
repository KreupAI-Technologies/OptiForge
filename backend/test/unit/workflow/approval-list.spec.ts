import { ApprovalService } from '../../../src/modules/workflow/services/approval.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

/** GAP-23: the approvals list (my requests / waiting on me) and acting as yourself. */
describe('ApprovalService list and identity', () => {
  const approval = (p: Record<string, unknown>) => ({
    id: 'a1',
    status: 'pending',
    currentStep: 1,
    createdBy: 'u-req',
    steps: [
      { id: 's1', stepNumber: 1, status: 'pending', approverId: 'u-boss' },
      { id: 's2', stepNumber: 2, status: 'pending', approverId: 'u-cfo' },
    ],
    ...p,
  });
  const make = (rows: any[]) => {
    const approvals = {
      find: jest.fn().mockResolvedValue(rows),
      findOne: jest.fn(async ({ where }) => rows.find((r) => r.id === where.id)),
      save: jest.fn(async (r) => r),
    };
    const steps = { save: jest.fn(async (r) => r), count: jest.fn().mockResolvedValue(1) };
    const service = new ApprovalService(
      approvals as any,
      steps as any,
      {} as any,
      {} as any,
      { emit: jest.fn() } as any,
      {} as any,
      {} as any,
    );
    return { service, approvals, steps };
  };
  const as = <T>(userId: string, fn: () => Promise<T>) =>
    TenantContext.run(
      { companyId: 'co', userId, username: `${userId}-name`, isSystemAdmin: false },
      fn,
    );

  it('scope mine asks for what the user raised', async () => {
    const { service, approvals } = make([approval({})]);
    await service.listApprovals(['u-req', 'req'], { scope: 'mine', status: 'pending' });
    const where = approvals.find.mock.calls[0][0].where;
    expect(where.status).toBe('pending');
    expect(where.createdBy.value).toEqual(['u-req', 'req']);
  });

  it('scope mine with no signed-in user lists nothing', async () => {
    const { service, approvals } = make([approval({})]);
    expect(await service.listApprovals([], { scope: 'mine' })).toEqual([]);
    expect(approvals.find).not.toHaveBeenCalled();
  });

  it('scope to_me keeps approvals whose current step waits on the user', async () => {
    const rows = [
      approval({ id: 'a1' }),
      approval({ id: 'a2', currentStep: 2 }),
      approval({ id: 'a3', status: 'approved' }),
    ];
    const { service } = make(rows);
    expect((await service.listApprovals(['u-boss'], { scope: 'to_me' })).map((a) => a.id)).toEqual([
      'a1',
    ]);
    expect((await service.listApprovals(['u-cfo'], { scope: 'to_me' })).map((a) => a.id)).toEqual([
      'a2',
    ]);
  });

  it('a signed-in user can only decide their own step', async () => {
    const { service } = make([approval({})]);
    await expect(
      as('u-other', () => service.processAction('a1', 'u-boss', 'approve')),
    ).rejects.toThrow(/No pending approval/);
    const r = await as('u-boss', () => service.processAction('a1', 'ignored', 'approve'));
    expect(r.steps[0].status).toBe('approved');
  });
});
