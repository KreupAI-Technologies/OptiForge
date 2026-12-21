/**
 * Live figures for procurement categories. A category's spend is the
 * committed purchase-order spend (approved onwards) with its assigned
 * suppliers in the current calendar year; its savings are the savings
 * initiatives filed under the category's name. The stored `spent` and
 * `actualSavings` columns are not used: nothing keeps them up to date.
 */

const COMMITTED = new Set([
  'approved',
  'in progress',
  'partially received',
  'fully received',
  'closed',
]);

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export interface OverviewCategory {
  id: string;
  name: string;
  budget?: number | string | null;
  supplierAssignments?: Array<{ vendorId: string }> | null;
}

export interface OverviewOrder {
  vendorId?: string | null;
  totalAmount?: number | string | null;
  exchangeRate?: number | string | null;
  status?: string | null;
  poDate?: Date | string | null;
}

export interface OverviewInitiative {
  category?: string | null;
  status?: string | null;
  actualSavings?: number | string | null;
}

export function categoryOverview(
  categories: OverviewCategory[],
  orders: OverviewOrder[],
  initiatives: OverviewInitiative[],
  now: Date,
  monthLabels: string[],
) {
  const year = now.getUTCFullYear();
  const months: Array<{ key: string; label: string }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(year, now.getUTCMonth() - i, 1));
    months.push({
      key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
      label: monthLabels[d.getUTCMonth()],
    });
  }
  const committed = orders
    .filter((o) => o.vendorId && o.poDate && COMMITTED.has(String(o.status ?? '').toLowerCase()))
    .map((o) => {
      const d = new Date(o.poDate as string);
      return {
        vendorId: o.vendorId as string,
        d,
        amount: num(o.totalAmount) * (num(o.exchangeRate) || 1),
      };
    })
    .filter((o) => Number.isFinite(o.d.getTime()));

  const rows = categories.map((c) => {
    const vendors = new Set((c.supplierAssignments ?? []).map((a) => a.vendorId));
    const mine = committed.filter((o) => vendors.has(o.vendorId));
    const ytd = mine.filter((o) => o.d.getUTCFullYear() === year);
    const quarters = [0, 0, 0, 0];
    for (const o of ytd) quarters[Math.floor(o.d.getUTCMonth() / 3)] += o.amount;
    const monthly = months.map((m) => ({
      month: m.label,
      spend: Math.round(
        mine
          .filter((o) => `${o.d.getUTCFullYear()}-${o.d.getUTCMonth()}` === m.key)
          .reduce((n, o) => n + o.amount, 0),
      ),
    }));
    const own = initiatives.filter(
      (i) =>
        String(i.category ?? '')
          .trim()
          .toLowerCase() === c.name.trim().toLowerCase() &&
        String(i.status ?? '').toLowerCase() !== 'cancelled',
    );
    const spentYtd = Math.round(ytd.reduce((n, o) => n + o.amount, 0));
    const budget = num(c.budget);
    return {
      id: c.id,
      spentYtd,
      orders: ytd.length,
      utilization: budget ? Math.round((spentYtd / budget) * 1000) / 10 : null,
      actualSavings: Math.round(own.reduce((n, i) => n + num(i.actualSavings), 0)),
      initiatives: own.length,
      activeInitiatives: own.filter((i) => String(i.status ?? '').toLowerCase() === 'active')
        .length,
      monthly,
      quarters: quarters.map(Math.round),
    };
  });

  const totalBudget = categories.reduce((n, c) => n + num(c.budget), 0);
  const quarterly = [0, 1, 2, 3].map((q) => ({
    quarter: `Q${q + 1} ${year}`,
    budget: Math.round(totalBudget / 4),
    spent: rows.reduce((n, r) => n + r.quarters[q], 0),
  }));
  return { year, categories: rows, quarterly };
}
