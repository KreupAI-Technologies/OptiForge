/**
 * Vendor performance for a period, from:
 * - vendor evaluations (latest per vendor as of the period end; Rejected ones
 *   ignored): overall and sub-scores, trend against the evaluation before it;
 * - committed purchase orders dated in the period: order count and spend;
 * - goods receipts dated in the period: on-time delivery (receipt date vs the
 *   PO's delivery date), lead time (PO date to receipt) and acceptance (accepted
 *   vs rejected value);
 * - procurement inspections with a result, updated in the period.
 * The previous period of the same length gives the comparison figures.
 */

export type Period = 'month' | 'quarter' | 'year';
const DAY = 86_400_000;
const COMMITTED = new Set([
  'Approved',
  'In Progress',
  'Partially Received',
  'Fully Received',
  'Closed',
]);
const NOT_RECEIVED = new Set(['Draft', 'Cancelled']);
/** Score change between two evaluations that counts as improving / declining. */
export const TREND_THRESHOLD = 3;

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r1 = (x: number) => Math.round(x * 10) / 10;
const avg = (xs: number[]) => (xs.length ? r1(xs.reduce((s, x) => s + x, 0) / xs.length) : null);
const time = (v: Date | string | null | undefined) => (v ? new Date(v).getTime() : NaN);
/** Calendar day as a local-midnight timestamp, so date-only strings and Date values compare alike. */
export const dayStart = (v: Date | string | null | undefined) => {
  if (!v) return NaN;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split('-').map(Number);
    return new Date(y, m - 1, d).getTime();
  }
  const x = new Date(v);
  return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
};

export function periodRange(period: Period, today: Date) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const startMonth = period === 'month' ? m : period === 'quarter' ? Math.floor(m / 3) * 3 : 0;
  const len = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
  const from = new Date(y, startMonth, 1);
  const to = new Date(y, startMonth + len, 1);
  const prevFrom = new Date(y, startMonth - len, 1);
  return { from, to, prevFrom, prevTo: from };
}

export interface PerfVendor {
  id: string;
  name: string;
  code?: string | null;
  category?: string | null;
}
export interface PerfEvaluation {
  vendorId: string;
  vendorName?: string | null;
  vendorCode?: string | null;
  vendorCategory?: string | null;
  status?: string | null;
  evaluationDate?: Date | string | null;
  overallScore?: number | string | null;
  qualityScore?: number | string | null;
  deliveryScore?: number | string | null;
  priceScore?: number | string | null;
  responsivenessScore?: number | string | null;
  complianceScore?: number | string | null;
}
export interface PerfOrder {
  id: string;
  vendorId?: string | null;
  status?: string | null;
  poDate?: Date | string | null;
  deliveryDate?: Date | string | null;
  totalAmount?: number | string | null;
}
export interface PerfReceipt {
  purchaseOrderId?: string | null;
  vendorId?: string | null;
  status?: string | null;
  grnDate?: Date | string | null;
  totalAcceptedAmount?: number | string | null;
  totalRejectedAmount?: number | string | null;
}
export interface PerfInspection {
  supplierId?: string | null;
  supplier?: string | null;
  result?: string | null;
  quantity?: number | null;
  defectsFound?: number | null;
  updatedAt?: Date | string | null;
}

type DeliveryBucket = 'early' | 'onTime' | 'late1to3' | 'lateOver3';

export function receiptStats(receipts: PerfReceipt[], poById: Map<string, PerfOrder>) {
  const buckets: Record<DeliveryBucket, number> = {
    early: 0,
    onTime: 0,
    late1to3: 0,
    lateOver3: 0,
  };
  const leadTimes: number[] = [];
  let accepted = 0;
  let rejected = 0;
  let timed = 0;
  for (const r of receipts) {
    accepted += num(r.totalAcceptedAmount);
    rejected += num(r.totalRejectedAmount);
    const po = r.purchaseOrderId ? poById.get(r.purchaseOrderId) : undefined;
    const got = dayStart(r.grnDate);
    if (po && Number.isFinite(dayStart(po.poDate)) && Number.isFinite(got))
      leadTimes.push(Math.round((got - dayStart(po.poDate)) / DAY));
    const due = po ? dayStart(po.deliveryDate) : NaN;
    if (!Number.isFinite(due) || !Number.isFinite(got)) continue;
    timed++;
    const late = Math.round((got - due) / DAY);
    buckets[late < 0 ? 'early' : late === 0 ? 'onTime' : late <= 3 ? 'late1to3' : 'lateOver3']++;
  }
  return {
    receipts: receipts.length,
    timed,
    buckets,
    onTimeRate: timed ? r1(((buckets.early + buckets.onTime) / timed) * 100) : null,
    avgLeadTime: avg(leadTimes),
    acceptanceRate: accepted + rejected ? r1((accepted / (accepted + rejected)) * 100) : null,
  };
}

