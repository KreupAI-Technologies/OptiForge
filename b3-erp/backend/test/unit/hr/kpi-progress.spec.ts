import {
  kpiProgress,
  kpiStatus,
  kpiSummary,
  parseTarget,
} from '../../../src/modules/hr/performance/kpi-progress';

describe('kpi progress', () => {
  it('reads targets written with units', () => {
    expect(parseTarget('₹1,20,000')).toBe(120000);
    expect(parseTarget('95%')).toBe(95);
    expect(parseTarget('')).toBeNull();
  });

  it('measures against the target by target type', () => {
    expect(kpiProgress(45, 60)).toBe(75);
    expect(kpiProgress(2, 4, 'lower_better')).toBe(200);
    expect(kpiProgress(8, 4, 'lower_better')).toBe(50);
    expect(kpiProgress(50, null, 'target_range', { min: 40, max: 60 })).toBe(100);
    expect(kpiProgress(30, null, 'target_range', { min: 40, max: 60 })).toBe(75);
    expect(kpiProgress(null, 10)).toBeNull();
    expect(kpiProgress(5, 0)).toBeNull();
  });

  it('derives status from achievement and due date', () => {
    expect(kpiStatus(null, null)).toBe('not-started');
    expect(kpiStatus(100, '2026-01-01')).toBe('completed');
    expect(kpiStatus(80, '2026-01-01', '2026-02-01')).toBe('missed');
    expect(kpiStatus(null, '2026-01-01', '2026-02-01')).toBe('missed');
    expect(kpiStatus(40, '2026-12-31', '2026-02-01')).toBe('at-risk');
    expect(kpiStatus(60, null)).toBe('on-track');
  });

  it('summarises with weights, capping over-achievement at 100', () => {
    const s = kpiSummary([
      {
        employeeId: 'a',
        employeeName: 'Asha',
        department: 'Sales',
        period: 'Q1',
        weightage: 3,
        progress: 150,
        status: 'completed',
      },
      {
        employeeId: 'a',
        employeeName: 'Asha',
        department: 'Sales',
        period: 'Q2',
        weightage: 1,
        progress: 40,
        status: 'at-risk',
      },
      {
        employeeId: 'b',
        employeeName: 'Ravi',
        department: null,
        period: 'Q1',
        weightage: null,
        progress: null,
        status: 'not-started',
      },
      {
        employeeId: 'c',
        employeeName: 'Mo',
        department: 'Ops',
        period: 'Q1',
        weightage: 2,
        progress: 90,
        status: 'on-track',
      },
    ]);
    expect(s).toMatchObject({
      total: 4,
      measured: 3,
      completed: 1,
      onTrack: 1,
      atRisk: 1,
      notStarted: 1,
      missed: 0,
    });
    expect(s.avgProgress).toBe(Math.round(((100 * 3 + 40 + 90 * 2) / 6) * 10) / 10);
    expect(s.topPerformers.map((p) => [p.employeeName, p.score])).toEqual([
      ['Mo', 90],
      ['Asha', 85],
    ]);
    expect(s.departments.map((d) => [d.name, d.score, d.atRisk])).toEqual([
      ['Ops', 90, 0],
      ['Sales', 85, 1],
      ['Unassigned', null, 0],
    ]);
    expect(s.periods.map((p) => p.period)).toEqual(['Q1', 'Q2']);
  });
});
