import { budgetForecast } from '../../../src/modules/procurement/services/budget-insights';

describe('budget run-rate forecast', () => {
  // 2026-04-10: day 100 of the year.
  const now = new Date('2026-04-10T12:00:00Z');
  const orders = [
    { totalAmount: 600, status: 'Approved', poDate: '2026-01-15' },
    { totalAmount: 200, exchangeRate: 2, status: 'Closed', poDate: '2026-04-02' },
    { totalAmount: 9999, status: 'Draft', poDate: '2026-02-01' },
    { totalAmount: 9999, status: 'Approved', poDate: '2025-12-31' },
  ];

  it('projects this year at the year-to-date daily rate', () => {
    const f = budgetForecast(orders, 4000, now);
    expect(f.spendYtd).toBe(1000);
    expect(f.spendThisMonth).toBe(400);
    expect(f.runRatePerDay).toBe(10);
    // 1000 + 10/day for the 265 days after today.
    expect(f.projectedYearEnd).toBe(3650);
    expect(f.projectedVariance).toBe(350);
  });

  it('has actuals for past quarters and a forecast for the current and later ones', () => {
    const q = budgetForecast(orders, 4000, now).quarters;
    expect(q[0]).toEqual({
      quarter: 'Q1 2026',
      budget: 1000,
      actual: 600,
      forecast: null,
      variance: 400,
    });
    // Q2: 400 so far + 10/day for the 81 days after today.
    expect(q[1]).toEqual({
      quarter: 'Q2 2026',
      budget: 1000,
      actual: 400,
      forecast: 1210,
      variance: -210,
    });
    expect(q[2].forecast).toBe(920);
  });

  it('takes the last 90 days as the rate early in the year', () => {
    const f = budgetForecast(
      [
        { totalAmount: 800, status: 'Approved', poDate: '2025-11-20' },
        { totalAmount: 100, status: 'Approved', poDate: '2026-01-02' },
        { totalAmount: 9999, status: 'Approved', poDate: '2025-08-01' },
      ],
      4000,
      new Date('2026-01-02T12:00:00Z'),
    );
    expect(f.spendYtd).toBe(100);
    expect(f.runRatePerDay).toBe(10);
    expect(f.projectedYearEnd).toBe(3730);
  });

  it('has no variance without a budget', () => {
    expect(budgetForecast([], 0, now).projectedVariance).toBeNull();
  });
});