function inspectionStats(rows: PerfInspection[]) {
  const d = rows.filter((i) => i.result === 'pass' || i.result === 'fail');
  const qty = d.reduce((s, i) => s + num(i.quantity), 0);
  return {
    inspections: d.length,
    passed: d.filter((i) => i.result === 'pass').length,
    failed: d.filter((i) => i.result === 'fail').length,
    defectRate: qty ? r1((d.reduce((s, i) => s + num(i.defectsFound), 0) / qty) * 100) : null,
  };
}

export const riskFromScore = (score: number | null): 'low' | 'medium' | 'high' | null =>
  score === null ? null : score >= 80 ? 'low' : score >= 65 ? 'medium' : 'high';

export function vendorPerformance(input: {
  vendors: PerfVendor[];
  evaluations: PerfEvaluation[];
  orders: PerfOrder[];
  receipts: PerfReceipt[];
  inspections: PerfInspection[];
  period: Period;
  category?: string | null;
  today: Date;
  monthLabels: string[];
  months?: number;
}) {
  const { period, today } = input;
  const range = periodRange(period, today);
  const inRange = (v: Date | string | null | undefined, from: Date, to: Date) => {
    const x = dayStart(v);
    return Number.isFinite(x) && x >= from.getTime() && x < to.getTime();
  };
  const vendorById = new Map(input.vendors.map((v) => [v.id, v]));
  const poById = new Map(input.orders.map((o) => [o.id, o]));
  const evals = input.evaluations
    .filter((e) => e.status !== 'Rejected' && Number.isFinite(time(e.evaluationDate)))
    .sort((a, b) => time(b.evaluationDate) - time(a.evaluationDate));
  const latestAsOf = (vendorId: string, before: Date) =>
    evals.filter((e) => e.vendorId === vendorId && dayStart(e.evaluationDate) < before.getTime());

  const categoryOf = (id: string) => {
    const v = vendorById.get(id);
    return v?.category || evals.find((e) => e.vendorId === id)?.vendorCategory || 'Uncategorised';
  };
  const wanted = (id: string) =>
    !input.category || input.category === 'all' || categoryOf(id) === input.category;

  const committed = input.orders.filter((o) => COMMITTED.has(String(o.status)));
  const received = input.receipts.filter((r) => !NOT_RECEIVED.has(String(r.status)));
  const slice = (from: Date, to: Date) => ({
    orders: committed.filter(
      (o) => o.vendorId && wanted(o.vendorId) && inRange(o.poDate, from, to),
    ),
    receipts: received.filter(
      (r) => r.vendorId && wanted(r.vendorId) && inRange(r.grnDate, from, to),
    ),
    inspections: input.inspections.filter(
      (i) => i.supplierId && wanted(i.supplierId) && inRange(i.updatedAt, from, to),
    ),
  });
  const cur = slice(range.from, range.to);
  const prev = slice(range.prevFrom, range.prevTo);

  const ids = new Set<string>();
  for (const e of evals) if (dayStart(e.evaluationDate) < range.to.getTime()) ids.add(e.vendorId);
  for (const o of cur.orders) ids.add(o.vendorId!);
  for (const r of cur.receipts) ids.add(r.vendorId!);

  const vendors = Array.from(ids)
    .filter(wanted)
    .map((id) => {
      const history = latestAsOf(id, range.to);
      const e = history[0];
      const before = history[1];
      const score = e ? num(e.overallScore) : null;
      const diff = e && before ? num(e.overallScore) - num(before.overallScore) : null;
      const orders = cur.orders.filter((o) => o.vendorId === id);
      const rs = receiptStats(
        cur.receipts.filter((r) => r.vendorId === id),
        poById,
      );
      const ins = inspectionStats(cur.inspections.filter((i) => i.supplierId === id));
      const v = vendorById.get(id);
      return {
        vendorId: id,
        vendorName: v?.name || e?.vendorName || id,
        vendorCode: v?.code || e?.vendorCode || '',
        category: categoryOf(id),
        evaluatedAt: e?.evaluationDate
          ? new Date(e.evaluationDate).toISOString().slice(0, 10)
          : null,
        overallScore: score,
        qualityScore: e ? num(e.qualityScore) : null,
        deliveryScore: e ? num(e.deliveryScore) : null,
        priceScore: e ? num(e.priceScore) : null,
        serviceScore: e ? num(e.responsivenessScore) : null,
        complianceScore: e ? num(e.complianceScore) : null,
        orderVolume: orders.length,
        totalSpend: orders.reduce((s, o) => s + num(o.totalAmount), 0),
        receipts: rs.receipts,
        onTimeDeliveryRate: rs.onTimeRate,
        averageLeadTime: rs.avgLeadTime,
        acceptanceRate: rs.acceptanceRate,
        inspections: ins.inspections,
        defectRate: ins.defectRate,
        riskLevel: riskFromScore(score),
        trend:
          diff === null
            ? null
            : diff >= TREND_THRESHOLD
              ? 'improving'
              : diff <= -TREND_THRESHOLD
                ? 'declining'
                : 'stable',
      };
    })
    .sort((a, b) => (b.overallScore ?? -1) - (a.overallScore ?? -1) || b.totalSpend - a.totalSpend);

  const avgScoreAsOf = (before: Date) =>
    avg(
      Array.from(new Set(evals.map((e) => e.vendorId)))
        .filter(wanted)
        .map((id) => latestAsOf(id, before)[0])
        .filter(Boolean)
        .map((e) => num(e!.overallScore)),
    );
  const curReceipts = receiptStats(cur.receipts, poById);
  const prevReceipts = receiptStats(prev.receipts, poById);
  const spend = (os: PerfOrder[]) => os.reduce((s, o) => s + num(o.totalAmount), 0);
  const delta = (a: number | null, b: number | null) =>
    a === null || b === null ? null : r1(a - b);
  const evaluated = vendors.filter((v) => v.overallScore !== null);

  const stats = {
    avgScore: avgScoreAsOf(range.to),
    avgScoreChange: delta(avgScoreAsOf(range.to), avgScoreAsOf(range.prevTo)),
    onTimeRate: curReceipts.onTimeRate,
    onTimeChange: delta(curReceipts.onTimeRate, prevReceipts.onTimeRate),
    acceptanceRate: curReceipts.acceptanceRate,
    acceptanceChange: delta(curReceipts.acceptanceRate, prevReceipts.acceptanceRate),
    totalSpend: spend(cur.orders),
    previousSpend: spend(prev.orders),
    orders: cur.orders.length,
    receipts: curReceipts.receipts,
    timedReceipts: curReceipts.timed,
    avgLeadTime: curReceipts.avgLeadTime,
    evaluated: evaluated.length,
    highRiskVendors: vendors.filter((v) => v.riskLevel === 'high').length,
    improvingVendors: vendors.filter((v) => v.trend === 'improving').length,
    decliningVendors: vendors.filter((v) => v.trend === 'declining').length,
  };

  const months = input.months ?? 6;
  const trend = Array.from({ length: months }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() - (months - 1 - i), 1);
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    const rows = evals.filter((e) => wanted(e.vendorId) && inRange(e.evaluationDate, d, next));
    const a = (k: keyof PerfEvaluation) => avg(rows.map((e) => num(e[k])));
    return {
      month: input.monthLabels[d.getMonth()],
      evaluations: rows.length,
      quality: a('qualityScore'),
      delivery: a('deliveryScore'),
      price: a('priceScore'),
      service: a('responsivenessScore'),
    };
  });

  const cats = new Map<string, number[]>();
  for (const v of evaluated)
    cats.set(v.category, [...(cats.get(v.category) ?? []), v.overallScore!]);
  const categoryPerformance = Array.from(cats.entries())
    .map(([category, scores]) => ({ category, score: avg(scores)!, vendors: scores.length }))
    .sort((a, b) => b.score - a.score);

  const b = curReceipts.buckets;
  const deliveryDistribution = [
    { name: 'Early', key: 'early', value: b.early },
    { name: 'On time', key: 'onTime', value: b.onTime },
    { name: '1-3 days late', key: 'late1to3', value: b.late1to3 },
    { name: 'More than 3 days late', key: 'lateOver3', value: b.lateOver3 },
  ];

  const bySupplier = new Map<string, PerfInspection[]>();
  for (const i of cur.inspections)
    bySupplier.set(i.supplierId!, [...(bySupplier.get(i.supplierId!) ?? []), i]);
  const inspectionResults = Array.from(bySupplier.entries())
    .map(([id, rows]) => {
      const s = inspectionStats(rows);
      return {
        supplier: vendorById.get(id)?.name || rows[0].supplier || id,
        passed: s.passed,
        failed: s.failed,
        defectRate: s.defectRate,
      };
    })
    .filter((r) => r.passed + r.failed > 0)
    .sort((x, y) => y.passed + y.failed - (x.passed + x.failed))
    .slice(0, 10);

  const categories = Array.from(
    new Set([
      ...input.vendors.map((v) => v.category).filter(Boolean),
      ...evals.map((e) => e.vendorCategory).filter(Boolean),
    ] as string[]),
  ).sort();

  return {
    period: { name: period, from: range.from.toISOString(), to: range.to.toISOString() },
    categories,
    stats,
    trend,
    categoryPerformance,
    deliveryDistribution,
    inspectionResults,
    vendors,
  };
}

export type VendorPerformanceOverview = ReturnType<typeof vendorPerformance>;
