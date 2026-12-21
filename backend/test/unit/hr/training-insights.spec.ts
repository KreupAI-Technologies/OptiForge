import {
  costRange,
  ICost,
  IEnrollment,
  trainingCostAnalytics,
  trainingImpact,
} from '../../../src/modules/hr/training/training-insights';

const cost = (p: Partial<ICost>): ICost => ({
  amount: 0,
  costDate: '2026-01-10',
  vendorName: null,
  costType: 'program',
  programId: null,
  programName: null,
  departmentName: null,
  budgetId: null,
  ...p,
});
const enr = (p: Partial<IEnrollment>): IEnrollment => ({
  employeeId: 'e1',
  department: null,
  programId: null,
  programTitle: null,
  startDate: '2026-01-05',
  completedAt: null,
  duration: 8,
  status: 'enrolled',
  passed: null,
  ...p,
});

describe('training insights', () => {
  it('ranges: YTD against same span last year, last quarter, last year', () => {
    const t = new Date('2026-05-15T10:00:00Z');
    expect(costRange('ytd', t)).toMatchObject({
      range: { from: '2026-01-01', to: '2026-05-15' },
      prev: { from: '2025-01-01', to: '2025-05-15' },
    });
    expect(costRange('last-quarter', t)).toMatchObject({
      range: { from: '2026-01-01', to: '2026-03-31' },
      prev: { from: '2025-10-01', to: '2025-12-31' },
    });
    expect(costRange('last-year', t).range).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('cost per employee and per hour use taken seats only, with prior-period change', () => {
    const range = { from: '2026-01-01', to: '2026-03-31' };
    const prev = { from: '2025-10-01', to: '2025-12-31' };
    const out = trainingCostAnalytics(
      [
        cost({
          amount: 1000,
          vendorName: 'Acme',
          programId: 'p1',
          programName: 'Welding',
          budgetId: 'b1',
        }),
        cost({ amount: 500, costDate: '2026-02-03', costType: 'travel' }),
        cost({ amount: 600, costDate: '2025-11-01' }),
        cost({ amount: 999, costDate: '2026-04-01' }),
      ],
      [
        enr({ employeeId: 'e1', programId: 'p1', duration: 10 }),
        enr({
          employeeId: 'e2',
          programId: 'p1',
          duration: 20,
          status: 'completed',
          completedAt: '2026-02-01',
        }),
        enr({ employeeId: 'e3', duration: 40, status: 'rejected' }),
        enr({ employeeId: 'e4', duration: 5, startDate: '2025-11-02' }),
      ],
      [
        { id: 'b1', name: 'Ops', allocated: 1000, utilized: 900 },
        { id: 'b2', name: 'Sales', allocated: 1000, utilized: 100 },
      ],
      range,
      prev,
    );
    expect(out.totalSpend).toBe(1500);
    expect(out.participants).toBe(2);
    expect(out.trainingHours).toBe(30);
    expect(out.costPerEmployee).toBe(750);
    expect(out.costPerHour).toBe(50);
    expect(out.prevCostPerEmployee).toBe(600);
    expect(out.costPerEmployeeChange).toBe(25);
    expect(out.byVendor).toEqual([
      { name: 'Acme', value: 1000 },
      { name: 'Internal / no vendor', value: 500 },
    ]);
    expect(out.byProgram[0]).toEqual({
      program: 'Welding',
      spend: 1000,
      participants: 2,
      costPerParticipant: 500,
    });
    expect(out.budgetWatch.map((b) => b.id)).toEqual(['b1']);
    expect(out.unbudgetedSpend).toBe(500);
    expect(out.trend.map((t) => t.month)).toEqual(['Jan', 'Feb', 'Mar']);
    expect(out.trend[0]).toMatchObject({ spend: 1000, participants: 1 });
  });

  it('impact compares trained and untrained employees', () => {
    const window = { from: '2026-01-01', to: '2026-12-31' };
    const out = trainingImpact(
      {
        costs: [cost({ amount: 900, departmentName: 'Ops' })],
        enrollments: [
          enr({
            employeeId: 'a',
            status: 'completed',
            completedAt: '2026-03-01',
            duration: 30,
            passed: true,
          }),
          enr({
            employeeId: 'b',
            status: 'completed',
            completedAt: '2026-04-01',
            duration: 4,
            passed: false,
          }),
          enr({ employeeId: 'c', status: 'enrolled' }),
        ],
        employees: [
          {
            id: 'a',
            department: 'Ops',
            joiningDate: '2020-01-01',
            relievingDate: null,
            isExited: false,
          },
          {
            id: 'b',
            department: 'Ops',
            joiningDate: '2020-01-01',
            relievingDate: null,
            isExited: false,
          },
          {
            id: 'c',
            department: 'Ops',
            joiningDate: '2020-01-01',
            relievingDate: '2026-06-01',
            isExited: true,
          },
          {
            id: 'd',
            department: 'Ops',
            joiningDate: '2020-01-01',
            relievingDate: null,
            isExited: false,
          },
          {
            id: 'x',
            department: 'Ops',
            joiningDate: '2026-05-01',
            relievingDate: null,
            isExited: false,
          },
        ],
        reviews: [
          { employeeId: 'a', score: 4.5, at: '2026-10-01', isPromotionRecommended: true },
          { employeeId: 'a', score: 3, at: '2026-02-01', isPromotionRecommended: false },
          { employeeId: 'd', score: 3, at: '2026-10-01', isPromotionRecommended: false },
        ],
        feedback: [
          { rating: 4, wouldRecommend: true, department: 'Ops' },
          { rating: 5, wouldRecommend: false, department: 'Ops' },
        ],
      },
      window,
    );
    expect(out.completions).toBe(2);
    expect(out.enrollments).toBe(3);
    expect(out.completionRate).toBe(66.7);
    expect(out.passRate).toBe(50);
    expect(out.costPerCompletion).toBe(450);
    expect(out.retention.trained).toEqual({ employees: 2, left: 0, retention: 100 });
    expect(out.retention.untrained).toEqual({ employees: 2, left: 1, retention: 50 });
    expect(out.reviews.trained).toEqual({ reviewed: 1, avgScore: 4.5, promotionRecommended: 100 });
    expect(out.reviews.untrained).toEqual({ reviewed: 1, avgScore: 3, promotionRecommended: 0 });
    expect(out.buckets.find((b) => b.bucket === '25+ h')).toEqual({
      bucket: '25+ h',
      employees: 1,
      avgScore: 4.5,
    });
    expect(out.feedback).toEqual({ responses: 2, avgRating: 4.5, recommendRate: 50 });
    expect(
      trainingImpact(
        { costs: [], enrollments: [], employees: [], reviews: [], feedback: [] },
        window,
        'Sales',
      ).completionRate,
    ).toBeNull();
  });
});
