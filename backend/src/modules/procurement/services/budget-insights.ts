/**
 * Budget run-rate forecast for the calendar year, from committed purchase
 * orders (approved onwards). The forecast is a straight-line projection of
 * this year's daily spend rate: past quarters have no forecast, the current
 * quarter is actual-to-date plus the rate for its remaining days, future
 * quarters are the rate times their length. The quarterly budget is the
 * annual budget / 4 because budgets are stored per year.
 */

const COMMITTED = new Set([
  'approved',
  'in progress',
  'partially received',
  'fully received',
  'closed',
]);
const DAY = 86_400_000;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export interface ForecastOrder {
  totalAmount?: number | string | null;
  exchangeRate?: number | string | null;
  status?: string | null;
  poDate?: Date | string | null;
}

export function budgetForecast(orders: ForecastOrder[], annualBudget: number, now: Date) {
  const y = now.getUTCFullYear();
  const yearStart = Date.UTC(y, 0, 1);
  const today = Date.UTC(y, now.getUTCMonth(), now.getUTCDate());
  const yearEnd = Date.UTC(y + 1, 0, 1);
  const rows = orders
    .filter((o) => o.poDate && COMMITTED.has(String(o.status ?? '').toLowerCase()))
    .map((o) => ({
      t: new Date(o.poDate as string).getTime(),
      amount: num(o.totalAmount) * (num(o.exchangeRate) || 1),
    }))
    .filter((o) => o.t >= yearStart && o.t < today + DAY);
  const spendYtd = rows.reduce((n, o) => n + o.amount, 0);
  const daysElapsed = Math.round((today - yearStart) / DAY) + 1;
  const rate = spendYtd / daysElapsed;
  const monthStart = Date.UTC(y, now.getUTCMonth(), 1);
  const spendThisMonth = rows.filter((o) => o.t >= monthStart).reduce((n, o) => n + o.amount, 0);

  const quarters = [0, 1, 2, 3].map((q) => {
    const start = Date.UTC(y, q * 3, 1);
    const end = Date.UTC(y, q * 3 + 3, 1);
    const actual = rows.filter((o) => o.t >= start && o.t < end).reduce((n, o) => n + o.amount, 0);
    let forecast: number | null = null;
    if (today >= start && today < end)
      forecast = actual + rate * Math.max(0, Math.round((end - today) / DAY) - 1);
    else if (today < start) forecast = rate * Math.round((end - start) / DAY);
    const budget = annualBudget / 4;
    const expected = forecast ?? actual;
    return {
      quarter: `Q${q + 1} ${y}`,
      budget: Math.round(budget),
      actual: Math.round(actual),
      forecast: forecast === null ? null : Math.round(forecast),
      variance: Math.round(budget - expected),
    };
  });
  const projectedYearEnd = spendYtd + rate * Math.max(0, Math.round((yearEnd - today) / DAY) - 1);
  return {
    year: y,
    spendYtd: Math.round(spendYtd),
    spendThisMonth: Math.round(spendThisMonth),
    runRatePerDay: Math.round(rate),
    projectedYearEnd: Math.round(projectedYearEnd),
    /** Budget minus projected year-end spend; null without a budget. */
    projectedVariance: annualBudget ? Math.round(annualBudget - projectedYearEnd) : null,
    quarters,
  };
}
