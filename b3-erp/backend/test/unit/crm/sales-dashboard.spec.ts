import { periodBounds, salesDashboard } from '../../../src/modules/crm/engines/sales-dashboard';

const now = new Date(2026, 11, 19); // 19 Dec 2026
const d = (m: number, day: number, y = 2026) => new Date(y, m, day);

describe('salesDashboard', () => {
  const leads = [
    {
      assignedTo: 'Asha',
      status: 'won',
      estimatedValue: 300000,
      productInterest: ['Ovens', 'Hoods'],
      createdAt: d(10, 1),
      wonAt: d(11, 5),
    },
    {
      assignedTo: 'asha@x.in',
      status: 'won',
      estimatedValue: 50000,
      productInterest: [],
      createdAt: d(11, 1),
      wonAt: d(11, 11),
    },
    {
      assignedTo: 'Ravi',
      status: 'lost',
      estimatedValue: 90000,
      createdAt: d(9, 1),
      updatedAt: d(11, 2),
    },
    {
      assignedTo: 'Ravi',
      status: 'won',
      estimatedValue: 100000,
      createdAt: d(9, 1),
      wonAt: d(10, 20),
    },
    {
      assignedTo: 'Ravi',
      status: 'proposal',
      estimatedValue: 70000,
      createdAt: d(11, 3),
      updatedAt: d(11, 3),
    },
    {
      assignedTo: 'Outside Agent',
      status: 'won',
      estimatedValue: 6000000,
      createdAt: d(11, 1),
      wonAt: d(11, 15),
    },
  ];
  const members = [
    { id: 'm1', name: 'Asha', email: 'asha@x.in', quota: 1000000, status: 'active' },
    { id: 'm2', name: 'Ravi', quota: 0, status: 'active' },
    { id: 'm3', name: 'Gone', quota: 500000, status: 'inactive' },
  ];
  const r = salesDashboard(leads, members, 'month', now);

  it('measures the period against the previous one', () => {
    expect(r.period.label).toBe('December 2026');
    expect(r.metrics.revenue).toEqual({ value: 6350000, previous: 100000, change: 6250 });
    expect(r.metrics.deals.value).toBe(3);
    expect(r.metrics.winRate.value).toBe(75); // 3 won, 1 lost in December
    expect(r.metrics.salesCycle.value).toBe(Math.round((34 + 10 + 14) / 3));
    expect(r.quota).toEqual({ total: 1000000, attainment: 635 });
  });

  it('credits members by name or email and lists assignees outside the master', () => {
    const asha = r.team.find((t) => t.name === 'Asha')!;
    expect(asha).toMatchObject({ dealsWon: 2, revenue: 350000, quotaAttainment: 35 });
    const ravi = r.team.find((t) => t.name === 'Ravi')!;
    expect(ravi).toMatchObject({
      dealsWon: 0,
      winRate: 0,
      openDeals: 1,
      pipelineValue: 70000,
      quotaAttainment: null,
    });
    expect(r.team[0]).toMatchObject({ name: 'Outside Agent', inMaster: false, revenue: 6000000 });
    expect(r.team.find((t) => t.name === 'Gone')).toBeUndefined();
  });

  it('builds the 12-month trend, deal size bands and product mix', () => {
    expect(r.monthly).toHaveLength(12);
    expect(r.monthly[11]).toMatchObject({ month: 'Dec', revenue: 6350000, deals: 3, newLeads: 3 });
    expect(r.monthly[10]).toMatchObject({ month: 'Nov', revenue: 100000, deals: 1, newLeads: 1 });
    expect(r.dealSizes.map((b) => b.count)).toEqual([1, 1, 0, 0, 1]);
    expect(r.productMix).toEqual([
      { product: 'Not specified', revenue: 6050000, deals: 2, avgDeal: 3025000 },
      { product: 'Hoods', revenue: 150000, deals: 1, avgDeal: 150000 },
      { product: 'Ovens', revenue: 150000, deals: 1, avgDeal: 150000 },
    ]);
  });

  it('computes week, quarter and year bounds', () => {
    expect(periodBounds('week', now).from).toEqual(d(11, 14));
    expect(periodBounds('quarter', now)).toMatchObject({
      from: d(9, 1),
      to: d(0, 1, 2027),
      label: 'Q4 2026',
    });
    expect(periodBounds('year', now).prevFrom).toEqual(d(0, 1, 2025));
  });
});
