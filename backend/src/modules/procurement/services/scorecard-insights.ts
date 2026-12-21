/**
 * Supplier scorecards built from vendor evaluations.
 *
 * Each vendor's card is its latest final (Approved / Completed) evaluation,
 * or, if it has none yet, its latest draft marked provisional. Trend compares
 * with the evaluation before it. Vendors that only have a hand-entered row
 * in vendor_scorecards (no evaluation) are listed from that row.
 *
 * Weights are the ones VendorEvaluationService scores with; tiers follow the
 * evaluation grade bands.
 */

export const EVALUATION_WEIGHTS = {
  quality: 30,
  delivery: 25,
  price: 20,
  responsiveness: 15,
  compliance: 10,
} as const;

export interface EvaluationInput {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorCode?: string | null;
  vendorCategory?: string | null;
  evaluationNumber?: string | null;
  evaluationDate: Date | string | null;
  evaluatorId?: string | null;
  evaluatorName?: string | null;
  status: string;
  qualityScore: number | string | null;
  deliveryScore: number | string | null;
  priceScore: number | string | null;
  responsivenessScore: number | string | null;
  complianceScore: number | string | null;
  serviceScore?: number | string | null;
  overallScore: number | string | null;
  performanceGrade?: string | null;
  onTimeDeliveryPercentage?: number | string | null;
  rejectionRate?: number | string | null;
  actionItems?:
    | {
        action: string;
        assignedTo?: string;
        dueDate?: Date | string;
        status?: string;
        completedDate?: Date | string;
      }[]
    | null;
}

export interface StoredScorecardInput {
  vendorCode?: string | null;
  vendorName?: string | null;
  category?: string | null;
  overallScore: number | string | null;
  qualityScore: number | string | null;
  deliveryScore: number | string | null;
  costScore: number | string | null;
  serviceScore: number | string | null;
  lastEvaluated?: Date | string | null;
  status?: string | null;
}

export type Tier = 'platinum' | 'gold' | 'silver' | 'bronze';

export interface SupplierCard {
  vendorId: string | null;
  vendorCode: string | null;
  vendorName: string;
  category: string;
  overallScore: number;
  qualityScore: number;
  deliveryScore: number;
  priceScore: number;
  responsivenessScore: number;
  complianceScore: number;
  grade: string | null;
  tier: Tier;
  trend: 'up' | 'down' | 'stable' | 'new';
  previousScore: number | null;
  rank: number;
  lastEvaluation: string | null;
  evaluationNumber: string | null;
  evaluations: number;
  provisional: boolean;
  source: 'evaluation' | 'scorecard';
  onTimeDeliveryPct: number | null;
  rejectionRatePct: number | null;
}

const FINAL = new Set(['Approved', 'Completed']);
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : num(v));
const round1 = (n: number) => Math.round(n * 10) / 10;
const time = (v: Date | string | null | undefined) => {
  if (!v) return 0;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : 0;
};
const day = (v: Date | string | null | undefined) =>
  v ? new Date(v).toISOString().slice(0, 10) : null;

export const tierFor = (score: number): Tier =>
  score >= 90 ? 'platinum' : score >= 80 ? 'gold' : score >= 70 ? 'silver' : 'bronze';

/** Up/down when the score moved by at least one point. */
const trendOf = (cur: number, prev: number | null): SupplierCard['trend'] =>
  prev === null ? 'new' : cur - prev >= 1 ? 'up' : prev - cur >= 1 ? 'down' : 'stable';

function quarterKey(t: number) {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
}

