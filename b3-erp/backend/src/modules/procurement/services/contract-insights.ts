/**
 * Contract register checks and consumption.
 *
 * Consumption: no purchase order carries a contract reference, so a
 * contract's ordered value is the committed purchase orders placed with its
 * vendor inside the contract period. That is the usual "spend under
 * contract" measure.
 *
 * Compliance: each live contract is run through a fixed list of checks; its
 * score is the share it passes and its risk follows its worst failure.
 */

export interface ContractRow {
  id: string;
  contractNumber: string;
  title: string;
  status: string;
  vendorId?: string | null;
  vendorName?: string | null;
  startDate: Date | string | null;
  endDate: Date | string | null;
  totalValue: number | string | null;
  paymentTerms?: string | null;
  autoRenewal?: boolean | null;
  renewalNoticeDays?: number | null;
  approvedAt?: Date | string | null;
  department?: string | null;
  createdAt?: Date | string | null;
  lifecycleHistory?: { action: string; at: string; by: string; note?: string }[] | null;
}

export interface PoRow {
  vendorId?: string | null;
  poDate: Date | string | null;
  totalAmount: number | string | null;
}

export type Severity = 'critical' | 'high' | 'medium' | 'low';

const DAY = 86_400_000;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const round1 = (n: number) => Math.round(n * 10) / 10;
const time = (v: Date | string | null | undefined) => {
  if (!v) return NaN;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : NaN;
};
const day = (t: number) => (Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null);

