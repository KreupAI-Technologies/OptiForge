import {
  AnalyticsApplication,
  bradford,
  fyRange,
  fyStartOf,
  leaveAnalytics,
} from '../../../src/modules/hr/leave/leave-analytics';

const app = (o: Partial<AnalyticsApplication>): AnalyticsApplication => ({
  employeeId: 'e1',
  employeeName: 'Asha',
  department: 'Production',
  leaveType: 'Casual Leave',
  fromDate: '2026-05-04',
  toDate: '2026-05-04',
  totalDays: 1,
  status: 'Approved',
  applicationDate: '2026-05-01',
  decidedAt: '2026-05-02',
  ...o,
});

describe('leave analytics', () => {
  it('names financial years', () => {
    expect(fyRange(2026)).toEqual({ from: '2026-04-01', to: '2027-03-31', label: '2026-27' });
    expect(fyStartOf(new Date(2027, 0, 5))).toBe(2026);
    expect(fyStartOf(new Date(2026, 3, 1))).toBe(2026);
    expect(bradford(4, 4)).toBe(64);
  });

  it('computes KPIs, months, groups, health, Bradford and upcoming leave', () => {
    const r = leaveAnalytics({
      fyStart: 2026,
      today: '2026-12-19',
      headcount: 4,
      applications: [
        app({}),
        app({
          fromDate: '2026-05-11',
          toDate: '2026-05-11',
          applicationDate: '2026-05-01',
          decidedAt: '2026-05-06',
        }),
        app({ fromDate: '2026-06-01', toDate: '2026-06-01' }),
        app({
          employeeId: 'e2',
          employeeName: 'Ravi',
          department: 'Sales',
          leaveType: 'Earned Leave',
          fromDate: '2026-12-22',
          toDate: '2026-12-26',
          totalDays: 5,
        }),
        app({ employeeId: 'e2', status: 'Rejected', fromDate: '2026-08-01' }),
        app({ employeeId: 'e3', status: 'Submitted', fromDate: '2027-01-10' }),
        app({ employeeId: 'e3', status: 'Draft', fromDate: '2027-01-12' }),
        app({ fromDate: '2026-03-30', toDate: '2026-03-30' }), // previous FY
      ],
      previousYears: [
        {
          fyStart: 2025,
          applications: [app({ fromDate: '2026-03-30', toDate: '2026-03-30', totalDays: 2 })],
        },
      ],
      balances: [
        { employeeId: 'e1', entitlement: 12, used: 3, available: 9 }, // 75% left -> healthy
        { employeeId: 'e2', entitlement: 10, used: 10, available: 0 }, // exhausted
        { employeeId: 'e3', entitlement: 10, used: 0, available: 10 }, // hoarding
      ],
      encashments: [
        { status: 'processed', encashedDays: 3, grossAmount: 3000 },
        { status: 'pending', encashedDays: 9, grossAmount: 9000 },
      ],
    });
    expect(r.financialYear).toBe('2026-27');
    expect(r.kpis).toMatchObject({
      applications: 6,
      daysTaken: 8,
      pending: 1,
      approvalRate: 80,
      avgDaysPerEmployee: 2,
    });
    expect(r.kpis.utilisation).toBe(40.6);
    expect(r.kpis.avgDecisionDays).toBe(1.8);
    expect(r.kpis.decidedWithin2DaysPct).toBe(80);
    expect(r.monthly[1]).toEqual({ month: 'May', days: 2, applications: 2 });
    expect(r.monthly[8].days).toBe(5);
    expect(r.peakMonths[0]).toBe('Dec');
    expect(r.byType[0]).toEqual({ name: 'Earned Leave', days: 5, applications: 1, employees: 1 });
    expect(r.byDepartment.map((d) => d.name)).toEqual(['Sales', 'Production']);
    expect(r.balanceHealth).toMatchObject({
      employees: 3,
      hoarding: { count: 1 },
      healthy: { count: 1 },
      exhausted: { count: 1 },
    });
    expect(r.bradford[0]).toMatchObject({ employeeId: 'e1', spells: 3, days: 3, score: 27 });
    expect(r.upcoming).toEqual({ employees: 1, byDepartment: [{ name: 'Sales', employees: 1 }] });
    expect(r.encashment).toEqual({ requests: 1, days: 3, amount: 3000 });
    expect(r.years).toEqual([
      { label: '2026-27', applications: 6, daysTaken: 8 },
      { label: '2025-26', applications: 1, daysTaken: 2 },
    ]);
  });
});
