import { ForbiddenException } from '@nestjs/common';
import { ChangeOrdersController } from '../../../src/modules/project-management/controllers/change-orders.controller';
import { PmResourceAllocationsService } from '../../../src/modules/project-management/services/pm-resource-allocations.service';

describe('change-order bulk endpoint permissions', () => {
  const service = { bulk: jest.fn().mockResolvedValue({ done: [], failed: [] }) };
  const controller = new ChangeOrdersController(service as any);
  const user = (permissions: string[]) => ({
    user: { id: 'u1', isSystemAdmin: false, permissions },
  });

  beforeEach(() => service.bulk.mockClear());

  it('needs PROJECT_APPROVE to approve or reject and PROJECT_DELETE to delete', async () => {
    const creator = user(['PROJECT_CREATE']);
    for (const action of ['approve', 'reject', 'delete'] as const) {
      expect(() => controller.bulk({ action, ids: ['a'] }, creator)).toThrow(ForbiddenException);
    }
    expect(service.bulk).not.toHaveBeenCalled();
    await controller.bulk({ action: 'submit', ids: ['a'] }, creator);
    await controller.bulk({ action: 'approve', ids: ['a'] }, user(['PROJECT_APPROVE']));
    await controller.bulk({ action: 'delete', ids: ['a'] }, user(['PROJECT_*']));
    await controller.bulk(
      { action: 'reject', ids: ['a'] },
      { user: { id: 'admin', isSystemAdmin: true, permissions: [] } },
    );
    expect(service.bulk).toHaveBeenCalledTimes(4);
  });
});

describe('resource over-allocation conflicts', () => {
  const alloc = (
    id: string,
    pct: number,
    start: string,
    end: string,
    extra: Record<string, unknown> = {},
  ) => ({
    id,
    resourceName: 'Asha',
    allocation: pct,
    startDate: start,
    endDate: end,
    projectName: `P-${id}`,
    status: 'active',
    ...extra,
  });
  const svc = (rows: any[]) =>
    new PmResourceAllocationsService({ find: jest.fn().mockResolvedValue(rows) } as any);

  it('reports three overlapping 40% bookings as 120%', async () => {
    const out = await svc([
      alloc('a', 40, '2026-01-01', '2026-01-31'),
      alloc('b', 40, '2026-01-10', '2026-01-31'),
      alloc('c', 40, '2026-01-15', '2026-02-10'),
    ]).conflicts();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      totalAllocation: 120,
      overlapStart: '2026-01-15',
      overlapEnd: '2026-01-31',
    });
    expect(out[0].allocations.map((a) => a.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('keeps pairwise conflicts and skips fully acknowledged groups', async () => {
    const pair = await svc([
      alloc('a', 60, '2026-01-01', '2026-01-31'),
      alloc('b', 60, '2026-01-01', '2026-01-31'),
    ]).conflicts();
    expect(pair).toHaveLength(1);
    expect(pair[0].totalAllocation).toBe(120);

    const acked = await svc([
      alloc('a', 40, '2026-01-01', '2026-01-31', { acknowledgedOverlaps: ['b', 'c'] }),
      alloc('b', 40, '2026-01-01', '2026-01-31', { acknowledgedOverlaps: ['c'] }),
      alloc('c', 40, '2026-01-01', '2026-01-31'),
    ]).conflicts();
    expect(acked).toEqual([]);
  });

  it('does not flag bookings that never overlap together', async () => {
    const out = await svc([
      alloc('a', 40, '2026-01-01', '2026-01-10'),
      alloc('b', 40, '2026-01-11', '2026-01-20'),
      alloc('c', 40, '2026-01-01', '2026-01-20'),
    ]).conflicts();
    expect(out).toEqual([]);
  });
});
