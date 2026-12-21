/**
 * Spend-analysis dashboard figures, computed from spend records (approved or
 * later purchase-order lines, see SpendAnalysisService.filterRecords) for the
 * selected window and the same-length window before it. Budgets come from
 * procurement_budgets: department rows for the overall budget, rows of type
 * 'category' (matched by name) for category budgets.
 */

export interface DashboardRecord {
  transactionDate: string;
  poNumber: string;
  vendorId: string;
  vendorName: string;
  categoryName: string;
  department: string;
  amount: number;
  isContractCompliant: boolean;
  paymentTerms: string;
}

export interface BudgetRow {
  name: string;
  budgetType?: string | null;
  fiscalYear?: string | null;
  budget?: number | string | null;
  spent?: number | string | null;
  committed?: number | string | null;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round = (n: number) => Math.round(n);
const pct = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
export const change = (before: number, after: number): number | null =>
  before ? Math.round(((after - before) / before) * 1000) / 10 : null;

function sumBy<T>(rows: T[], key: (r: T) => string, value: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + value(r));
  return m;
}

/** Month keys (YYYY-MM) from start to end inclusive. */
export function monthsBetween(start: string, end: string): string[] {
  const out: string[] = [];
  let y = Number(start.slice(0, 4));
  let m = Number(start.slice(5, 7));
  const ey = Number(end.slice(0, 4));
  const em = Number(end.slice(5, 7));
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    if (out.length > 120) break;
  }
  return out;
}

