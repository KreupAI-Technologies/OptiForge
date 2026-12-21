/**
 * Supplier relationship view, built from records the company already keeps:
 *
 * - spend: committed purchase orders (draft / cancelled / rejected excluded),
 *   via vendorSignals, the same rule the risk page uses;
 * - performance: the vendor's latest evaluation (overall and sub-scores);
 * - risk: the evaluation band plus open risk-register entries;
 * - contracts: vendor contracts that are active today;
 * - engagement: procurement_supplier_engagements (QBRs, meetings, reviews,
 *   surveys...): last and next engagement, average recorded score, action
 *   items still open and overdue.
 *
 * Relationship tier is derived, not stored (RELATIONSHIP_TIER_RULE):
 * probation when the vendor is not approved, scores below 60 or is a
 * critical risk; strategic when it holds at least 10% of committed spend
 * under an active contract; preferred when it scores 80+ or has an active
 * contract; otherwise approved.
 */
import { vendorSignals, type EvaluationRow, type Level, type RegisterRow } from './risk-insights';

export const RELATIONSHIP_TIER_RULE =
  'probation: not approved, score < 60 or critical risk; strategic: >= 10% of committed spend and an active contract; preferred: score >= 80 or an active contract; else approved';

export type RelationshipTier = 'strategic' | 'preferred' | 'approved' | 'probation';
export type HealthBand = 'excellent' | 'good' | 'attention' | 'critical' | 'unassessed';

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
/** Calendar day (YYYY-MM-DD): date strings as written, Date values in server local time. */
const day = (d: Date | string | null | undefined): string | null => {
  if (!d) return null;
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return null;
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const avg = (xs: number[]) =>
  xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null;

export interface RelVendor {
  id: string;
  name: string;
  code?: string | null;
  category?: string | null;
  status?: string | null;
  isApproved?: boolean | null;
  city?: string | null;
  country?: string | null;
  contactPerson?: string | null;
  email?: string | null;
  phone?: string | null;
  certifications?: unknown;
  createdAt?: Date | string | null;
}

export interface RelOrder {
  vendorId?: string | null;
  totalAmount?: number | string | null;
  status?: string | null;
}

export interface RelContract {
  vendorId?: string | null;
  status?: string | null;
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}

export interface RelEvaluation extends EvaluationRow {
  status?: string | null;
  responsivenessScore?: number | string | null;
}

export interface RelEngagement {
  id: string;
  type: string;
  supplierId?: string | null;
  supplierName?: string | null;
  subject: string;
  scheduledDate: string;
  status: string;
  score?: number | null;
  completedAt?: Date | string | null;
  actionItems?: Array<{
    id: string;
    text: string;
    owner?: string | null;
    dueDate?: string | null;
    done: boolean;
  }> | null;
}

export interface SupplierRelationship {
  id: string;
  name: string;
  code: string | null;
  category: string;
  status: string;
  approved: boolean;
  location: string;
  contact: { name: string; email: string; phone: string };
  certifications: string[];
  tier: RelationshipTier;
  spend: number;
  spendShare: number;
  activeContracts: number;
  performanceScore: number | null;
  health: HealthBand;
  riskLevel: Level | 'unassessed';
  openRisks: number;
  lastReview: string | null;
  lastEngagement: string | null;
  nextEngagement: string | null;
  engagementScore: number | null;
  openActionItems: number;
  overdueActionItems: number;
  scores: {
    quality: number;
    delivery: number;
    price: number;
    responsiveness: number;
    compliance: number;
  } | null;
}

export const healthOf = (score: number | null): HealthBand =>
  score === null
    ? 'unassessed'
    : score >= 90
      ? 'excellent'
      : score >= 75
        ? 'good'
        : score >= 60
          ? 'attention'
          : 'critical';

export function tierOf(r: {
  approved: boolean;
  performanceScore: number | null;
  riskLevel: string;
  spendShare: number;
  activeContracts: number;
}): RelationshipTier {
  if (
    !r.approved ||
    (r.performanceScore !== null && r.performanceScore < 60) ||
    r.riskLevel === 'critical'
  )
    return 'probation';
  if (r.spendShare >= 10 && r.activeContracts > 0) return 'strategic';
  if ((r.performanceScore !== null && r.performanceScore >= 80) || r.activeContracts > 0)
    return 'preferred';
  return 'approved';
}

function certNames(c: unknown): string[] {
  if (!Array.isArray(c)) return [];
  return c
    .map((x) =>
      typeof x === 'string'
        ? x
        : x && typeof x === 'object'
          ? String((x as any).name ?? (x as any).type ?? '')
          : '',
    )
    .filter(Boolean);
}

export function relationshipInsights(input: {
  vendors: RelVendor[];
  orders: RelOrder[];
  contracts: RelContract[];
  evaluations: RelEvaluation[];
  register: RegisterRow[];
  engagements: RelEngagement[];
  today: Date;
  months?: number;
  monthLabels?: string[];
}) {
  const { vendors, contracts, engagements, today } = input;
  const t = day(today)!;
  const evaluations = input.evaluations.filter((e) => String(e.status ?? '') !== 'Rejected');
  const signals = new Map(
    vendorSignals(
      vendors.map((v) => ({ id: v.id, name: v.name })),
      input.orders,
      evaluations,
      input.register,
    ).map((s) => [s.vendorId, s]),
  );
  const latestEval = new Map<string, RelEvaluation>();
  for (const e of evaluations) {
    const cur = latestEval.get(e.vendorId);
    if (!cur || new Date(e.evaluationDate ?? 0) > new Date(cur.evaluationDate ?? 0))
      latestEval.set(e.vendorId, e);
  }
  const activeContracts = new Map<string, number>();
  for (const c of contracts) {
    if (!c.vendorId || String(c.status ?? '').toLowerCase() !== 'active') continue;
    const start = day(c.startDate);
    const end = day(c.endDate);
    if ((start && start > t) || (end && end < t)) continue;
    activeContracts.set(c.vendorId, (activeContracts.get(c.vendorId) ?? 0) + 1);
  }
  const bySupplier = new Map<string, RelEngagement[]>();
  for (const e of engagements) {
    if (!e.supplierId) continue;
    const list = bySupplier.get(e.supplierId) ?? [];
    list.push(e);
    bySupplier.set(e.supplierId, list);
  }

  const suppliers: SupplierRelationship[] = vendors.map((v) => {
    const s = signals.get(v.id);
    const e = latestEval.get(v.id);
    const engs = bySupplier.get(v.id) ?? [];
    const done = engs.filter((x) => x.status === 'completed');
    const upcoming = engs
      .filter((x) => x.status === 'scheduled' && x.scheduledDate >= t)
      .map((x) => x.scheduledDate)
      .sort();
    const items = engs
      .flatMap((x) => (x.status === 'cancelled' ? [] : (x.actionItems ?? [])))
      .filter((i) => !i.done);
    const score = e ? num(e.overallScore) : null;
    const base = {
      approved: v.isApproved !== false && String(v.status ?? '').toLowerCase() !== 'blacklisted',
      performanceScore: score,
      riskLevel: s?.level ?? 'unassessed',
      spendShare: s?.spendShare ?? 0,
      activeContracts: activeContracts.get(v.id) ?? 0,
    };
    return {
      id: v.id,
      name: v.name,
      code: v.code ?? null,
      category: v.category || 'Uncategorised',
      status: String(v.status ?? 'active'),
      approved: base.approved,
      location: [v.city, v.country].filter(Boolean).join(', '),
      contact: { name: v.contactPerson ?? '', email: v.email ?? '', phone: v.phone ?? '' },
      certifications: certNames(v.certifications),
      tier: tierOf(base),
      spend: s?.spend ?? 0,
      spendShare: base.spendShare,
      activeContracts: base.activeContracts,
      performanceScore: score,
      health: healthOf(score),
      riskLevel: base.riskLevel,
      openRisks: s?.openRisks ?? 0,
      lastReview: e ? day(e.evaluationDate) : null,
      lastEngagement:
        done
          .map((x) => x.scheduledDate)
          .sort()
          .pop() ?? null,
      nextEngagement: upcoming[0] ?? null,
      engagementScore: avg(done.filter((x) => x.score != null).map((x) => num(x.score))),
      openActionItems: items.length,
      overdueActionItems: items.filter((i) => i.dueDate && i.dueDate < t).length,
      scores: e
        ? {
            quality: num(e.qualityScore),
            delivery: num(e.deliveryScore),
            price: num(e.priceScore),
            responsiveness: num(e.responsivenessScore),
            compliance: num(e.complianceScore),
          }
        : null,
    };
  });

  const evaluated = suppliers.filter((s) => s.performanceScore !== null);
  const bands: Record<Exclude<HealthBand, 'unassessed'>, number> = {
    excellent: 0,
    good: 0,
    attention: 0,
    critical: 0,
  };
  for (const s of evaluated) bands[s.health as keyof typeof bands]++;
  const totalSpend = suppliers.reduce((n, s) => n + s.spend, 0);
  const atRisk = suppliers.filter((s) => s.riskLevel === 'critical' || s.riskLevel === 'high');
  const quarterStart = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3, 1);
  const yearAgo = new Date(today);
  yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const recentScored = engagements.filter(
    (e) => e.status === 'completed' && e.score != null && e.scheduledDate >= day(yearAgo)!,
  );

  // Average evaluation score per month, grouped by the vendor's current tier.
  const months = input.months ?? 6;
  const labels = input.monthLabels ?? [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const tierById = new Map(suppliers.map((s) => [s.id, s.tier]));
  const performanceTrend = Array.from({ length: months }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1);
    const key = day(d)!.slice(0, 7);
    const inMonth = evaluations.filter((e) => day(e.evaluationDate)?.slice(0, 7) === key);
    const by = (tier: RelationshipTier) =>
      avg(inMonth.filter((e) => tierById.get(e.vendorId) === tier).map((e) => num(e.overallScore)));
    return {
      month: labels[d.getMonth()],
      strategic: by('strategic'),
      preferred: by('preferred'),
      approved: by('approved'),
      probation: by('probation'),
    };
  });

  const cats = new Map<string, { name: string; value: number; suppliers: number }>();
  for (const s of suppliers) {
    const c = cats.get(s.category) ?? { name: s.category, value: 0, suppliers: 0 };
    c.value += s.spend;
    c.suppliers++;
    cats.set(s.category, c);
  }

  const sub = (k: keyof NonNullable<SupplierRelationship['scores']>) =>
    avg(evaluated.map((s) => s.scores![k]));
  const relationshipHealth = [
    { aspect: 'Quality', score: sub('quality') },
    { aspect: 'Delivery', score: sub('delivery') },
    { aspect: 'Price', score: sub('price') },
    { aspect: 'Responsiveness', score: sub('responsiveness') },
    { aspect: 'Compliance', score: sub('compliance') },
    { aspect: 'Engagement', score: avg(recentScored.map((e) => num(e.score))) },
  ];

  type Alert = {
    kind: 'risk' | 'action' | 'review' | 'excellence';
    supplierId: string;
    supplierName: string;
    message: string;
  };
  const alerts: Alert[] = [];
  for (const s of suppliers) {
    if (s.riskLevel === 'critical' || s.riskLevel === 'high')
      alerts.push({
        kind: 'risk',
        supplierId: s.id,
        supplierName: s.name,
        message: `Latest evaluation ${s.performanceScore} (${s.riskLevel} risk)${s.openRisks ? `, ${s.openRisks} open register risk(s)` : ''}`,
      });
    if (s.overdueActionItems)
      alerts.push({
        kind: 'action',
        supplierId: s.id,
        supplierName: s.name,
        message: `${s.overdueActionItems} engagement action item(s) past due`,
      });
    if (s.spendShare >= 10 && !s.lastReview)
      alerts.push({
        kind: 'review',
        supplierId: s.id,
        supplierName: s.name,
        message: `${s.spendShare}% of committed spend and never evaluated`,
      });
    if (s.health === 'excellent')
      alerts.push({
        kind: 'excellence',
        supplierId: s.id,
        supplierName: s.name,
        message: `Latest evaluation ${s.performanceScore}`,
      });
  }
  const alertOrder = { risk: 0, action: 1, review: 2, excellence: 3 };
  alerts.sort((a, b) => alertOrder[a.kind] - alertOrder[b.kind]);

  return {
    tierRule: RELATIONSHIP_TIER_RULE,
    summary: {
      totalSuppliers: suppliers.length,
      activeSuppliers: suppliers.filter((s) => s.status.toLowerCase() === 'active').length,
      newThisQuarter: vendors.filter((v) => v.createdAt && new Date(v.createdAt) >= quarterStart)
        .length,
      strategic: suppliers.filter((s) => s.tier === 'strategic').length,
      evaluated: evaluated.length,
      avgPerformance: avg(evaluated.map((s) => s.performanceScore!)),
      vendorsAtRisk: atRisk.length,
      spendAtRiskShare: totalSpend
        ? Math.round((atRisk.reduce((n, s) => n + s.spend, 0) / totalSpend) * 1000) / 10
        : 0,
      engagementScore: avg(recentScored.map((e) => num(e.score))),
      scoredEngagements: recentScored.length,
      upcomingEngagements: engagements.filter(
        (e) => e.status === 'scheduled' && e.scheduledDate >= t,
      ).length,
      openActionItems: suppliers.reduce((n, s) => n + s.openActionItems, 0),
      totalSpend,
    },
    health: {
      ...bands,
      unassessed: suppliers.length - evaluated.length,
      evaluated: evaluated.length,
    },
    alerts: alerts.slice(0, 6),
    performanceTrend,
    categoryDistribution: Array.from(cats.values())
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value),
    riskMatrix: evaluated
      .filter((s) => s.spend > 0)
      .map((s) => ({
        supplier: s.name,
        impact: s.spendShare,
        probability: Math.max(0, 100 - s.performanceScore!),
        spend: s.spend,
      })),
    relationshipHealth,
    suppliers: suppliers.sort((a, b) => b.spend - a.spend || a.name.localeCompare(b.name)),
  };
}

