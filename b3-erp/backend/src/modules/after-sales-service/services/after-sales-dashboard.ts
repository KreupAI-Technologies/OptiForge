/**
 * After-sales landing dashboard from the company's own records: service
 * contracts, warranty registrations and claims, service requests (with their
 * SLA state), installations, field-service jobs and service invoices.
 * "This month vs last month" trends compare calendar months; nothing here is
 * a target or a benchmark.
 */

type Money = string | number | null | undefined;
type When = Date | string | null | undefined;

export interface DashboardInput {
  today: Date;
  monthLabels: string[];
  contracts: {
    status: string;
    startDate: When;
    endDate: When;
    totalAmount: Money;
    createdAt: When;
  }[];
  warranties: { status: string; warrantyEndDate: When; extendedWarrantyEnd?: When }[];
  claims: { status: string; claimDate: When }[];
  requests: {
    status: string;
    priority: string;
    createdAt: When;
    completedAt: When;
    slaStatus: string;
  }[];
  installations: { status: string; scheduledDate: When }[];
  jobs: { status: string; scheduledDate: When; actualEndTime: When }[];
  invoices: {
    status: string;
    invoiceDate: When;
    dueDate: When;
    grandTotal: Money;
    amountPaid: Money;
    balanceDue: Money;
  }[];
}

const OPEN_REQUEST = ['open', 'acknowledged', 'in_progress', 'on_hold'];
const OPEN_CLAIM = ['submitted', 'under_review'];
const ACTIVE_JOB = ['scheduled', 'assigned', 'dispatched', 'in_progress'];
const BILLED = ['posted', 'partially_paid', 'paid'];

const num = (v: Money) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const time = (v: When) => (v ? new Date(v).getTime() : NaN);
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Percentage change, or null when the earlier figure is zero. */
const change = (now: number, before: number) =>
  before ? r1(((now - before) / before) * 100) : null;

/** Calendar day (local) of a date column, comparable with today's local day. */
const dayOf = (v: When) => {
  if (!v) return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime())
    ? null
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function afterSalesDashboard(input: DashboardInput) {
  const { today } = input;
  const todayKey = dayOf(today)!;
  const in30 = dayOf(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30))!;
  const monthStart = (back: number) =>
    new Date(today.getFullYear(), today.getMonth() - back, 1).getTime();
  const thisMonth = monthStart(0);
  const lastMonth = monthStart(1);
  const inMonth = (v: When, start: number, end: number) => {
    const t = time(v);
    return t >= start && t < end;
  };
  const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1).getTime();

  // Contracts in force today.
  const live = input.contracts.filter((c) => {
    const s = dayOf(c.startDate);
    const e = dayOf(c.endDate);
    return c.status === 'active' && (!s || s <= todayKey) && (!e || e >= todayKey);
  });
  const contracts = {
    active: live.length,
    value: r2(live.reduce((s, c) => s + num(c.totalAmount), 0)),
    expiringIn30Days: live.filter((c) => {
      const e = dayOf(c.endDate);
      return !!e && e <= in30;
    }).length,
  };

  const warranties = {
    active: input.warranties.filter((w) => {
      const end = dayOf(w.extendedWarrantyEnd) ?? dayOf(w.warrantyEndDate);
      return w.status === 'active' && (!end || end >= todayKey);
    }).length,
    claims: input.claims.length,
    openClaims: input.claims.filter((c) => OPEN_CLAIM.includes(c.status)).length,
  };

  const open = input.requests.filter((r) => OPEN_REQUEST.includes(r.status));
  const tickets = {
    open: open.length,
    critical: open.filter((r) => r.priority === 'critical').length,
    atRisk: open.filter((r) => r.slaStatus === 'at_risk').length,
    breachedOpen: open.filter((r) => r.slaStatus === 'breached').length,
  };

  const installations = {
    scheduled: input.installations.filter((i) => i.status === 'scheduled').length,
    inProgress: input.installations.filter((i) => i.status === 'in_progress').length,
    pending: input.installations.filter((i) => i.status === 'pending').length,
  };

  const fieldService = {
    active: input.jobs.filter((j) => ACTIVE_JOB.includes(j.status)).length,
    completedThisMonth: input.jobs.filter(
      (j) =>
        j.status === 'completed' &&
        inMonth(j.actualEndTime ?? j.scheduledDate, thisMonth, nextMonth),
    ).length,
  };

  const billed = input.invoices.filter((i) => BILLED.includes(i.status));
  const billing = {
    invoiced: r2(billed.reduce((s, i) => s + num(i.grandTotal), 0)),
    collected: r2(billed.reduce((s, i) => s + num(i.amountPaid), 0)),
    outstanding: r2(billed.reduce((s, i) => s + num(i.balanceDue), 0)),
    overdue: billed.filter((i) => {
      const due = dayOf(i.dueDate);
      return !!due && due < todayKey && num(i.balanceDue) > 0;
    }).length,
  };

  // Invoiced per month, last 6 calendar months (oldest first).
  const revenueByMonth = Array.from({ length: 6 }, (_, k) => {
    const back = 5 - k;
    const s = monthStart(back);
    const e = monthStart(back - 1);
    return {
      month: input.monthLabels[new Date(s).getMonth()],
      amount: r2(
        billed
          .filter((i) => inMonth(i.invoiceDate, s, e))
          .reduce((x, i) => x + num(i.grandTotal), 0),
      ),
    };
  });

  // SLA compliance of requests completed in a month.
  const compliance = (start: number, end: number) => {
    const done = input.requests.filter((r) => inMonth(r.completedAt, start, end));
    return done.length
      ? r1((done.filter((r) => r.slaStatus === 'met').length / done.length) * 100)
      : null;
  };
  const slaThis = compliance(thisMonth, nextMonth);
  const slaLast = compliance(lastMonth, thisMonth);
  const count = <T>(rows: T[], at: (r: T) => When, s: number, e: number) =>
    rows.filter((r) => inMonth(at(r), s, e)).length;
  const revThis = revenueByMonth[5].amount;
  const revLast = revenueByMonth[4].amount;

  const trends = {
    contracts: change(
      count(input.contracts, (c) => c.createdAt, thisMonth, nextMonth),
      count(input.contracts, (c) => c.createdAt, lastMonth, thisMonth),
    ),
    tickets: change(
      count(input.requests, (r) => r.createdAt, thisMonth, nextMonth),
      count(input.requests, (r) => r.createdAt, lastMonth, thisMonth),
    ),
    revenue: change(revThis, revLast),
    /** Percentage points, this month's completed requests vs last month's. */
    slaPoints: slaThis != null && slaLast != null ? r1(slaThis - slaLast) : null,
  };

  return {
    contracts,
    warranties,
    tickets,
    installations,
    fieldService,
    billing,
    revenueByMonth,
    trends,
  };
}
