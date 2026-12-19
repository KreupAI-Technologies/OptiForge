import { resourceDashboard } from './resource-dashboard';
import type { ResourceAllocation, ResourceConflict, ResourceRequest } from '@/services/pm-planning.service';

const alloc = (p: Partial<ResourceAllocation>): ResourceAllocation => ({
  id: 'x', allocatedHours: 0, allocation: 50, status: 'active', ...p,
});

describe('resourceDashboard', () => {
  it('loads, roles, projects, upcoming and requests', () => {
    const d = resourceDashboard(
      [
        alloc({ id: '1', resourceId: 'a', resourceName: 'Asha Rao', role: 'Welder', projectName: 'P1', allocation: 80, startDate: '2026-01-01', endDate: '2026-12-31' }),
        alloc({ id: '2', resourceId: 'a', resourceName: 'Asha Rao', role: 'Welder', projectName: 'P2', allocation: 40, startDate: '2026-01-01' }),
        alloc({ id: '3', resourceId: 'b', resourceName: 'Ben', role: 'Fitter', projectName: 'P1', allocation: 50, startDate: '2026-06-01', endDate: '2026-12-31' }),
        alloc({ id: '4', resourceId: 'c', resourceName: 'Chen', role: 'Fitter', projectName: 'P3', allocation: 100, startDate: '2026-06-03' }),
        alloc({ id: '5', resourceId: 'd', status: 'completed', allocation: 100 }),
      ],
      [{ severity: 'High' } as ResourceConflict, { severity: 'Low' } as ResourceConflict],
      [{ status: 'pending', priority: 'High' } as ResourceRequest, { status: 'approved', priority: 'High' } as ResourceRequest],
      10,
      '2026-06-01',
    );
    expect(d).toMatchObject({ people: 10, allocatedNow: 2, avgUtilization: 85, overbooked: 1, conflicts: 2, highConflicts: 1, pendingRequests: 1, urgentRequests: 1 });
    expect(d.byRole.find((r) => r.name === 'Welder')).toMatchObject({ allocated: 100, over: 20, available: 0 });
    expect(d.byProject).toEqual([{ name: 'P1', value: 1.3 }, { name: 'P2', value: 0.4 }]);
    expect(d.upcoming).toEqual([expect.objectContaining({ name: 'Chen', inDays: 2, allocation: 100 })]);
  });
});