export type RelationshipInsights = ReturnType<typeof relationshipInsights>;

/** Collaboration view: suppliers with engagement activity, open action items as open threads. */
export function collaborationSummary(rel: RelationshipInsights, engagements: RelEngagement[]) {
  const counts = new Map<string, { engagements: number; last: string | null }>();
  for (const e of engagements) {
    if (!e.supplierId || e.status === 'cancelled') continue;
    const c = counts.get(e.supplierId) ?? { engagements: 0, last: null };
    c.engagements++;
    if (!c.last || e.scheduledDate > c.last) c.last = e.scheduledDate;
    counts.set(e.supplierId, c);
  }
  const partners = rel.suppliers
    .filter((s) => counts.has(s.id))
    .map((s) => ({
      vendorId: s.id,
      vendorName: s.name,
      engagements: counts.get(s.id)!.engagements,
      openActionItems: s.openActionItems,
      overdueActionItems: s.overdueActionItems,
      lastActivity: counts.get(s.id)!.last,
      status: s.status,
    }))
    .sort((a, b) => String(b.lastActivity).localeCompare(String(a.lastActivity)));
  return {
    summary: {
      activePartners: partners.length,
      engagements: partners.reduce((n, p) => n + p.engagements, 0),
      openActionItems: partners.reduce((n, p) => n + p.openActionItems, 0),
    },
    partners,
  };
}
