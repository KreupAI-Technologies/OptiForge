/**
 * Read models for the vendor-management dashboard, from the vendor master,
 * purchase orders, goods receipts, vendor evaluations and contracts.
 * Nothing here is estimated: a figure the records don't hold is null.
 */
const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const day = (d: unknown) => (d ? new Date(d as string).toISOString().slice(0, 10) : '');
const DAY_MS = 86_400_000;

export const COMMITTED = new Set([
  'approved',
  'in progress',
  'partially received',
  'fully received',
  'closed',
]);
const OPEN_PO = new Set(['approved', 'in progress', 'partially received']);
const ONBOARDING = new Set([
  'prospective',
  'documentation pending',
  'documentation_pending',
  'on hold',
  'on_hold',
]);
const BLOCKED = new Set(['blacklisted', 'suspended']);
const ACTIVE = new Set(['active', 'onboarded']);
const lower = (s: unknown) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/_/g, ' ');

export interface VmVendor {
  id: string;
  name: string;
  status: string;
  createdAt: Date | string | null;
}
export interface VmOrder {
  id: string;
  poNumber: string;
  vendorId: string | null;
  vendorName: string | null;
  status: string;
  poDate: Date | string | null;
  deliveryDate?: Date | string | null;
  totalAmount: number | string | null;
  createdAt?: Date | string | null;
}
export interface VmEvaluation {
  id: string;
  vendorId: string;
  vendorName?: string | null;
  evaluationDate: Date | string | null;
  status?: string | null;
  overallScore: number | string | null;
  rejectionRate?: number | string | null;
  averageDeliveryDelay?: number | string | null;
  qualityScore?: number | string | null;
  deliveryScore?: number | string | null;
  priceScore?: number | string | null;
}
export interface VmReceipt {
  id: string;
  grnNumber?: string | null;
  vendorId: string | null;
  vendorName?: string | null;
  grnDate: Date | string | null;
  status: string;
  purchaseOrderId?: string | null;
}
export interface VmContract {
  id: string;
  contractNumber?: string | null;
  vendorId: string | null;
  vendorName?: string | null;
  status: string;
  endDate: Date | string | null;
}

export function latestEvaluations(evaluations: VmEvaluation[]): Map<string, VmEvaluation> {
  const out = new Map<string, VmEvaluation>();
  for (const e of evaluations) {
    if (lower(e.status) === 'rejected' || lower(e.status) === 'cancelled') continue;
    const cur = out.get(e.vendorId);
    if (!cur || new Date(e.evaluationDate ?? 0) > new Date(cur.evaluationDate ?? 0))
      out.set(e.vendorId, e);
  }
  return out;
}

export function vendorSummary(
  vendors: VmVendor[],
  orders: VmOrder[],
  evaluations: VmEvaluation[],
  now: Date,
) {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearStart = new Date(now.getFullYear(), 0, 1);
  const latest = latestEvaluations(evaluations);
  const scores = [...latest.values()].map((e) => num(e.overallScore));
  const committed = orders.filter((o) => COMMITTED.has(lower(o.status)));
  const inYear = committed.filter((o) => o.poDate && new Date(o.poDate) >= yearStart);
  return {
    totalVendors: vendors.length,
    activeVendors: vendors.filter((v) => ACTIVE.has(lower(v.status))).length,
    newThisMonth: vendors.filter((v) => v.createdAt && new Date(v.createdAt) >= monthStart).length,
    inOnboarding: vendors.filter((v) => ONBOARDING.has(lower(v.status))).length,
    blocked: vendors.filter((v) => BLOCKED.has(lower(v.status))).length,
    evaluatedVendors: latest.size,
    /** Average of each vendor's latest evaluation score (0-100); null when none evaluated. */
    averageScore: scores.length
      ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
      : null,
    spendYtd: Math.round(inYear.reduce((s, o) => s + num(o.totalAmount), 0) * 100) / 100,
    posThisMonth: committed.filter((o) => o.poDate && new Date(o.poDate) >= monthStart).length,
  };
}

/** Per-vendor operational figures for the performance table. */
/**
 * Per vendor: open POs, last PO date, PO count, committed spend (all time and
 * this calendar year), average GRN lead time, latest evaluation rejection rate.
 */
