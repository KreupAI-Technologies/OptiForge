/**
 * One supplier's portal dashboard, from its own records: purchase orders,
 * goods receipts (on time vs the PO delivery date, accepted value), the
 * latest vendor evaluation, portal messages (answered = respondedAt set),
 * purchase invoices, portal quotes and documents.
 */
import {
  dayStart,
  receiptStats,
  type PerfOrder,
  type PerfReceipt,
} from './vendor-performance-insights';

const DAY = 86_400_000;
const NOT_PLACED = new Set(['Draft', 'Cancelled', 'Rejected']);
const COMMITTED = new Set([
  'Approved',
  'In Progress',
  'Partially Received',
  'Fully Received',
  'Closed',
]);
const DONE_PO = new Set(['Fully Received', 'Closed', 'Cancelled', 'Rejected', 'Draft']);
const NOT_RECEIVED = new Set(['Draft', 'Cancelled']);
const SETTLED_INVOICE = new Set(['Paid', 'Cancelled', 'Rejected']);

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r1 = (x: number) => Math.round(x * 10) / 10;
const iso = (v: Date | string | null | undefined) => {
  const t = dayStart(v);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export interface PortalOrder extends PerfOrder {
  poNumber?: string | null;
}
export interface PortalReceipt extends PerfReceipt {
  grnNumber?: string | null;
  purchaseOrderNumber?: string | null;
}
export interface PortalEvaluation {
  status?: string | null;
  evaluationDate?: Date | string | null;
  overallScore?: number | string | null;
  qualityScore?: number | string | null;
}
export interface PortalMessage {
  subject?: string | null;
  status?: string | null;
  createdAt?: Date | string | null;
  respondedAt?: Date | string | null;
}
export interface PortalInvoice {
  internalInvoiceNumber?: string | null;
  vendorInvoiceNumber?: string | null;
  status?: string | null;
  invoiceDate?: Date | string | null;
  dueDate?: Date | string | null;
  totalAmount?: number | string | null;
  updatedAt?: Date | string | null;
}
export interface PortalQuote {
  itemName?: string | null;
  reference?: string | null;
  status?: string | null;
  createdAt?: Date | string | null;
}
export interface PortalDocument {
  documentType?: string | null;
  fileName?: string | null;
  expiryDate?: Date | string | null;
}

export function supplierPortalPerformance(input: {
  orders: PortalOrder[];
  receipts: PortalReceipt[];
  evaluations: PortalEvaluation[];
  messages: PortalMessage[];
  invoices: PortalInvoice[];
  quotes: PortalQuote[];
  documents: PortalDocument[];
  today: Date;
  monthLabels: string[];
}) {
  const { today } = input;
  const todayT = dayStart(today);
  const poById = new Map(input.orders.map((o) => [o.id, o]));
  const placed = input.orders.filter((o) => !NOT_PLACED.has(String(o.status)));
  const committed = input.orders.filter((o) => COMMITTED.has(String(o.status)));
  const receipts = input.receipts.filter((r) => !NOT_RECEIVED.has(String(r.status)));
  const between = (v: Date | string | null | undefined, from: number, to: number) => {
    const t = dayStart(v);
    return Number.isFinite(t) && t >= from && t < to;
  };
  const after = todayT + DAY;
  const pctChange = (cur: number, prev: number) => (prev ? r1(((cur - prev) / prev) * 100) : null);

  // This week (Monday start) vs last week; this month vs last month.
  const weekStart = todayT - ((new Date(todayT).getDay() + 6) % 7) * DAY;
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime();
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1).getTime();
  const yearStart = new Date(today.getFullYear(), 0, 1).getTime();
  const lastYearStart = new Date(today.getFullYear() - 1, 0, 1).getTime();
  const lastYearSameDay =
    new Date(today.getFullYear() - 1, today.getMonth(), today.getDate()).getTime() + DAY;
  const count = (from: number, to: number) =>
    placed.filter((o) => between(o.poDate, from, to)).length;
  const spend = (from: number, to: number) =>
    committed
      .filter((o) => between(o.poDate, from, to))
      .reduce((s, o) => s + num(o.totalAmount), 0);

  const recent = receiptStats(
    receipts.filter((r) => between(r.grnDate, todayT - 89 * DAY, after)),
    poById,
  );
  const prior = receiptStats(
    receipts.filter((r) => between(r.grnDate, todayT - 179 * DAY, todayT - 89 * DAY)),
    poById,
  );

  const evals = input.evaluations
    .filter((e) => e.status !== 'Rejected' && Number.isFinite(dayStart(e.evaluationDate)))
    .sort((a, b) => dayStart(b.evaluationDate) - dayStart(a.evaluationDate));
  const latest = evals[0];

  const msgs = input.messages.filter((m) => between(m.createdAt, todayT - 89 * DAY, after));
  const answered = msgs.filter((m) => m.respondedAt);
  const hours = answered.map(
    (m) => (new Date(m.respondedAt!).getTime() - new Date(m.createdAt!).getTime()) / 3_600_000,
  );

  const kpis = {
    ordersThisWeek: count(weekStart, after),
    ordersLastWeek: count(weekStart - 7 * DAY, weekStart),
    ordersThisMonth: count(monthStart, after),
    ordersLastMonth: count(lastMonthStart, monthStart),
    revenueYtd: spend(yearStart, after),
    revenuePriorYtd: spend(lastYearStart, lastYearSameDay),
    revenueGrowth: pctChange(spend(yearStart, after), spend(lastYearStart, lastYearSameDay)),
    onTimeRate: recent.onTimeRate,
    onTimeChange:
      recent.onTimeRate !== null && prior.onTimeRate !== null
        ? r1(recent.onTimeRate - prior.onTimeRate)
        : null,
    timedReceipts: recent.timed,
    acceptanceRate: recent.acceptanceRate,
    evaluationScore: latest ? num(latest.overallScore) : null,
    qualityScore: latest ? num(latest.qualityScore) : null,
    evaluatedAt: latest ? iso(latest.evaluationDate) : null,
    messages: msgs.length,
    responseRate: msgs.length ? r1((answered.length / msgs.length) * 100) : null,
    avgResponseHours: hours.length ? r1(hours.reduce((s, h) => s + h, 0) / hours.length) : null,
  };

  const monthly = Array.from({ length: 6 }, (_, i) => {
    const from = new Date(today.getFullYear(), today.getMonth() - (5 - i), 1).getTime();
    const to = new Date(today.getFullYear(), today.getMonth() - (4 - i), 1).getTime();
    const s = receiptStats(
      receipts.filter((r) => between(r.grnDate, from, to)),
      poById,
    );
    return {
      month: input.monthLabels[new Date(from).getMonth()],
      receipts: s.receipts,
      onTimeRate: s.onTimeRate,
      acceptanceRate: s.acceptanceRate,
    };
  });

  type Activity = {
    kind: 'receipt' | 'invoice' | 'quote' | 'evaluation' | 'message';
    date: string;
    text: string;
  };
  const activity: Activity[] = [];
  for (const r of receipts) {
    const po = r.purchaseOrderId ? poById.get(r.purchaseOrderId) : undefined;
    const due = po ? dayStart(po.deliveryDate) : NaN;
    const late = Number.isFinite(due) ? Math.round((dayStart(r.grnDate) - due) / DAY) : null;
    const when = late === null ? '' : late <= 0 ? ' on time' : ` ${late} day(s) late`;
    activity.push({
      kind: 'receipt',
      date: iso(r.grnDate) ?? '',
      text: `${r.grnNumber ?? 'Receipt'} received for ${r.purchaseOrderNumber ?? po?.poNumber ?? 'PO'}${when}`,
    });
  }
  for (const i of input.invoices) {
    const no = i.vendorInvoiceNumber || i.internalInvoiceNumber || 'Invoice';
    activity.push({
      kind: 'invoice',
      date: iso(i.status === 'Paid' ? i.updatedAt : i.invoiceDate) ?? '',
      text: `${no} ${String(i.status ?? '').toLowerCase()}`,
    });
  }
  for (const q of input.quotes)
    activity.push({
      kind: 'quote',
      date: iso(q.createdAt) ?? '',
      text: `Quote ${q.reference ? `${q.reference} ` : ''}for ${q.itemName ?? 'item'} (${q.status ?? 'submitted'})`,
    });
  for (const e of evals)
    activity.push({
      kind: 'evaluation',
      date: iso(e.evaluationDate) ?? '',
      text: `Evaluation scored ${num(e.overallScore)}`,
    });
  for (const m of input.messages)
    if (m.respondedAt)
      activity.push({
        kind: 'message',
        date: iso(m.respondedAt) ?? '',
        text: `Message answered: ${m.subject ?? ''}`,
      });
  activity.sort((a, b) => b.date.localeCompare(a.date));

  const overdue = input.orders.filter(
    (o) => !DONE_PO.has(String(o.status)) && dayStart(o.deliveryDate) < todayT,
  );
  const expiring = input.documents.filter(
    (d) => Number.isFinite(dayStart(d.expiryDate)) && dayStart(d.expiryDate) < todayT + 30 * DAY,
  );
  const openInvoices = input.invoices.filter(
    (i) => !SETTLED_INVOICE.has(String(i.status)) && i.status !== 'Draft',
  );
  const pastDue = openInvoices.filter((i) => dayStart(i.dueDate) < todayT);
  const unanswered = input.messages.filter(
    (m) => !m.respondedAt && String(m.status ?? '').toLowerCase() !== 'closed',
  );

  type Step = {
    kind: 'overdue-po' | 'document' | 'invoice' | 'message';
    text: string;
    tab: 'orders' | 'profile' | 'invoices' | 'support';
  };
  const nextSteps: Step[] = [];
  if (overdue.length)
    nextSteps.push({
      kind: 'overdue-po',
      tab: 'orders',
      text: `${overdue.length} purchase order(s) past their delivery date: ${overdue
        .slice(0, 3)
        .map((o) => o.poNumber ?? o.id)
        .join(', ')}`,
    });
  for (const d of expiring.slice(0, 3)) {
    const expired = dayStart(d.expiryDate) < todayT;
    nextSteps.push({
      kind: 'document',
      tab: 'profile',
      text: `${d.documentType ?? d.fileName ?? 'Document'} ${expired ? 'expired' : 'expires'} ${iso(d.expiryDate)}`,
    });
  }
  if (pastDue.length)
    nextSteps.push({
      kind: 'invoice',
      tab: 'invoices',
      text: `${pastDue.length} invoice(s) past their due date and not paid`,
    });
  if (unanswered.length)
    nextSteps.push({
      kind: 'message',
      tab: 'support',
      text: `${unanswered.length} message(s) waiting for a response`,
    });

  return {
    kpis,
    monthly,
    activity: activity.filter((a) => a.date).slice(0, 8),
    nextSteps,
    openInvoices: openInvoices.length,
  };
}

export type SupplierPortalPerformance = ReturnType<typeof supplierPortalPerformance>;
