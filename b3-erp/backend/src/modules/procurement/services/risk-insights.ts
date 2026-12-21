/**
 * Procurement risk from two real sources: the risk register
 * (procurement_risk_assessments: likelihood x impact on 1-5, status, review
 * date) and vendor signals (latest vendor evaluation scores, share of
 * committed spend). Nothing is estimated from the vendor's star rating.
 */

const NOT_SPEND = new Set(['draft', 'cancelled', 'rejected']);
const CLOSED = new Set(['closed']);
export const LEVELS = ['critical', 'high', 'medium', 'low'] as const;
export type Level = (typeof LEVELS)[number];

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export interface RegisterRow {
  id: string;
  supplierId?: string | null;
  category: string;
  riskLevel?: string | null;
  likelihood?: number | null;
  impact?: number | null;
  status?: string | null;
  reviewDate?: Date | string | null;
  createdAt?: Date | string | null;
}

export interface EvaluationRow {
  vendorId: string;
  evaluationDate?: Date | string | null;
  overallScore?: number | string | null;
  qualityScore?: number | string | null;
  deliveryScore?: number | string | null;
  priceScore?: number | string | null;
  complianceScore?: number | string | null;
}

/** Level from likelihood x impact (1-25), the usual 5x5 matrix bands. */
export function levelOf(likelihood: number, impact: number): Level {
  const s = likelihood * impact;
  if (s >= 20) return 'critical';
  if (s >= 12) return 'high';
  if (s >= 6) return 'medium';
  return 'low';
}

export function registerSummary(rows: RegisterRow[], today: Date) {
  const open = rows.filter((r) => !CLOSED.has(String(r.status ?? '').toLowerCase()));
  const byLevel: Record<Level, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const r of open) {
    const lvl = (LEVELS as readonly string[]).includes(String(r.riskLevel))
      ? (r.riskLevel as Level)
      : levelOf(num(r.likelihood) || 3, num(r.impact) || 3);
    byLevel[lvl]++;
  }
  const t = today.toISOString().slice(0, 10);
  const overdue = open.filter(
    (r) => r.reviewDate && String(new Date(r.reviewDate).toISOString()).slice(0, 10) < t,
  ).length;
  // 5x5 heat map of open risks: cell[likelihood-1][impact-1] = count.
  const matrix = Array.from({ length: 5 }, () => Array(5).fill(0) as number[]);
  for (const r of open) {
    const l = Math.min(5, Math.max(1, Math.round(num(r.likelihood) || 3)));
    const i = Math.min(5, Math.max(1, Math.round(num(r.impact) || 3)));
    matrix[l - 1][i - 1]++;
  }
  const categories = new Map<string, { total: number; closed: number; mitigating: number }>();
  for (const r of rows) {
    const c = categories.get(r.category) ?? { total: 0, closed: 0, mitigating: 0 };
    c.total++;
    const st = String(r.status ?? '').toLowerCase();
    if (CLOSED.has(st)) c.closed++;
    else if (st === 'mitigating' || st === 'monitored' || st === 'monitoring') c.mitigating++;
    categories.set(r.category, c);
  }
  return {
    total: rows.length,
    open: open.length,
    byLevel,
    overdueReviews: overdue,
    matrix,
    byCategory: Array.from(categories.entries()).map(([name, c]) => ({
      name,
      total: c.total,
      closed: c.closed,
      mitigating: c.mitigating,
      completion: c.total ? Math.round((c.closed / c.total) * 100) : 0,
    })),
  };
}

/** Risks raised per month by level, for the `months` months ending in `now`'s month. */
export function registerTrend(rows: RegisterRow[], now: Date, labels: string[], months = 6) {
  const out: Array<{ key: string; month: string } & Record<Level, number>> = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({
      key: `${d.getUTCFullYear()}-${d.getUTCMonth()}`,
      month: labels[d.getUTCMonth()],
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    });
  }
  for (const r of rows) {
    if (!r.createdAt) continue;
    const d = new Date(r.createdAt);
    const b = out.find((x) => x.key === `${d.getUTCFullYear()}-${d.getUTCMonth()}`);
    if (!b) continue;
    const lvl = (LEVELS as readonly string[]).includes(String(r.riskLevel))
      ? (r.riskLevel as Level)
      : levelOf(num(r.likelihood) || 3, num(r.impact) || 3);
    b[lvl]++;
  }
  return out.map(({ key: _k, ...m }) => m);
}

export interface VendorSignal {
  vendorId: string;
  vendorName: string;
  spend: number;
  spendShare: number;
  evaluatedAt: string | null;
  evaluationScore: number | null;
  /** 100 - sub-score per area from the latest evaluation; null when never evaluated. */
  factors: { quality: number; delivery: number; price: number; compliance: number } | null;
  level: Level | 'unassessed';
  openRisks: number;
}

export function vendorSignals(
  vendors: Array<{ id: string; name: string }>,
  orders: Array<{
    vendorId?: string | null;
    totalAmount?: number | string | null;
    status?: string | null;
  }>,
  evaluations: EvaluationRow[],
  register: RegisterRow[],
): VendorSignal[] {
  const spend = new Map<string, number>();
  let total = 0;
  for (const o of orders) {
    if (NOT_SPEND.has(String(o.status ?? '').toLowerCase())) continue;
    const a = num(o.totalAmount);
    total += a;
    if (o.vendorId) spend.set(o.vendorId, (spend.get(o.vendorId) ?? 0) + a);
  }
  const latest = new Map<string, EvaluationRow>();
  for (const e of evaluations) {
    const cur = latest.get(e.vendorId);
    if (!cur || new Date(e.evaluationDate ?? 0) > new Date(cur.evaluationDate ?? 0))
      latest.set(e.vendorId, e);
  }
  const openRisks = new Map<string, number>();
  for (const r of register) {
    if (!r.supplierId || CLOSED.has(String(r.status ?? '').toLowerCase())) continue;
    openRisks.set(r.supplierId, (openRisks.get(r.supplierId) ?? 0) + 1);
  }
  return vendors
    .map((v) => {
      const e = latest.get(v.id);
      const score = e ? num(e.overallScore) : null;
      const inv = (x: unknown) => Math.max(0, Math.round(100 - num(x)));
      const level: VendorSignal['level'] =
        score === null
          ? 'unassessed'
          : score < 50
            ? 'critical'
            : score < 65
              ? 'high'
              : score < 80
                ? 'medium'
                : 'low';
      const s = spend.get(v.id) ?? 0;
      return {
        vendorId: v.id,
        vendorName: v.name,
        spend: s,
        spendShare: total ? Math.round((s / total) * 1000) / 10 : 0,
        evaluatedAt: e?.evaluationDate
          ? new Date(e.evaluationDate).toISOString().slice(0, 10)
          : null,
        evaluationScore: score,
        factors: e
          ? {
              quality: inv(e.qualityScore),
              delivery: inv(e.deliveryScore),
              price: inv(e.priceScore),
              compliance: inv(e.complianceScore),
            }
          : null,
        level,
        openRisks: openRisks.get(v.id) ?? 0,
      };
    })
    .sort((a, b) => b.spend - a.spend);
}