export function scorecardOverview(
  evaluations: EvaluationInput[],
  stored: StoredScorecardInput[],
  today = new Date(),
  reviewIntervalDays = 120,
) {
  const usable = evaluations.filter((e) => e.status !== 'Rejected' && e.vendorId);
  const byVendor = new Map<string, EvaluationInput[]>();
  for (const e of usable) {
    const list = byVendor.get(e.vendorId) ?? [];
    list.push(e);
    byVendor.set(e.vendorId, list);
  }

  const cards: Omit<SupplierCard, 'rank'>[] = [];
  const latestByVendor = new Map<string, EvaluationInput>();
  for (const [vendorId, list] of byVendor) {
    list.sort((a, b) => time(b.evaluationDate) - time(a.evaluationDate));
    const finals = list.filter((e) => FINAL.has(e.status));
    const pool = finals.length ? finals : list;
    const latest = pool[0];
    const previous = pool[1] ?? null;
    latestByVendor.set(vendorId, latest);
    const overall = round1(num(latest.overallScore));
    cards.push({
      vendorId,
      vendorCode: latest.vendorCode ?? null,
      vendorName: latest.vendorName,
      category: latest.vendorCategory?.trim() || 'Uncategorised',
      overallScore: overall,
      qualityScore: round1(num(latest.qualityScore)),
      deliveryScore: round1(num(latest.deliveryScore)),
      priceScore: round1(num(latest.priceScore)),
      responsivenessScore: round1(num(latest.responsivenessScore)),
      complianceScore: round1(num(latest.complianceScore)),
      grade: latest.performanceGrade ?? null,
      tier: tierFor(overall),
      trend: trendOf(overall, previous ? num(previous.overallScore) : null),
      previousScore: previous ? round1(num(previous.overallScore)) : null,
      lastEvaluation: day(latest.evaluationDate),
      evaluationNumber: latest.evaluationNumber ?? null,
      evaluations: list.length,
      provisional: finals.length === 0,
      source: 'evaluation',
      onTimeDeliveryPct: numOrNull(latest.onTimeDeliveryPercentage),
      rejectionRatePct: numOrNull(latest.rejectionRate),
    });
  }

  const evaluatedCodes = new Set(cards.map((c) => c.vendorCode).filter(Boolean));
  const evaluatedNames = new Set(cards.map((c) => c.vendorName.toLowerCase()));
  for (const s of stored) {
    if ((s.status ?? 'active') !== 'active') continue;
    if (s.vendorCode && evaluatedCodes.has(s.vendorCode)) continue;
    if (s.vendorName && evaluatedNames.has(s.vendorName.toLowerCase())) continue;
    const overall = round1(num(s.overallScore));
    cards.push({
      vendorId: null,
      vendorCode: s.vendorCode ?? null,
      vendorName: s.vendorName ?? s.vendorCode ?? 'Unknown vendor',
      category: s.category?.trim() || 'Uncategorised',
      overallScore: overall,
      qualityScore: round1(num(s.qualityScore)),
      deliveryScore: round1(num(s.deliveryScore)),
      priceScore: round1(num(s.costScore)),
      responsivenessScore: round1(num(s.serviceScore)),
      complianceScore: 0,
      grade: null,
      tier: tierFor(overall),
      trend: 'new',
      previousScore: null,
      lastEvaluation: day(s.lastEvaluated),
      evaluationNumber: null,
      evaluations: 0,
      provisional: true,
      source: 'scorecard',
      onTimeDeliveryPct: null,
      rejectionRatePct: null,
    });
  }

  const suppliers: SupplierCard[] = cards
    .sort((a, b) => b.overallScore - a.overallScore || a.vendorName.localeCompare(b.vendorName))
    .map((c, i) => ({ ...c, rank: i + 1 }));

  const avg = (pick: (c: SupplierCard) => number, rows = suppliers) =>
    rows.length ? round1(rows.reduce((s, c) => s + pick(c), 0) / rows.length) : null;

  // Criteria: weight and the average sub-score across evaluated vendors.
  const evaluated = suppliers.filter((c) => c.source === 'evaluation');
  const criteria = [
    {
      key: 'quality',
      label: 'Quality',
      weight: EVALUATION_WEIGHTS.quality,
      average: avg((c) => c.qualityScore, evaluated),
    },
    {
      key: 'delivery',
      label: 'Delivery',
      weight: EVALUATION_WEIGHTS.delivery,
      average: avg((c) => c.deliveryScore, evaluated),
    },
    {
      key: 'price',
      label: 'Price',
      weight: EVALUATION_WEIGHTS.price,
      average: avg((c) => c.priceScore, evaluated),
    },
    {
      key: 'responsiveness',
      label: 'Responsiveness',
      weight: EVALUATION_WEIGHTS.responsiveness,
      average: avg((c) => c.responsivenessScore, evaluated),
    },
    {
      key: 'compliance',
      label: 'Compliance',
      weight: EVALUATION_WEIGHTS.compliance,
      average: avg((c) => c.complianceScore, evaluated),
    },
  ];

  // Quarterly history over every usable evaluation (last 5 quarters).
  const quarters: string[] = [];
  for (let i = 4; i >= 0; i--) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i * 3, 1));
    quarters.push(quarterKey(d.getTime()));
  }
  const history = quarters.map((q) => {
    const rows = usable.filter((e) => e.evaluationDate && quarterKey(time(e.evaluationDate)) === q);
    const a = (pick: (e: EvaluationInput) => unknown) =>
      rows.length ? round1(rows.reduce((s, e) => s + num(pick(e)), 0) / rows.length) : null;
    return {
      quarter: q.replace('-', ' '),
      evaluations: rows.length,
      overall: a((e) => e.overallScore),
      quality: a((e) => e.qualityScore),
      delivery: a((e) => e.deliveryScore),
      price: a((e) => e.priceScore),
      responsiveness: a((e) => e.responsivenessScore),
    };
  });

  const categoryMap = new Map<string, SupplierCard[]>();
  for (const c of suppliers) {
    const list = categoryMap.get(c.category) ?? [];
    list.push(c);
    categoryMap.set(c.category, list);
  }
  const categories = [...categoryMap.entries()]
    .map(([category, list]) => ({
      category,
      suppliers: list.length,
      averageScore: avg((c) => c.overallScore, list) ?? 0,
      topScore: Math.max(...list.map((c) => c.overallScore)),
      topSupplier: list[0].vendorName,
    }))
    .sort((a, b) => b.averageScore - a.averageScore);

  const tiers = (['platinum', 'gold', 'silver', 'bronze'] as Tier[]).map((tier) => ({
    tier,
    count: suppliers.filter((c) => c.tier === tier).length,
  }));

  // Open action items from each vendor's latest evaluation.
  const now = today.getTime();
  const actions: {
    vendorId: string;
    vendorName: string;
    evaluationNumber: string | null;
    action: string;
    assignedTo: string | null;
    dueDate: string | null;
    status: string;
    overdue: boolean;
  }[] = [];
  for (const [vendorId, e] of latestByVendor) {
    for (const a of e.actionItems ?? []) {
      const status = a.status || 'Open';
      if (/^(completed|done|closed)$/i.test(status)) continue;
      const due = time(a.dueDate ?? null);
      actions.push({
        vendorId,
        vendorName: e.vendorName,
        evaluationNumber: e.evaluationNumber ?? null,
        action: a.action,
        assignedTo: a.assignedTo || null,
        dueDate: day(a.dueDate ?? null),
        status,
        overdue: due > 0 && due < now,
      });
    }
  }
  actions.sort(
    (a, b) =>
      Number(b.overdue) - Number(a.overdue) || (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'),
  );

  const withActions = new Set(actions.map((a) => a.vendorId));
  const needsPlan = suppliers
    .filter((c) => c.overallScore < 70 && !(c.vendorId && withActions.has(c.vendorId)))
    .map((c) => ({ vendorName: c.vendorName, overallScore: c.overallScore, vendorId: c.vendorId }));

  const reviewDue = suppliers.filter(
    (c) => !c.lastEvaluation || now - time(c.lastEvaluation) > reviewIntervalDays * 86_400_000,
  );

  // Evaluations still waiting for a second person to approve them.
  const pendingApproval = usable
    .filter((e) => !FINAL.has(e.status))
    .sort((a, b) => time(b.evaluationDate) - time(a.evaluationDate))
    .map((e) => ({
      id: e.id,
      evaluationNumber: e.evaluationNumber ?? null,
      vendorName: e.vendorName,
      overallScore: round1(num(e.overallScore)),
      grade: e.performanceGrade ?? null,
      evaluatorId: e.evaluatorId ?? null,
      evaluatorName: e.evaluatorName ?? null,
      evaluationDate: day(e.evaluationDate),
      status: e.status,
    }));

  return {
    summary: {
      suppliers: suppliers.length,
      evaluated: evaluated.length,
      provisional: suppliers.filter((c) => c.provisional).length,
      averageScore: avg((c) => c.overallScore),
      topTier: suppliers.filter((c) => c.tier === 'platinum').length,
      belowThreshold: suppliers.filter((c) => c.overallScore < 70).length,
      improving: suppliers.filter((c) => c.trend === 'up').length,
      declining: suppliers.filter((c) => c.trend === 'down').length,
      reviewDue: reviewDue.length,
      openActions: actions.length,
      overdueActions: actions.filter((a) => a.overdue).length,
      reviewIntervalDays,
    },
    suppliers,
    criteria,
    history,
    categories,
    tiers,
    actions,
    needsPlan,
    pendingApproval,
    reviewDue: reviewDue.map((c) => ({
      vendorName: c.vendorName,
      lastEvaluation: c.lastEvaluation,
    })),
  };
}

export type ScorecardOverview = ReturnType<typeof scorecardOverview>;