export function spendDashboard(
  current: DashboardRecord[],
  previous: DashboardRecord[],
  budgets: BudgetRow[],
  range: { start: string; end: string; previousStart: string; previousEnd: string },
) {
  const total = current.reduce((n, r) => n + r.amount, 0);
  const prevTotal = previous.reduce((n, r) => n + r.amount, 0);
  const orders = new Set(current.map((r) => r.poNumber));
  const suppliers = new Set(current.map((r) => r.vendorId).filter(Boolean));
  const prevSuppliers = new Set(previous.map((r) => r.vendorId).filter(Boolean));
  const nonContract = current
    .filter((r) => !r.isContractCompliant)
    .reduce((n, r) => n + r.amount, 0);

  // Budget: department budgets for the fiscal years the window touches.
  const years = new Set([range.start.slice(0, 4), range.end.slice(0, 4)]);
  const inYear = (b: BudgetRow) =>
    !b.fiscalYear || Array.from(years).some((y) => String(b.fiscalYear).includes(y));
  const dept = budgets.filter(
    (b) => String(b.budgetType ?? 'department') === 'department' && inYear(b),
  );
  const budgetTotal = dept.reduce((n, b) => n + num(b.budget), 0);
  const consumed = dept.reduce((n, b) => n + num(b.spent) + num(b.committed), 0);
  const catBudget = new Map<string, number>();
  for (const b of budgets) {
    if (String(b.budgetType ?? '').toLowerCase() !== 'category' || !inYear(b)) continue;
    const k = String(b.name ?? '')
      .trim()
      .toLowerCase();
    catBudget.set(k, (catBudget.get(k) ?? 0) + num(b.budget));
  }

  // Categories.
  const prevByCat = sumBy(
    previous,
    (r) => r.categoryName,
    (r) => r.amount,
  );
  const catRows = new Map<string, { spend: number; suppliers: Set<string>; lines: number }>();
  for (const r of current) {
    const c = catRows.get(r.categoryName) ?? { spend: 0, suppliers: new Set<string>(), lines: 0 };
    c.spend += r.amount;
    if (r.vendorId) c.suppliers.add(r.vendorId);
    c.lines++;
    catRows.set(r.categoryName, c);
  }
  const categories = Array.from(catRows.entries())
    .map(([category, c]) => {
      const previousSpend = prevByCat.get(category) ?? 0;
      const budget = catBudget.get(category.trim().toLowerCase());
      return {
        category,
        current: round(c.spend),
        previous: round(previousSpend),
        change: change(previousSpend, c.spend),
        share: pct(c.spend, total),
        budget: budget === undefined ? null : round(budget),
        suppliers: c.suppliers.size,
        transactions: c.lines,
      };
    })
    .sort((a, b) => b.current - a.current);

  // Monthly spend, overall and for the top 4 categories.
  const months = monthsBetween(range.start, range.end);
  const topCats = categories.slice(0, 4).map((c) => c.category);
  const monthly = months.map((m) => {
    const rows = current.filter((r) => r.transactionDate.slice(0, 7) === m);
    const byCat: Record<string, number> = {};
    for (const c of topCats)
      byCat[c] = round(rows.filter((r) => r.categoryName === c).reduce((n, r) => n + r.amount, 0));
    return {
      month: m,
      spend: round(rows.reduce((n, r) => n + r.amount, 0)),
      orders: new Set(rows.map((r) => r.poNumber)).size,
      byCategory: byCat,
    };
  });

  // Weekly spend for the last 8 weeks of the window (weeks end on range.end).
  const endT = new Date(`${range.end.slice(0, 10)}T00:00:00Z`).getTime();
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const to = endT - (7 - i) * 7 * 86_400_000;
    const from = to - 6 * 86_400_000;
    const rows = current.filter((r) => {
      const t = new Date(`${r.transactionDate.slice(0, 10)}T00:00:00Z`).getTime();
      return t >= from && t <= to;
    });
    return {
      weekStart: new Date(from).toISOString().slice(0, 10),
      spend: round(rows.reduce((n, r) => n + r.amount, 0)),
      orders: new Set(rows.map((r) => r.poNumber)).size,
    };
  });

  // Suppliers.
  const prevByVendor = sumBy(
    previous,
    (r) => r.vendorId,
    (r) => r.amount,
  );
  const vendorRows = new Map<
    string,
    { name: string; spend: number; orders: Set<string>; cats: Map<string, number> }
  >();
  for (const r of current) {
    const v = vendorRows.get(r.vendorId) ?? {
      name: r.vendorName || r.vendorId,
      spend: 0,
      orders: new Set<string>(),
      cats: new Map(),
    };
    v.spend += r.amount;
    v.orders.add(r.poNumber);
    v.cats.set(r.categoryName, (v.cats.get(r.categoryName) ?? 0) + r.amount);
    vendorRows.set(r.vendorId, v);
  }
  const ranked = Array.from(vendorRows.entries()).sort((a, b) => b[1].spend - a[1].spend);
  const supplierList = ranked.slice(0, 20).map(([vendorId, v]) => ({
    vendorId,
    supplier: v.name,
    category: Array.from(v.cats.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
    spend: round(v.spend),
    share: pct(v.spend, total),
    orders: v.orders.size,
    change: change(prevByVendor.get(vendorId) ?? 0, v.spend),
  }));
  const topShare = (n: number) =>
    pct(
      ranked.slice(0, n).reduce((s, [, v]) => s + v.spend, 0),
      total,
    );
  const concentration = [5, 10, 20].map((n) => ({
    top: n,
    share: topShare(n),
    suppliers: Math.min(n, ranked.length),
  }));

  // Payment terms and departments.
  const termRows = new Map<string, { spend: number; suppliers: Set<string> }>();
  for (const r of current) {
    const k = r.paymentTerms?.trim() || 'Not set';
    const t = termRows.get(k) ?? { spend: 0, suppliers: new Set<string>() };
    t.spend += r.amount;
    if (r.vendorId) t.suppliers.add(r.vendorId);
    termRows.set(k, t);
  }
  const paymentTerms = Array.from(termRows.entries())
    .map(([terms, t]) => ({
      terms,
      spend: round(t.spend),
      share: pct(t.spend, total),
      suppliers: t.suppliers.size,
    }))
    .sort((a, b) => b.spend - a.spend);
  const departments = Array.from(
    sumBy(
      current,
      (r) => r.department?.trim() || 'Not set',
      (r) => r.amount,
    ).entries(),
  )
    .map(([department, spend]) => ({ department, spend: round(spend), share: pct(spend, total) }))
    .sort((a, b) => b.spend - a.spend);

  // Spend cube: category x supplier x department.
  const cube = Array.from(
    sumBy(
      current,
      (r) =>
        `${r.categoryName}\u0000${r.vendorName || r.vendorId}\u0000${r.department?.trim() || 'Not set'}`,
      (r) => r.amount,
    ).entries(),
  )
    .map(([k, spend]) => {
      const [category, supplier, department] = k.split('\u0000');
      return { category, supplier, department, spend: round(spend), share: pct(spend, total) };
    })
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 50);

  return {
    range,
    totals: {
      spend: round(total),
      previousSpend: round(prevTotal),
      change: change(prevTotal, total),
      purchaseOrders: orders.size,
      lines: current.length,
      avgOrderValue: orders.size ? round(total / orders.size) : 0,
      suppliers: suppliers.size,
      previousSuppliers: prevSuppliers.size,
      nonContractSpend: round(nonContract),
      nonContractShare: pct(nonContract, total),
    },
    budget: {
      budget: round(budgetTotal),
      consumed: round(consumed),
      remaining: round(budgetTotal - consumed),
      used: budgetTotal ? pct(consumed, budgetTotal) : null,
    },
    categories,
    topCategories: topCats,
    monthly,
    weekly,
    suppliers: supplierList,
    concentration,
    paymentTerms,
    departments,
    cube,
  };
}