export function vendorOperations(
  orders: VmOrder[],
  receipts: VmReceipt[],
  evaluations: VmEvaluation[],
  now: Date = new Date(),
) {
  const latest = latestEvaluations(evaluations);
  const poById = new Map(orders.map((o) => [o.id, o]));
  type Ops = {
    openPOs: number;
    lastPoDate: string | null;
    avgLeadDays: number | null;
    rejectionRate: number | null;
    totalPOs: number;
    spend: number;
    ytdSpend: number;
  };
  const blank = (): Ops => ({
    openPOs: 0,
    lastPoDate: null,
    avgLeadDays: null,
    rejectionRate: null,
    totalPOs: 0,
    spend: 0,
    ytdSpend: 0,
  });
  const out = new Map<string, Ops>();
  const year = now.getFullYear();
  const lead = new Map<string, number[]>();
  for (const o of orders) {
    if (!o.vendorId) continue;
    const row = out.get(o.vendorId) ?? blank();
    if (OPEN_PO.has(lower(o.status))) row.openPOs++;
    const d = day(o.poDate);
    if (d && (!row.lastPoDate || d > row.lastPoDate)) row.lastPoDate = d;
    if (COMMITTED.has(lower(o.status))) {
      row.totalPOs++;
      row.spend += num(o.totalAmount);
      if (d && Number(d.slice(0, 4)) === year) row.ytdSpend += num(o.totalAmount);
    }
    out.set(o.vendorId, row);
  }
  for (const r of receipts) {
    const po = r.purchaseOrderId ? poById.get(r.purchaseOrderId) : undefined;
    if (!po?.vendorId || !po.poDate || !r.grnDate) continue;
    const days = Math.round(
      (new Date(r.grnDate).getTime() - new Date(po.poDate).getTime()) / DAY_MS,
    );
    if (days < 0) continue;
    lead.set(po.vendorId, [...(lead.get(po.vendorId) ?? []), days]);
  }
  for (const [vendorId, list] of lead) {
    const row = out.get(vendorId) ?? blank();
    row.avgLeadDays = Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10;
    out.set(vendorId, row);
  }
  for (const [vendorId, e] of latest) {
    if (e.rejectionRate == null) continue;
    const row = out.get(vendorId) ?? blank();
    row.rejectionRate = num(e.rejectionRate);
    out.set(vendorId, row);
  }
  return out;
}

/** Vendors whose latest evaluation, status or spend concentration needs attention. */
export function vendorRisks(vendors: VmVendor[], orders: VmOrder[], evaluations: VmEvaluation[]) {
  const latest = latestEvaluations(evaluations);
  const spend = new Map<string, number>();
  let total = 0;
  for (const o of orders) {
    if (!COMMITTED.has(lower(o.status)) || !o.vendorId) continue;
    total += num(o.totalAmount);
    spend.set(o.vendorId, (spend.get(o.vendorId) ?? 0) + num(o.totalAmount));
  }
  return vendors
    .map((v) => {
      const e = latest.get(v.id);
      const score = e ? num(e.overallScore) : null;
      const share = total ? Math.round(((spend.get(v.id) ?? 0) / total) * 1000) / 10 : 0;
      const issues: string[] = [];
      if (e && num(e.qualityScore) < 60) issues.push(`Quality score ${num(e.qualityScore)}`);
      if (e && num(e.deliveryScore) < 60) issues.push(`Delivery score ${num(e.deliveryScore)}`);
      if (e && num(e.rejectionRate) > 5) issues.push(`Rejection rate ${num(e.rejectionRate)}%`);
      if (BLOCKED.has(lower(v.status))) issues.push(`Status: ${v.status}`);
      if (share >= 30) issues.push(`${share}% of committed spend`);
      if (!e && (spend.get(v.id) ?? 0) > 0) issues.push('Buying without an evaluation');
      const level: 'high' | 'medium' | 'low' =
        (score !== null && score < 60) || BLOCKED.has(lower(v.status))
          ? 'high'
          : issues.length
            ? 'medium'
            : 'low';
      return {
        vendorId: v.id,
        vendorName: v.name,
        riskLevel: level,
        issues,
        evaluationScore: score,
        evaluatedAt: e ? day(e.evaluationDate) : null,
        rejectionRate: e?.rejectionRate == null ? null : num(e.rejectionRate),
        averageDeliveryDelay: e?.averageDeliveryDelay == null ? null : num(e.averageDeliveryDelay),
        spendShare: share,
      };
    })
    .filter((r) => r.riskLevel !== 'low')
    .sort((a, b) =>
      a.riskLevel === b.riskLevel ? b.spendShare - a.spendShare : a.riskLevel === 'high' ? -1 : 1,
    )
    .slice(0, 20);
}

