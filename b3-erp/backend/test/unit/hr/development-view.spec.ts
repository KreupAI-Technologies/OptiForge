import {
  activityRows,
  developmentSummary,
  planView,
  readinessRows,
} from '../../../src/modules/hr/development/development-view';

const now = new Date('2026-06-15T10:00:00Z');
const act = (o: Record<string, unknown>) => ({
  id: String(Math.random()),
  title: 'x',
  type: 'training',
  status: 'planned',
  cost: 0,
  ...o,
});

describe('development plan view', () => {
  it('is not started when no activity has begun', () => {
    const v = planView(
      {
        id: 'p',
        status: 'active',
        data: { targetDate: '2026-12-31', activities: [act({ endDate: '2026-09-01' })] },
      },
      now,
    );
    expect(v.status).toBe('not_started');
    expect(v.progress).toBe(0);
  });

  it('is on track with progress from completed activities, cancelled ignored', () => {
    const v = planView(
      {
        id: 'p',
        status: 'active',
        data: {
          targetDate: '2026-12-31',
          budget: 1000,
          activities: [
            act({ status: 'completed', cost: 300 }),
            act({ status: 'in_progress', cost: 200, endDate: '2026-07-01' }),
            act({ status: 'cancelled', cost: 900 }),
          ],
        },
      },
      now,
    );
    expect(v.status).toBe('on_track');
    expect(v.progress).toBe(50);
    expect(v.spent).toBe(500);
    expect(v.plannedCost).toBe(500);
    expect(v.overBudget).toBe(false);
  });

  it('is at risk when an open activity is overdue or the target date passed', () => {
    const overdue = planView(
      {
        id: 'p',
        status: 'active',
        data: {
          targetDate: '2026-12-31',
          activities: [act({ status: 'in_progress', endDate: '2026-06-01' })],
        },
      },
      now,
    );
    expect(overdue.status).toBe('at_risk');
    expect(overdue.overdueActivities).toHaveLength(1);
    const late = planView(
      {
        id: 'p',
        status: 'active',
        data: {
          targetDate: '2026-06-01',
          activities: [act({ status: 'completed' }), act({ status: 'planned' })],
        },
      },
      now,
    );
    expect(late.status).toBe('at_risk');
  });

  it('reports closed plans by their state and summarises', () => {
    const a = planView({ id: 'a', status: 'completed', data: {} }, now);
    const b = planView(
      {
        id: 'b',
        status: 'active',
        data: { budget: 100, activities: [act({ status: 'completed', cost: 40 })] },
      },
      now,
    );
    expect(a.status).toBe('completed');
    const s = developmentSummary([a, b]);
    expect(s).toMatchObject({
      total: 2,
      active: 1,
      completed: 1,
      onTrack: 1,
      avgProgress: 100,
      budget: 100,
      spent: 40,
    });
  });

  it('joins successors to talent and the active development plan', () => {
    const idp = planView(
      {
        id: 'i',
        status: 'active',
        data: {
          employeeCode: 'E1',
          skillGaps: [{ skill: 'Budgeting', currentLevel: 2, requiredLevel: 4 }],
          activities: [act({ title: 'MBA module', status: 'in_progress' })],
        },
      },
      now,
    );
    const rows = readinessRows(
      [
        {
          planId: 'pl',
          positionTitle: 'Plant Head',
          department: 'Ops',
          criticality: 'critical',
          successor: {
            employeeName: 'A',
            employeeCode: 'E1',
            readiness: '1_year',
            risk: 'low',
            priority: 1,
          },
          developmentNeeds: ['P&L'],
        },
      ],
      [idp],
      [
        {
          employeeCode: 'E1',
          performance: 'high',
          potential: 'high',
          box: 'Star',
          department: 'Ops',
          position: 'Manager',
        },
      ],
    );
    expect(rows[0]).toMatchObject({
      targetRole: 'Plant Head',
      currentRole: 'Manager',
      box: 'Star',
      gapAreas: ['P&L', 'Budgeting'],
    });
    expect(rows[0].developmentPlan?.openActivities).toEqual([
      { title: 'MBA module', status: 'in_progress', endDate: null },
    ]);
  });
});

describe('activity rows', () => {
  it('lists one activity type across plans with the host or plan mentor', () => {
    const p = planView(
      {
        id: 'p',
        status: 'active',
        data: {
          employeeName: 'A',
          mentorName: 'M',
          activities: [
            act({ type: 'mentoring', status: 'in_progress', endDate: '2026-06-01' }),
            act({ type: 'job_rotation', host: 'Quality' }),
          ],
        },
      },
      now,
    );
    const m = activityRows([p], 'mentoring', now);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ employeeName: 'A', host: 'M', overdue: true });
    expect(activityRows([p], 'job_rotation', now)[0].host).toBe('Quality');
  });
});
