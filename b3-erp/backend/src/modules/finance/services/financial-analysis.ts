/**
 * Pure helpers for the finance analysis reports: revenue by customer, cost
 * centres against budget, monthly account trends and tax accounts.
 */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const DAY_MS = 86_400_000;
const ms = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
const growth = (current: number, previous: number) =>
  previous ? round2(((current - previous) / Math.abs(previous)) * 100) : null;

/** The part of an amount spread evenly over [start, end] that falls in [from, to]. */
export function prorate(
  amount: number,
  start: string,
  end: string,
  from: string,
  to: string,
): number {
  const s = ms(start);
  const e = ms(end);
  if (e < s) return 0;
  const overlap = Math.min(e, ms(to)) - Math.max(s, ms(from));
  if (overlap < 0) return 0;
  return round2((amount * (overlap / DAY_MS + 1)) / ((e - s) / DAY_MS + 1));
}

export interface SalesDoc {
  partyId: string;
  partyName: string;
  /** Credit notes count against revenue. */
  isCreditNote: boolean;
  date: string;
  subtotal: number;
  tax: number;
}

/** Net revenue (before tax) per customer in the period, with the previous period beside it. */
export function revenueByParty(
  docs: SalesDoc[],
  from: string,
  to: string,
  prevFrom: string,
  prevTo: string,
) {
  const map = new Map<
    string,
    {
      partyId: string;
      partyName: string;
      invoices: number;
      creditNotes: number;
      revenue: number;
      tax: number;
      previous: number;
    }
  >();
  for (const d of docs) {
    const day = d.date.slice(0, 10);
    const sign = d.isCreditNote ? -1 : 1;
    const row = map.get(d.partyId) ?? {
      partyId: d.partyId,
      partyName: d.partyName,
      invoices: 0,
      creditNotes: 0,
      revenue: 0,
      tax: 0,
      previous: 0,
    };
    if (day >= from && day <= to) {
      if (d.isCreditNote) row.creditNotes++;
      else row.invoices++;
      row.revenue += sign * d.subtotal;
      row.tax += sign * d.tax;
    } else if (day >= prevFrom && day <= prevTo) {
      row.previous += sign * d.subtotal;
    } else {
      continue;
    }
    map.set(d.partyId, row);
  }
  const rows = [...map.values()];
  const total = rows.reduce((s, r) => s + r.revenue, 0);
  return rows
    .map((r) => ({
      ...r,
      revenue: round2(r.revenue),
      tax: round2(r.tax),
      previous: round2(r.previous),
      growth: growth(r.revenue, r.previous),
      share: total ? round2((r.revenue / total) * 100) : null,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

/** Last `count` calendar months ending with the month of `to`, as YYYY-MM. */
export function monthKeys(to: string, count: number): string[] {
  const y = Number(to.slice(0, 4));
  const m = Number(to.slice(5, 7)) - 1;
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

/**
 * Account x month matrix of amounts in the accounts' normal direction (sign
 * already applied by the caller), with totals per account and per month.
 */
export function monthlyMatrix(
  rows: { month: string; accountId: string; amount: number }[],
  accounts: { id: string; code: string; name: string }[],
  months: string[],
) {
  const byAccount = new Map<string, number[]>();
  for (const r of rows) {
    const i = months.indexOf(r.month);
    if (i < 0) continue;
    const list = byAccount.get(r.accountId) ?? months.map(() => 0);
    list[i] = round2(list[i] + r.amount);
    byAccount.set(r.accountId, list);
  }
  const meta = new Map(accounts.map((a) => [a.id, a]));
  const lines = [...byAccount.entries()]
    .filter(([id]) => meta.has(id))
    .map(([id, values]) => ({
      accountId: id,
      accountCode: meta.get(id)!.code,
      accountName: meta.get(id)!.name,
      values,
      total: round2(values.reduce((s, v) => s + v, 0)),
    }))
    .filter((l) => l.values.some((v) => Math.abs(v) >= 0.005))
    .sort((a, b) => b.total - a.total);
  const totals = months.map((_, i) => round2(lines.reduce((s, l) => s + l.values[i], 0)));
  const last = totals[totals.length - 1] ?? 0;
  const before = totals[totals.length - 2] ?? 0;
  return {
    months,
    lines,
    totals,
    total: round2(totals.reduce((s, v) => s + v, 0)),
    lastMonthChange: growth(last, before),
  };
}

export interface CostCenterActual {
  costCenter: string | null;
  income: number;
  expense: number;
}

/** Cost centres with their income, expense and the budget for the period, unassigned postings last. */
export function costCenterRows(
  actuals: CostCenterActual[],
  masters: { code: string; name: string; manager: string | null }[],
  budgets: Map<string, number>,
  none: string,
) {
  const keys = new Set<string>([
    ...masters.map((m) => m.code),
    ...actuals.map((a) => a.costCenter || none),
  ]);
  const meta = new Map(masters.map((m) => [m.code, m]));
  const rows = [...keys].map((code) => {
    const a = actuals.filter((x) => (x.costCenter || none) === code);
    const income = round2(a.reduce((s, x) => s + x.income, 0));
    const expense = round2(a.reduce((s, x) => s + x.expense, 0));
    const budget = round2(budgets.get(code) ?? 0);
    return {
      code,
      name: code === none ? 'No cost centre' : (meta.get(code)?.name ?? code),
      manager: meta.get(code)?.manager ?? null,
      income,
      expense,
      net: round2(income - expense),
      budget,
      variance: round2(budget - expense),
      utilization: budget ? round2((expense / budget) * 100) : null,
    };
  });
  return rows
    .filter((r) => r.code !== none || r.income || r.expense)
    .sort((x, y) =>
      x.code === none
        ? 1
        : y.code === none
          ? -1
          : y.expense - x.expense || x.code.localeCompare(y.code),
    );
}