const LIVE = new Set(['active', 'suspended']);
const CHECKS: { key: string; label: string; severity: Severity }[] = [
  { key: 'pastEnd', label: 'Still active after its end date', severity: 'critical' },
  { key: 'unapproved', label: 'Active without a recorded approval', severity: 'high' },
  { key: 'overConsumed', label: 'Orders exceed the contract value', severity: 'high' },
  { key: 'noticeOpen', label: 'Renewal notice period open, no auto-renewal', severity: 'high' },
  { key: 'lowUse', label: 'Under 25% used with under 25% of the term left', severity: 'medium' },
  { key: 'noPaymentTerms', label: 'No payment terms recorded', severity: 'low' },
  { key: 'noDepartment', label: 'No owning department', severity: 'low' },
];
const RANK: Record<Severity, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function contractInsights(contracts: ContractRow[], pos: PoRow[], today = new Date()) {
  const now = today.getTime();

  const perContract = contracts.map((c) => {
    const start = time(c.startDate);
    const end = time(c.endDate);
    const value = num(c.totalValue);
    const placed = pos.filter((p) => {
      const t = time(p.poDate);
      return !!c.vendorId && p.vendorId === c.vendorId && t >= start && t <= end + DAY - 1;
    });
    const ordered = placed.reduce((s, p) => s + num(p.totalAmount), 0);
    const utilization = value > 0 ? round1((ordered / value) * 100) : null;
    const noticeDays = c.renewalNoticeDays ?? 30;
    const noticeOpens = Number.isFinite(end) ? end - noticeDays * DAY : NaN;
    const termLeft =
      Number.isFinite(start) && Number.isFinite(end) && end > start
        ? (end - now) / (end - start)
        : null;

    const failed: string[] = [];
    if (LIVE.has(c.status)) {
      if (Number.isFinite(end) && end + DAY - 1 < now) failed.push('pastEnd');
      if (!c.approvedAt) failed.push('unapproved');
      if (value > 0 && ordered > value) failed.push('overConsumed');
      if (!c.autoRenewal && Number.isFinite(noticeOpens) && noticeOpens <= now && end >= now)
        failed.push('noticeOpen');
      if (utilization !== null && utilization < 25 && termLeft !== null && termLeft < 0.25)
        failed.push('lowUse');
      if (!c.paymentTerms?.trim()) failed.push('noPaymentTerms');
      if (!c.department?.trim()) failed.push('noDepartment');
    }
    const issues = CHECKS.filter((k) => failed.includes(k.key));
    const worst = issues.reduce<Severity | null>(
      (w, i) => (!w || RANK[i.severity] > RANK[w] ? i.severity : w),
      null,
    );
    return {
      id: c.id,
      contractNumber: c.contractNumber,
      orderedValue: Math.round(ordered * 100) / 100,
      poCount: placed.length,
      utilization,
      noticeOpensOn: day(noticeOpens),
      daysToEnd: Number.isFinite(end) ? Math.ceil((end - now) / DAY) : null,
      live: LIVE.has(c.status),
      compliance: LIVE.has(c.status)
        ? Math.round(((CHECKS.length - issues.length) / CHECKS.length) * 100)
        : null,
      risk: !LIVE.has(c.status)
        ? null
        : worst === 'critical' || worst === 'high'
          ? 'high'
          : worst === 'medium'
            ? 'medium'
            : 'low',
      issues: issues.map((i) => ({ key: i.key, label: i.label, severity: i.severity })),
    };
  });

  const byId = new Map(contracts.map((c) => [c.id, c]));
  const live = perContract.filter((p) => p.live);

  // Issues summarised by check.
  const issueSummary = CHECKS.map((k) => {
    const hit = perContract.filter((p) => p.issues.some((i) => i.key === k.key));
    return {
      key: k.key,
      issue: k.label,
      severity: k.severity,
      contracts: hit.length,
      contractNumbers: hit.map((h) => h.contractNumber),
    };
  }).filter((s) => s.contracts > 0);

  // Audit trail from every contract's lifecycle history.
  const audit = contracts
    .flatMap((c) =>
      (c.lifecycleHistory ?? []).map((e) => ({
        contractNumber: c.contractNumber,
        action: e.action,
        at: e.at,
        by: e.by,
        note: e.note ?? null,
      })),
    )
    .sort((a, b) => time(b.at) - time(a.at))
    .slice(0, 20);

  // Renewal pipeline: live contracts ending within 90 days or whose notice period is open.
  const renewals = perContract
    .filter(
      (p) =>
        p.live &&
        p.daysToEnd !== null &&
        (p.daysToEnd <= 90 || (p.noticeOpensOn !== null && time(p.noticeOpensOn) <= now)),
    )
    .map((p) => {
      const c = byId.get(p.id)!;
      return {
        id: p.id,
        contractNumber: p.contractNumber,
        title: c.title,
        vendorName: c.vendorName ?? null,
        endDate: day(time(c.endDate)),
        daysToEnd: p.daysToEnd,
        noticeOpensOn: p.noticeOpensOn,
        autoRenewal: !!c.autoRenewal,
        utilization: p.utilization,
        value: num(c.totalValue),
      };
    })
    .sort((a, b) => (a.daysToEnd ?? 0) - (b.daysToEnd ?? 0));

  const deptMap = new Map<string, number>();
  for (const c of contracts) {
    if (!LIVE.has(c.status)) continue;
    const k = c.department?.trim() || 'Unassigned';
    deptMap.set(k, (deptMap.get(k) ?? 0) + num(c.totalValue));
  }
  const valueByDepartment = [...deptMap.entries()]
    .map(([department, value]) => ({ department, value }))
    .sort((a, b) => b.value - a.value);

  // Process measures from lifecycle history.
  const approvalDays: number[] = [];
  let renewed = 0;
  let ended = 0;
  for (const c of contracts) {
    const h = c.lifecycleHistory ?? [];
    const created = time(c.createdAt) || time(h.find((e) => e.action === 'created')?.at);
    const approved = time(h.find((e) => e.action === 'approved')?.at) || time(c.approvedAt);
    if (Number.isFinite(created) && Number.isFinite(approved) && approved >= created)
      approvalDays.push((approved - created) / DAY);
    if (h.some((e) => e.action === 'renewed')) renewed++;
    if (['expired', 'terminated'].includes(c.status) || h.some((e) => e.action === 'renewed'))
      ended++;
  }
  const utilizations = live.map((p) => p.utilization).filter((u): u is number => u !== null);
  const avg = (xs: number[]) =>
    xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

  return {
    summary: {
      live: live.length,
      liveValue: contracts
        .filter((c) => LIVE.has(c.status))
        .reduce((s, c) => s + num(c.totalValue), 0),
      orderedUnderContract: Math.round(live.reduce((s, p) => s + p.orderedValue, 0) * 100) / 100,
      endingIn30Days: live.filter(
        (p) => p.daysToEnd !== null && p.daysToEnd >= 0 && p.daysToEnd <= 30,
      ).length,
      averageCompliance: avg(live.map((p) => p.compliance ?? 0)),
      highRisk: live.filter((p) => p.risk === 'high').length,
      mediumRisk: live.filter((p) => p.risk === 'medium').length,
      openIssues: live.reduce((s, p) => s + p.issues.length, 0),
    },
    perContract,
    checks: CHECKS,
    issueSummary,
    audit,
    renewals,
    valueByDepartment,
    analytics: {
      averageUtilization: avg(utilizations),
      contractsWithoutOrders: live.filter((p) => p.poCount === 0).length,
      averageApprovalDays: avg(approvalDays),
      renewalRate: ended ? Math.round((renewed / ended) * 100) : null,
      renewedContracts: renewed,
    },
  };
}

export type ContractInsights = ReturnType<typeof contractInsights>;
