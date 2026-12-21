import {
  workflowDayKpi,
  workflowTypeKpis,
  WorkflowRun,
} from '../../../src/modules/workflow/services/workflow-kpis';

const now = new Date(2026, 11, 19, 15, 0, 0);
const at = (daysAgo: number, hour = 10) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d;
};

const runs: WorkflowRun[] = [
  {
    workflowType: 'PO',
    startTime: at(0, 9),
    endTime: at(0, 11),
    totalDuration: 2,
    rejected: false,
    slaStatus: 'met',
  },
  {
    workflowType: 'PO',
    startTime: at(1),
    endTime: at(0, 12),
    totalDuration: 26,
    rejected: true,
    slaStatus: 'breached',
  },
  { workflowType: 'PO', startTime: at(0, 9), rejected: false, slaStatus: 'met' },
  {
    workflowType: 'PO',
    startTime: at(10),
    endTime: at(9),
    totalDuration: 24,
    rejected: false,
    slaStatus: 'met',
  },
  { workflowType: 'Leave', startTime: at(3), rejected: false, slaStatus: 'met' },
];

describe('workflowTypeKpis', () => {
  it('groups runs by type with counts, rates and durations', () => {
    const [po, leave] = workflowTypeKpis(runs, now);
    expect(po).toMatchObject({
      workflowType: 'PO',
      total: 4,
      completed: 3,
      approved: 2,
      rejected: 1,
      pending: 1,
      approvalRate: 66.7,
      slaComplianceRate: 75,
      averageHours: 17.3,
      minHours: 2,
      maxHours: 26,
      startedLast7Days: 3,
      startedPrior7Days: 1,
    });
    expect(po.lastStartedAt).toBe(at(0, 9).toISOString());
    expect(leave).toMatchObject({
      total: 1,
      completed: 0,
      approvalRate: null,
      averageHours: null,
      minHours: null,
    });
  });

  it('returns nothing for no runs', () => {
    expect(workflowTypeKpis([], now)).toEqual([]);
  });
});

describe('workflowDayKpi', () => {
  it('counts what started and ended today and the busiest hour', () => {
    expect(workflowDayKpi(runs, now)).toEqual({
      startedToday: 2,
      completedToday: 2,
      rejectedToday: 1,
      busiestHour: 9,
    });
  });

  it('has no busiest hour when nothing started today', () => {
    expect(workflowDayKpi([], now).busiestHour).toBeNull();
  });
});
