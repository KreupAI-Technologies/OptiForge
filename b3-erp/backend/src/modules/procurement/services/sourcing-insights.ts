/**
 * Strategic-sourcing figures from real records only:
 *  - spend per category: purchase orders (vendor category), last 12 months vs
 *    the 12 months before; budget from procurement_budgets rows with
 *    budgetType 'category' whose name matches the category.
 *  - supplier consolidation: distinct vendors ordered from in each window.
 *  - strategies: procurement sourcing_strategies (spend under management,
 *    target / achieved savings, status).
 *  - savings by quarter: savings initiatives bucketed by end date (else start).
 *  - category risk: impact = share of 12-month spend, probability = 100 - the
 *    average latest evaluation score of the category's vendors (null when
 *    none of them has been evaluated).
 */

const NOT_SPEND = new Set(['draft', 'cancelled', 'rejected']);
const DAY = 86_400_000;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round1 = (n: number) => Math.round(n * 10) / 10;

export interface SourcingOrder {
  vendorId?: string | null;
  totalAmount?: number | string | null;
  status?: string | null;
  poDate?: Date | string | null;
}

export interface CategoryBudget {
  name: string;
  budgetType?: string | null;
  budget?: number | string | null;
}

export interface CategorySpendRow {
  category: string;
  current: number;
  previous: number;
  /** Category budget, or null when no category budget row exists. */
  budget: number | null;
  /** % change vs the previous 12 months; null when there was no prior spend. */
  variance: number | null;
  trend: 'up' | 'down' | 'stable';
  suppliersBefore: number;
  suppliersNow: number;
}

/** Splits non-draft orders into the last 12 months and the 12 before. */
export function categorySpend(
  orders: SourcingOrder[],
  categoryOf: (vendorId: string | null | undefined) => string,
  budgets: CategoryBudget[],
  now: Date,
): CategorySpendRow[] {
  const cut1 = now.getTime() - 365 * DAY;
  const cut2 = now.getTime() - 730 * DAY;
  const rows = new Map<
    string,
    { current: number; previous: number; before: Set<string>; now: Set<string> }
  >();
  for (const o of orders) {
    if (NOT_SPEND.has(String(o.status ?? '').toLowerCase()) || !o.poDate) continue;
    const t = new Date(o.poDate).getTime();
    if (!Number.isFinite(t) || t < cut2 || t > now.getTime()) continue;
    const cat = categoryOf(o.vendorId);
    const r = rows.get(cat) ?? {
      current: 0,
      previous: 0,
      before: new Set<string>(),
      now: new Set<string>(),
    };
    const vendor = o.vendorId ?? '';
    if (t >= cut1) {
      r.current += num(o.totalAmount);
      if (vendor) r.now.add(vendor);
    } else {
      r.previous += num(o.totalAmount);
      if (vendor) r.before.add(vendor);
    }
    rows.set(cat, r);
  }
  const budgetOf = new Map<string, number>();
  for (const b of budgets) {
    if (String(b.budgetType ?? '').toLowerCase() !== 'category') continue;
    const key = String(b.name ?? '')
      .trim()
      .toLowerCase();
    budgetOf.set(key, (budgetOf.get(key) ?? 0) + num(b.budget));
  }
  return Array.from(rows.entries())
    .map(([category, r]) => {
      const variance = r.previous ? round1(((r.current - r.previous) / r.previous) * 100) : null;
      const budget = budgetOf.get(category.trim().toLowerCase());
      return {
        category,
        current: Math.round(r.current),
        previous: Math.round(r.previous),
        budget: budget === undefined ? null : Math.round(budget),
        variance,
        trend: (variance === null || Math.abs(variance) < 2
          ? 'stable'
          : variance > 0
            ? 'up'
            : 'down') as CategorySpendRow['trend'],
        suppliersBefore: r.before.size,
        suppliersNow: r.now.size,
      };
    })
    .sort((a, b) => b.current - a.current);
}

/** Distinct suppliers ordered from in the previous vs the current 12 months. */
export function supplierConsolidation(orders: SourcingOrder[], now: Date) {
  const cut1 = now.getTime() - 365 * DAY;
  const cut2 = now.getTime() - 730 * DAY;
  const before = new Set<string>();
  const current = new Set<string>();
  for (const o of orders) {
    if (NOT_SPEND.has(String(o.status ?? '').toLowerCase()) || !o.poDate || !o.vendorId) continue;
    const t = new Date(o.poDate).getTime();
    if (t < cut2 || t > now.getTime()) continue;
    (t >= cut1 ? current : before).add(o.vendorId);
  }
  return {
    before: before.size,
    now: current.size,
    reduction: before.size ? round1(((before.size - current.size) / before.size) * 100) : null,
  };
}

export interface StrategyRow {
  status?: string | null;
  spendUnderManagement?: number | string | null;
  targetSavings?: number | string | null;
  achievedSavings?: number | string | null;
}

export function strategySummary(strategies: StrategyRow[]) {
  const live = strategies.filter((s) => String(s.status ?? '').toLowerCase() !== 'cancelled');
  const st = (s: StrategyRow) => String(s.status ?? '').toLowerCase();
  const target = live.reduce((n, s) => n + num(s.targetSavings), 0);
  const achieved = live.reduce((n, s) => n + num(s.achievedSavings), 0);
  return {
    spendUnderManagement: live.reduce((n, s) => n + num(s.spendUnderManagement), 0),
    targetSavings: target,
    achievedSavings: achieved,
    achievement: target ? round1((achieved / target) * 100) : null,
    active: live.filter((s) => st(s) === 'active' || st(s) === 'in_progress').length,
    planned: live.filter((s) => st(s) === 'planned').length,
    underReview: live.filter((s) => st(s) === 'on_hold').length,
    completed: live.filter((s) => st(s) === 'completed').length,
  };
}