export function pendingActions(
  vendors: VmVendor[],
  orders: VmOrder[],
  evaluations: VmEvaluation[],
  contracts: VmContract[],
  now: Date,
) {
  const latest = latestEvaluations(evaluations);
  const names = new Map(vendors.map((v) => [v.id, v.name]));
  const actions: Array<{
    id: string;
    actionType: 'approval' | 'review' | 'contract_renewal' | 'onboarding';
    vendorName: string;
    description: string;
    dueDate: string;
    priority: 'high' | 'medium' | 'low';
    link: string;
  }> = [];
  for (const o of orders) {
    if (lower(o.status) !== 'submitted') continue;
    const age = o.poDate ? (now.getTime() - new Date(o.poDate).getTime()) / DAY_MS : 0;
    actions.push({
      id: `po-${o.id}`,
      actionType: 'approval',
      vendorName: o.vendorName || names.get(o.vendorId ?? '') || '—',
      description: `PO ${o.poNumber} awaiting approval`,
      dueDate: day(o.deliveryDate),
      priority: age > 3 ? 'high' : 'medium',
      link: `/procurement/purchase-orders/view/${o.id}`,
    });
  }
  for (const v of vendors) {
    if (ONBOARDING.has(lower(v.status))) {
      actions.push({
        id: `vendor-${v.id}`,
        actionType: 'onboarding',
        vendorName: v.name,
        description: `Vendor onboarding: ${v.status}`,
        dueDate: '',
        priority: 'medium',
        link: `/procurement/vendors/${v.id}`,
      });
    }
  }
  const in60 = now.getTime() + 60 * DAY_MS;
  for (const c of contracts) {
    if (lower(c.status) !== 'active' || !c.endDate) continue;
    const end = new Date(c.endDate).getTime();
    if (end < now.getTime() || end > in60) continue;
    actions.push({
      id: `contract-${c.id}`,
      actionType: 'contract_renewal',
      vendorName: c.vendorName || names.get(c.vendorId ?? '') || '—',
      description: `Contract ${c.contractNumber ?? ''} ends ${day(c.endDate)}`.trim(),
      dueDate: day(c.endDate),
      priority: end - now.getTime() < 30 * DAY_MS ? 'high' : 'medium',
      link: `/procurement/contracts`,
    });
  }
  const yearAgo = now.getTime() - 365 * DAY_MS;
  const buying = new Set(
    orders
      .filter((o) => COMMITTED.has(lower(o.status)) && o.vendorId)
      .map((o) => o.vendorId as string),
  );
  for (const vendorId of buying) {
    const e = latest.get(vendorId);
    if (e && new Date(e.evaluationDate ?? 0).getTime() >= yearAgo) continue;
    actions.push({
      id: `review-${vendorId}`,
      actionType: 'review',
      vendorName: names.get(vendorId) ?? '—',
      description: e
        ? `Last evaluated ${day(e.evaluationDate)}: annual review due`
        : 'Never evaluated: first review due',
      dueDate: '',
      priority: 'low',
      link: `/procurement/supplier-scorecard`,
    });
  }
  const rank = { high: 0, medium: 1, low: 2 };
  return actions.sort((a, b) => rank[a.priority] - rank[b.priority]).slice(0, 25);
}

/** Latest purchase orders, goods receipts and evaluations, newest first. */
export function vendorActivities(
  orders: VmOrder[],
  receipts: VmReceipt[],
  evaluations: VmEvaluation[],
  limit = 20,
) {
  type A = {
    id: string;
    vendorName: string;
    activityType: 'po_created' | 'grn_received' | 'performance_review';
    description: string;
    at: string;
    status: 'success' | 'warning' | 'error' | 'info';
  };
  const rows: A[] = [];
  for (const o of orders) {
    const at = o.createdAt ?? o.poDate;
    if (!at) continue;
    const st = lower(o.status);
    rows.push({
      id: `po-${o.id}`,
      vendorName: o.vendorName ?? '—',
      activityType: 'po_created',
      description: `PO ${o.poNumber} (${o.status})`,
      at: new Date(at).toISOString(),
      status:
        st === 'rejected' || st === 'cancelled'
          ? 'error'
          : st === 'submitted'
            ? 'warning'
            : COMMITTED.has(st)
              ? 'success'
              : 'info',
    });
  }
  for (const r of receipts) {
    if (!r.grnDate) continue;
    rows.push({
      id: `grn-${r.id}`,
      vendorName: r.vendorName ?? '—',
      activityType: 'grn_received',
      description: `GRN ${r.grnNumber ?? ''} (${r.status})`.replace('  ', ' '),
      at: new Date(r.grnDate).toISOString(),
      status: lower(r.status) === 'rejected' ? 'error' : 'success',
    });
  }
  for (const e of evaluations) {
    if (!e.evaluationDate) continue;
    const s = num(e.overallScore);
    rows.push({
      id: `eval-${e.id}`,
      vendorName: e.vendorName ?? '—',
      activityType: 'performance_review',
      description: `Evaluation score ${s}`,
      at: new Date(e.evaluationDate).toISOString(),
      status: s < 60 ? 'warning' : 'info',
    });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}