export interface InitiativeRow {
  targetSavings?: number | string | null;
  actualSavings?: number | string | null;
  status?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}

/** Target and actual savings per calendar quarter (by end date, else start), oldest first. */
export function quarterlySavings(initiatives: InitiativeRow[], now: Date, quarters = 5) {
  const out: Array<{ quarter: string; key: string; target: number; actual: number }> = [];
  const q0 = Math.floor(now.getUTCMonth() / 3);
  for (let i = quarters - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), (q0 - i) * 3, 1));
    const q = Math.floor(d.getUTCMonth() / 3);
    out.push({
      quarter: `Q${q + 1} ${d.getUTCFullYear()}`,
      key: `${d.getUTCFullYear()}-${q}`,
      target: 0,
      actual: 0,
    });
  }
  for (const i of initiatives) {
    if (String(i.status ?? '').toLowerCase() === 'cancelled') continue;
    const when = i.endDate ?? i.startDate;
    if (!when) continue;
    const d = new Date(when);
    if (!Number.isFinite(d.getTime())) continue;
    const b = out.find((x) => x.key === `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3)}`);
    if (!b) continue;
    b.target += num(i.targetSavings);
    b.actual += num(i.actualSavings);
  }
  return out.map(({ key: _k, ...r }) => ({
    ...r,
    target: Math.round(r.target),
    actual: Math.round(r.actual),
  }));
}

export interface OpportunityRow {
  status: 'identified' | 'evaluating' | 'implementing' | 'realized';
  potentialSavings: number;
  realizedSavings?: number;
}

export function opportunityPipeline(opps: OpportunityRow[]) {
  const stages = ['identified', 'evaluating', 'implementing', 'realized'] as const;
  return stages.map((stage) => {
    const rows = opps.filter((o) => o.status === stage);
    return {
      stage,
      count: rows.length,
      value: rows.reduce(
        (n, o) => n + (stage === 'realized' ? num(o.realizedSavings) : num(o.potentialSavings)),
        0,
      ),
    };
  });
}

export interface EvaluationScore {
  vendorId: string;
  evaluationDate?: Date | string | null;
  overallScore?: number | string | null;
}

export function latestScores(evaluations: EvaluationScore[]): Map<string, number> {
  const latest = new Map<string, EvaluationScore>();
  for (const e of evaluations) {
    const cur = latest.get(e.vendorId);
    if (!cur || new Date(e.evaluationDate ?? 0) > new Date(cur.evaluationDate ?? 0))
      latest.set(e.vendorId, e);
  }
  return new Map(Array.from(latest.entries()).map(([k, e]) => [k, num(e.overallScore)]));
}

export interface CategoryRisk {
  category: string;
  value: number;
  impact: number;
  probability: number | null;
  evaluatedVendors: number;
  quadrant: 'high' | 'medium' | 'low' | 'unassessed';
}

/**
 * Impact = share of 12-month spend (%); probability = 100 - average latest
 * evaluation score of the category's vendors. High impact = at least 20% of
 * spend, high probability = 50 or more.
 */
export function categoryRisk(
  spend: CategorySpendRow[],
  vendorsByCategory: Map<string, string[]>,
  scores: Map<string, number>,
): CategoryRisk[] {
  const total = spend.reduce((n, c) => n + c.current, 0);
  return spend
    .filter((c) => c.current > 0)
    .map((c) => {
      const evaluated = (vendorsByCategory.get(c.category) ?? []).filter((v) => scores.has(v));
      const probability = evaluated.length
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(
                100 - evaluated.reduce((n, v) => n + scores.get(v)!, 0) / evaluated.length,
              ),
            ),
          )
        : null;
      const impact = total ? Math.round((c.current / total) * 100) : 0;
      const hiI = impact >= 20;
      const hiP = probability !== null && probability >= 50;
      const quadrant: CategoryRisk['quadrant'] =
        probability === null ? 'unassessed' : hiI && hiP ? 'high' : hiI || hiP ? 'medium' : 'low';
      return {
        category: c.category,
        value: c.current,
        impact,
        probability,
        evaluatedVendors: evaluated.length,
        quadrant,
      };
    });
}

/** Top suppliers by 12-month spend with their latest evaluation score and live contracts. */
export function topSuppliers(
  orders: SourcingOrder[],
  names: Map<string, string>,
  scores: Map<string, number>,
  activeContracts: Map<string, number>,
  now: Date,
  limit = 3,
) {
  const cut = now.getTime() - 365 * DAY;
  const spend = new Map<string, number>();
  for (const o of orders) {
    if (NOT_SPEND.has(String(o.status ?? '').toLowerCase()) || !o.poDate || !o.vendorId) continue;
    const t = new Date(o.poDate).getTime();
    if (t < cut || t > now.getTime()) continue;
    spend.set(o.vendorId, (spend.get(o.vendorId) ?? 0) + num(o.totalAmount));
  }
  return Array.from(spend.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([vendorId, s]) => ({
      vendorId,
      supplier: names.get(vendorId) ?? vendorId,
      spend: Math.round(s),
      score: scores.has(vendorId) ? Math.round(scores.get(vendorId)!) : null,
      contracts: activeContracts.get(vendorId) ?? 0,
    }));
}
