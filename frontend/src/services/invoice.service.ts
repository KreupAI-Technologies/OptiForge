/**
 * Invoice Service: sales and purchase invoices, credit and debit notes.
 *
 * One invoice store: the finance invoices (`/finance/invoices`), which post to
 * the general ledger and are settled by posted receipts and payments. Screens
 * in Finance and Sales both use this client.
 */
import apiClient from '@/lib/api-client';
import { companyCurrency } from '@/lib/currency';

// ============================================================================
// Type Definitions
// ============================================================================

export enum InvoiceType {
  SALES = 'SALES',
  PURCHASE = 'PURCHASE',
  CREDIT_NOTE = 'CREDIT_NOTE',
  DEBIT_NOTE = 'DEBIT_NOTE',
}

export enum InvoiceStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  POSTED = 'POSTED',
  SENT = 'SENT',
  PARTIALLY_PAID = 'PARTIALLY_PAID',
  PAID = 'PAID',
  OVERDUE = 'OVERDUE',
  CANCELLED = 'CANCELLED',
  VOID = 'VOID',
}

export enum PaymentTerms {
  NET_15 = 'NET_15',
  NET_30 = 'NET_30',
  NET_45 = 'NET_45',
  NET_60 = 'NET_60',
  NET_90 = 'NET_90',
  DUE_ON_RECEIPT = 'DUE_ON_RECEIPT',
  CUSTOM = 'CUSTOM',
}

export interface InvoiceLineItem {
  id: string;
  productId?: string;
  productName: string;
  description?: string;
  hsnCode?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  /** Discount percent on the line. */
  discount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  accountId?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  /** The supplier's own bill number (purchase side). */
  partyInvoiceNumber?: string;
  type: InvoiceType;
  status: InvoiceStatus;
  /** Backend status text, e.g. "Partially Paid". */
  statusLabel: string;
  isPosted: boolean;
  partyId: string;
  partyName: string;
  partyType: string;
  customerId?: string;
  customerName: string;
  customerEmail?: string;
  customerAddress?: string;
  vendorId?: string;
  vendorName?: string;
  billingAddress?: string;
  shippingAddress?: string;
  invoiceDate: Date;
  dueDate: Date;
  paymentTerms: PaymentTerms | string;
  currency: string;
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  totalAmount: number;
  amountPaid: number;
  amountDue: number;
  lineItems: InvoiceLineItem[];
  taxBreakup?: Array<{ taxName: string; taxRate: number; taxableAmount: number; taxAmount: number }>;
  notes?: string;
  terms?: string;
  reference?: string;
  poNumber?: string;
  referenceId?: string;
  journalEntryId?: string;
  submittedAt?: Date;
  submittedBy?: string;
  approvedAt?: Date;
  approvedBy?: string;
  postedAt?: Date;
  postedBy?: string;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface InvoiceFilters {
  type?: InvoiceType;
  status?: InvoiceStatus;
  customerId?: string;
  vendorId?: string;
  fromDate?: Date;
  toDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
}

export interface AgingBucket {
  key: string;
  label: string;
  count: number;
  totalAmount: number;
}

export interface CustomerAgingSummary {
  customerId: string;
  customerName: string;
  current: number;
  days1to30: number;
  days31to60: number;
  days61to90: number;
  over90: number;
  total: number;
  invoices: number;
}

export interface AgingReport {
  asOfDate: Date;
  totalReceivables: number;
  totalOverdue: number;
  buckets: AgingBucket[];
  byCustomer: CustomerAgingSummary[];
}

export interface CreateInvoiceLine {
  productId?: string;
  productName: string;
  description?: string;
  hsnCode?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  /** Discount percent. */
  discount?: number;
  taxRate: number;
  accountId?: string;
}

export interface CreateInvoiceDto {
  /** Days of credit; worked out from the payment terms when left out. */
  creditDays?: number;
  type: InvoiceType;
  /** Customer (sales, credit note) or vendor (purchase, debit note) id. */
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerAddress?: string;
  vendorId?: string;
  vendorName?: string;
  shippingAddress?: string;
  invoiceDate: Date | string;
  dueDate?: Date | string;
  paymentTerms: PaymentTerms | string;
  currency?: string;
  /** GST split: within the state (CGST + SGST) or across states (IGST). */
  gstMode?: 'intra' | 'inter';
  lineItems: CreateInvoiceLine[];
  /** Invoice-level discount amount, after line discounts. */
  discountAmount?: number;
  shippingCharges?: number;
  notes?: string;
  terms?: string;
  reference?: string;
  poNumber?: string;
  /** The supplier's own bill number (purchase invoices, debit notes). */
  partyInvoiceNumber?: string;
}

export type UpdateInvoiceDto = Partial<Omit<CreateInvoiceDto, 'type'>>;

export interface InvoiceParty {
  id: string;
  code?: string;
  name: string;
  email?: string;
  phone?: string;
  gstNumber?: string;
  billingAddress?: string;
  billingState?: string;
  shippingAddress?: string;
  paymentTerms?: string;
  creditDays?: number;
  currency?: string;
}

export interface InvoicePayment {
  id: string;
  paymentNumber: string;
  paymentDate: string;
  paymentMethod: string;
  reference: string | null;
  allocatedAmount: number;
  status: string;
  isPosted: boolean;
  notes: string | null;
  createdBy: string | null;
}

/** Payment methods the finance payments API accepts. */
export const PAYMENT_METHODS = [
  'Bank Transfer',
  'NEFT',
  'RTGS',
  'IMPS',
  'UPI',
  'Cheque',
  'Demand Draft',
  'Cash',
  'Credit Card',
  'Debit Card',
  'Other',
] as const;

export interface RecordPaymentInput {
  paymentDate: string;
  paymentMethod: (typeof PAYMENT_METHODS)[number];
  amount: number;
  reference?: string;
  chequeNumber?: string;
  chequeDate?: string;
  /** Tax deducted at source by the customer, settling the invoice with the cash. */
  tdsAmount?: number;
  notes?: string;
}

export interface PartyStatement {
  partyId: string;
  partyName: string;
  side: 'Customer' | 'Vendor';
  from: string;
  to: string;
  openingBalance: number;
  lines: Array<{ date: string; reference: string; type: string; description: string; debit: number; credit: number; balance: number }>;
  closingBalance: number;
}

// ============================================================================
// Mapping between this client and /finance/invoices
// ============================================================================

const TYPE_TO_API: Record<InvoiceType, string> = {
  [InvoiceType.SALES]: 'Sales Invoice',
  [InvoiceType.PURCHASE]: 'Purchase Invoice',
  [InvoiceType.CREDIT_NOTE]: 'Credit Note',
  [InvoiceType.DEBIT_NOTE]: 'Debit Note',
};
const TYPE_FROM_API: Record<string, InvoiceType> = Object.fromEntries(
  Object.entries(TYPE_TO_API).map(([k, v]) => [v, k as InvoiceType]),
);

const STATUS_FROM_API: Record<string, InvoiceStatus> = {
  Draft: InvoiceStatus.DRAFT,
  Submitted: InvoiceStatus.PENDING_APPROVAL,
  Approved: InvoiceStatus.APPROVED,
  Sent: InvoiceStatus.SENT,
  'Partially Paid': InvoiceStatus.PARTIALLY_PAID,
  Paid: InvoiceStatus.PAID,
  Overdue: InvoiceStatus.OVERDUE,
  Cancelled: InvoiceStatus.CANCELLED,
  Void: InvoiceStatus.VOID,
};
const STATUS_TO_API: Partial<Record<InvoiceStatus, string>> = {
  [InvoiceStatus.DRAFT]: 'Draft',
  [InvoiceStatus.PENDING_APPROVAL]: 'Submitted',
  [InvoiceStatus.APPROVED]: 'Approved',
  [InvoiceStatus.POSTED]: 'Approved',
  [InvoiceStatus.SENT]: 'Sent',
  [InvoiceStatus.PARTIALLY_PAID]: 'Partially Paid',
  [InvoiceStatus.PAID]: 'Paid',
  [InvoiceStatus.OVERDUE]: 'Overdue',
  [InvoiceStatus.CANCELLED]: 'Cancelled',
  [InvoiceStatus.VOID]: 'Void',
};

const TERM_DAYS: Record<string, number> = {
  [PaymentTerms.DUE_ON_RECEIPT]: 0,
  [PaymentTerms.NET_15]: 15,
  [PaymentTerms.NET_30]: 30,
  [PaymentTerms.NET_45]: 45,
  [PaymentTerms.NET_60]: 60,
  [PaymentTerms.NET_90]: 90,
};

const num = (v: unknown) => Number(v ?? 0) || 0;
const round2 = (n: number) => Math.round(n * 100) / 100;
const day = (d: Date | string) => (typeof d === 'string' ? d.slice(0, 10) : d.toISOString().slice(0, 10));
const isVendorSide = (t: InvoiceType) => t === InvoiceType.PURCHASE || t === InvoiceType.DEBIT_NOTE;

/** Days of credit for a payment-terms value such as NET_30, "net30" or "Net 30". */
export function termDays(terms?: string): number | undefined {
  if (!terms) return undefined;
  if (terms in TERM_DAYS) return TERM_DAYS[terms];
  if (/immediate|receipt|advance|delivery|cod/i.test(terms)) return 0;
  const m = /(\d+)(?!\d|%)/.exec(terms);
  return m ? Number(m[1]) : undefined;
}

export function fromApi(r: any): Invoice {
  const type = TYPE_FROM_API[r.invoiceType] ?? InvoiceType.SALES;
  const statusLabel = String(r.status ?? 'Draft');
  let status = STATUS_FROM_API[statusLabel] ?? InvoiceStatus.DRAFT;
  if (status === InvoiceStatus.APPROVED && r.isPosted) status = InvoiceStatus.POSTED;
  const vendor = isVendorSide(type);
  const lines: any[] = Array.isArray(r.lines) ? r.lines : [];
  return {
    id: r.id,
    invoiceNumber: r.invoiceNumber ?? '',
    type,
    status,
    statusLabel,
    isPosted: !!r.isPosted,
    partyId: r.partyId ?? '',
    partyName: r.partyName ?? '',
    partyType: r.partyType ?? (vendor ? 'Vendor' : 'Customer'),
    customerId: vendor ? undefined : r.partyId,
    customerName: r.partyName ?? '',
    customerAddress: r.billingAddress ?? undefined,
    vendorId: vendor ? r.partyId : undefined,
    vendorName: vendor ? r.partyName : undefined,
    billingAddress: r.billingAddress ?? undefined,
    shippingAddress: r.shippingAddress ?? undefined,
    invoiceDate: new Date(r.invoiceDate),
    dueDate: new Date(r.dueDate ?? r.invoiceDate),
    paymentTerms: r.paymentTerms ?? '',
    currency: r.currency || companyCurrency(),
    subtotal: num(r.subtotal),
    totalDiscount: round2(num(r.discountAmount) + lines.reduce((s, l) => s + num(l.discountAmount), 0)),
    totalTax: num(r.taxAmount),
    totalAmount: num(r.totalAmount),
    amountPaid: num(r.paidAmount),
    amountDue: num(r.balanceAmount),
    lineItems: lines.map((l) => ({
      id: l.id,
      productId: l.productId ?? undefined,
      productName: l.productName ?? '',
      description: l.description ?? undefined,
      hsnCode: l.productCode ?? undefined,
      unit: l.unit ?? undefined,
      quantity: num(l.quantity),
      unitPrice: num(l.unitPrice),
      discount: num(l.discountPercentage),
      taxRate: num(l.taxRate),
      taxAmount: num(l.taxAmount),
      lineTotal: num(l.totalAmount),
      accountId: l.glAccountId ?? undefined,
    })),
    taxBreakup: r.taxBreakup ?? undefined,
    notes: r.notes ?? undefined,
    terms: r.terms ?? undefined,
    reference: r.referenceNumber ?? undefined,
    partyInvoiceNumber: r.partyInvoiceNumber ?? undefined,
    poNumber: r.referenceNumber ?? undefined,
    referenceId: r.referenceId ?? undefined,
    journalEntryId: r.journalEntryId ?? undefined,
    postedAt: r.postedAt ? new Date(r.postedAt) : undefined,
    postedBy: r.postedBy ?? undefined,
    createdBy: r.createdBy ?? undefined,
    createdAt: new Date(r.createdAt ?? Date.now()),
    updatedAt: new Date(r.updatedAt ?? Date.now()),
  };
}

/** Lines, totals and GST breakup in the shape /finance/invoices accepts. */
export function toApiLines(items: CreateInvoiceLine[], gstMode: 'intra' | 'inter' = 'intra') {
  const lines = items.map((li, i) => {
    const gross = num(li.quantity) * num(li.unitPrice);
    const discountAmount = round2((gross * num(li.discount)) / 100);
    const taxableAmount = round2(gross - discountAmount);
    return {
      lineNumber: i + 1,
      productId: li.productId || undefined,
      productName: li.productName,
      productCode: li.hsnCode || undefined,
      description: li.description || undefined,
      quantity: num(li.quantity),
      unit: li.unit || 'Nos',
      unitPrice: num(li.unitPrice),
      discountPercentage: num(li.discount),
      discountAmount,
      taxRate: num(li.taxRate),
      taxAmount: round2((taxableAmount * num(li.taxRate)) / 100),
      glAccountId: li.accountId || undefined,
      taxableAmount,
    };
  });
  const byRate = new Map<number, { taxable: number; tax: number }>();
  for (const l of lines) {
    if (!l.taxRate) continue;
    const g = byRate.get(l.taxRate) ?? { taxable: 0, tax: 0 };
    g.taxable = round2(g.taxable + l.taxableAmount);
    g.tax = round2(g.tax + l.taxAmount);
    byRate.set(l.taxRate, g);
  }
  const taxBreakup = [...byRate.entries()].flatMap(([rate, g]) => {
    if (gstMode === 'inter') {
      return [{ taxName: `IGST ${rate}%`, taxRate: rate, taxableAmount: g.taxable, taxAmount: g.tax }];
    }
    const cgst = round2(g.tax / 2);
    return [
      { taxName: `CGST ${rate / 2}%`, taxRate: rate / 2, taxableAmount: g.taxable, taxAmount: cgst },
      { taxName: `SGST ${rate / 2}%`, taxRate: rate / 2, taxableAmount: g.taxable, taxAmount: round2(g.tax - cgst) },
    ];
  });
  return {
    lines: lines.map(({ taxableAmount: _t, ...l }) => l),
    taxBreakup,
  };
}

function toApi(data: Partial<CreateInvoiceDto>, type?: InvoiceType) {
  const vendor = type ? isVendorSide(type) : !!data.vendorId;
  const partyId = vendor ? data.vendorId : data.customerId;
  const partyName = vendor ? data.vendorName : data.customerName;
  const body: Record<string, unknown> = {};
  if (type) body.invoiceType = TYPE_TO_API[type];
  if (partyId !== undefined) body.partyId = partyId;
  if (partyName !== undefined) body.partyName = partyName;
  if (partyId !== undefined || type) body.partyType = vendor ? 'Vendor' : 'Customer';
  if (data.customerAddress !== undefined) body.billingAddress = data.customerAddress;
  if (data.shippingAddress !== undefined) body.shippingAddress = data.shippingAddress;
  if (data.invoiceDate) body.invoiceDate = day(data.invoiceDate);
  if (data.paymentTerms !== undefined) {
    body.paymentTerms = String(data.paymentTerms);
    const days = termDays(String(data.paymentTerms));
    if (days !== undefined) body.creditDays = days;
  }
  if (data.creditDays !== undefined) body.creditDays = data.creditDays;
  if (data.dueDate) {
    body.dueDate = day(data.dueDate);
  } else if (data.invoiceDate) {
    const due = new Date(day(data.invoiceDate));
    due.setDate(due.getDate() + (termDays(String(data.paymentTerms ?? '')) ?? 0));
    body.dueDate = day(due);
  }
  if (data.currency) body.currency = data.currency;
  if (data.discountAmount !== undefined) body.discountAmount = num(data.discountAmount);
  if (data.shippingCharges !== undefined) body.shippingCharges = num(data.shippingCharges);
  if (data.notes !== undefined) body.notes = data.notes;
  if (data.terms !== undefined) body.terms = data.terms;
  const ref = data.poNumber ?? data.reference;
  if (ref !== undefined) body.referenceNumber = ref;
  if (data.partyInvoiceNumber !== undefined) body.partyInvoiceNumber = data.partyInvoiceNumber;
  if (data.lineItems) Object.assign(body, toApiLines(data.lineItems, data.gstMode));
  return body;
}

/** The backend's own message ("Allocation exceeds…"), not just the HTTP status. */
function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

// ============================================================================
// Invoice Service
// ============================================================================

export class InvoiceService {
  /** Invoices, newest first, filtered on the server where it can and here for the rest. */
  static async getAllInvoices(filters?: InvoiceFilters): Promise<{
    data: Invoice[];
    total: number;
    page: number;
    limit: number;
  }> {
    const params: Record<string, string> = {};
    if (filters?.type) params.invoiceType = TYPE_TO_API[filters.type];
    if (filters?.status && STATUS_TO_API[filters.status]) params.status = STATUS_TO_API[filters.status]!;
    const party = filters?.customerId ?? filters?.vendorId;
    if (party) params.partyId = party;
    if (filters?.fromDate) params.startDate = day(filters.fromDate);
    if (filters?.toDate) params.endDate = day(filters.toDate);
    const rows = await call(() => apiClient.get<any[]>('/finance/invoices', { params }), 'Failed to load invoices');
    let data = (Array.isArray(rows) ? rows : []).map(fromApi);
    if (filters?.status === InvoiceStatus.POSTED) data = data.filter((i) => i.status === InvoiceStatus.POSTED);
    if (filters?.status === InvoiceStatus.APPROVED) data = data.filter((i) => i.status === InvoiceStatus.APPROVED);
    if (filters?.search) {
      const q = (filters.search ?? '').toLowerCase();
      data = data.filter(
        (i) => (i.invoiceNumber ?? '').toLowerCase().includes(q) || (i.partyName ?? '').toLowerCase().includes(q),
      );
    }
    const total = data.length;
    const limit = filters?.limit ?? (total || 1);
    const page = filters?.page ?? 1;
    return { data: data.slice((page - 1) * limit, page * limit), total, page, limit };
  }

  static async getInvoiceById(id: string): Promise<Invoice> {
    return fromApi(await call(() => apiClient.get(`/finance/invoices/${id}`), 'Invoice not found'));
  }

  static async getOverdueInvoices(type: InvoiceType = InvoiceType.SALES): Promise<Invoice[]> {
    const rows = await call(
      () => apiClient.get<any[]>('/finance/invoices/overdue', { params: { invoiceType: TYPE_TO_API[type] } }),
      'Failed to load overdue invoices',
    );
    return (rows ?? []).map(fromApi);
  }

  static async getAgingReport(asOfDate?: Date, type: InvoiceType = InvoiceType.SALES): Promise<AgingReport> {
    const r = await call(
      () =>
        apiClient.get<any>('/finance/invoices/aging-report', {
          params: { invoiceType: TYPE_TO_API[type], ...(asOfDate ? { asOfDate: day(asOfDate) } : {}) },
        }),
      'Failed to load the ageing report',
    );
    return {
      asOfDate: new Date(r.asOfDate),
      totalReceivables: num(r.totalOutstanding),
      totalOverdue: num(r.totalOverdue),
      buckets: (r.buckets ?? []).map((b: any) => ({ key: b.key, label: b.label, count: b.count, totalAmount: num(b.amount) })),
      byCustomer: (r.byParty ?? []).map((p: any) => ({
        customerId: p.partyId,
        customerName: p.partyName,
        current: num(p.current),
        days1to30: num(p.days1to30),
        days31to60: num(p.days31to60),
        days61to90: num(p.days61to90),
        over90: num(p.over90),
        total: num(p.total),
        invoices: p.invoices,
      })),
    };
  }

  /** Creates a draft. Party, lines and dates are required by the backend. */
  static async createInvoice(data: CreateInvoiceDto): Promise<Invoice> {
    const partyId = isVendorSide(data.type) ? data.vendorId : data.customerId;
    if (!partyId) throw new Error(isVendorSide(data.type) ? 'Choose a vendor' : 'Choose a customer');
    if (!data.lineItems?.length) throw new Error('Add at least one line');
    return fromApi(
      await call(() => apiClient.post('/finance/invoices', toApi(data, data.type)), 'Failed to create invoice'),
    );
  }

  /** Sales invoice from the Sales screens; same store as every other invoice. */
  static async createSalesInvoice(payload: {
    customerId: string;
    customerName: string;
    customerEmail?: string;
    customerAddress?: string;
    invoiceDate: string;
    dueDate: string;
    paymentTerms: string;
    notes?: string;
    gstMode?: 'intra' | 'inter';
    items: {
      productId?: string;
      productName: string;
      quantity: number;
      unitPrice: number;
      discountPercent?: number;
      taxRate?: number;
    }[];
  }): Promise<Invoice> {
    return this.createInvoice({
      type: InvoiceType.SALES,
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerAddress: payload.customerAddress,
      invoiceDate: payload.invoiceDate,
      dueDate: payload.dueDate,
      paymentTerms: payload.paymentTerms,
      notes: payload.notes,
      gstMode: payload.gstMode,
      lineItems: payload.items.map((i) => ({
        productId: i.productId,
        productName: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: i.discountPercent ?? 0,
        taxRate: i.taxRate ?? 0,
      })),
    });
  }

  /** Edits a draft (lines replaced, totals recomputed by the backend). */
  static async updateInvoice(id: string, data: UpdateInvoiceDto): Promise<Invoice> {
    return fromApi(await call(() => apiClient.put(`/finance/invoices/${id}`, toApi(data)), 'Failed to update invoice'));
  }

  static async submitInvoice(id: string): Promise<Invoice> {
    return fromApi(await call(() => apiClient.post(`/finance/invoices/${id}/submit`), 'Failed to submit invoice'));
  }

  static async approveInvoice(id: string): Promise<Invoice> {
    return fromApi(await call(() => apiClient.post(`/finance/invoices/${id}/approve`), 'Failed to approve invoice'));
  }

  static async postInvoice(id: string): Promise<Invoice> {
    return fromApi(await call(() => apiClient.post(`/finance/invoices/${id}/post`), 'Failed to post invoice'));
  }

  /** Cancels an unposted, unpaid invoice. */
  static async cancelInvoice(id: string): Promise<Invoice> {
    return fromApi(await call(() => apiClient.post(`/finance/invoices/${id}/cancel`), 'Failed to cancel invoice'));
  }

  /** Voids: unposted ones are cancelled; posted ones get a full credit/debit note. */
  static async voidInvoice(id: string, reason: string): Promise<Invoice> {
    return fromApi(
      await call(() => apiClient.post(`/finance/invoices/${id}/void`, { reason }), 'Failed to void invoice'),
    );
  }

  /** Emails a posted invoice; returns how many messages were queued. */
  static async sendInvoice(
    id: string,
    body: { to: string[]; subject?: string; message?: string },
  ): Promise<{ invoice: Invoice; queued: number }> {
    const r = await call<any>(() => apiClient.post(`/finance/invoices/${id}/send`, body), 'Failed to send invoice');
    return { invoice: fromApi(r), queued: r.queued ?? body.to.length };
  }

  /** A new draft with the same party and lines, dated today. */
  static async duplicateInvoice(id: string): Promise<Invoice> {
    const src = await this.getInvoiceById(id);
    const today = new Date();
    const due = new Date(today);
    const credit = Math.round((src.dueDate.getTime() - src.invoiceDate.getTime()) / 86_400_000);
    due.setDate(due.getDate() + (Number.isFinite(credit) && credit > 0 ? credit : 0));
    const vendor = isVendorSide(src.type);
    return this.createInvoice({
      type: src.type,
      customerId: vendor ? undefined : src.partyId,
      customerName: vendor ? undefined : src.partyName,
      vendorId: vendor ? src.partyId : undefined,
      vendorName: vendor ? src.partyName : undefined,
      customerAddress: src.billingAddress,
      shippingAddress: src.shippingAddress,
      invoiceDate: today,
      dueDate: due,
      paymentTerms: src.paymentTerms,
      currency: src.currency,
      gstMode: src.taxBreakup?.some((t) => /IGST/i.test(t.taxName)) ? 'inter' : 'intra',
      lineItems: src.lineItems.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        description: l.description,
        hsnCode: l.hsnCode,
        unit: l.unit,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discount: l.discount,
        taxRate: l.taxRate,
        accountId: l.accountId,
      })),
      notes: src.notes,
      terms: src.terms,
    });
  }

  /** Receipts (or payments) allocated to the invoice. */
  static async getInvoicePayments(id: string): Promise<InvoicePayment[]> {
    const rows = await call<any[]>(() => apiClient.get(`/finance/invoices/${id}/payments`), 'Failed to load payments');
    return (rows ?? []).map((r) => ({ ...r, allocatedAmount: num(r.allocatedAmount) }));
  }

  /**
   * Records a receipt (sales side) or payment (purchase side) against the
   * invoice, as a draft in Finance > Payments. It settles the invoice when it
   * is approved and posted there (by someone else where approval is separated).
   */
  static async recordPayment(invoice: Invoice, input: RecordPaymentInput): Promise<{ id: string; paymentNumber: string }> {
    const amount = round2(num(input.amount));
    const tds = round2(num(input.tdsAmount));
    if (!(amount > 0)) throw new Error('Enter the amount received');
    if (round2(amount + tds) > round2(invoice.amountDue)) {
      throw new Error(`That is more than the ${round2(invoice.amountDue)} still owed`);
    }
    const vendor = isVendorSide(invoice.type);
    const body = {
      paymentType: vendor ? 'Payment' : 'Receipt',
      paymentDate: input.paymentDate,
      partyId: invoice.partyId,
      partyName: invoice.partyName,
      partyType: invoice.partyType || (vendor ? 'Vendor' : 'Customer'),
      paymentMethod: input.paymentMethod,
      amount,
      currency: invoice.currency,
      transactionReference: input.reference || undefined,
      chequeNumber: input.chequeNumber || undefined,
      chequeDate: input.chequeDate || undefined,
      hasTDS: tds > 0,
      tdsAmount: tds,
      notes: input.notes || undefined,
      invoiceAllocations: [
        {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          invoiceAmount: invoice.totalAmount,
          allocatedAmount: round2(amount + tds),
        },
      ],
    };
    return call(() => apiClient.post('/finance/payments', body), 'Failed to record the payment');
  }

  /** Deletes a draft. */
  static async deleteInvoice(id: string): Promise<void> {
    await call(() => apiClient.delete(`/finance/invoices/${id}`), 'Failed to delete invoice');
  }

  /** Figures for the sales invoices, from the invoices themselves. */
  static async getInvoiceStatistics(): Promise<{
    totalInvoices: number;
    totalAmount: number;
    paidAmount: number;
    pendingAmount: number;
    overdueAmount: number;
    byStatus: Record<string, number>;
    byType: Record<string, number>;
  }> {
    const { data } = await this.getAllInvoices();
    const byStatus: Record<string, number> = {};
    const byType: Record<string, number> = {};
    for (const i of data) {
      byStatus[i.status] = (byStatus[i.status] || 0) + 1;
      byType[i.type] = (byType[i.type] || 0) + 1;
    }
    const sales = data.filter(
      (i) => i.type === InvoiceType.SALES && ![InvoiceStatus.CANCELLED, InvoiceStatus.VOID].includes(i.status),
    );
    const today = new Date();
    return {
      totalInvoices: sales.length,
      totalAmount: round2(sales.reduce((s, i) => s + i.totalAmount, 0)),
      paidAmount: round2(sales.reduce((s, i) => s + i.amountPaid, 0)),
      pendingAmount: round2(sales.filter((i) => i.isPosted).reduce((s, i) => s + i.amountDue, 0)),
      overdueAmount: round2(
        sales.filter((i) => i.isPosted && i.amountDue > 0 && i.dueDate < today).reduce((s, i) => s + i.amountDue, 0),
      ),
      byStatus,
      byType,
    };
  }

  /** Statement of account from the posted ledger. */
  static async getStatement(
    partyId: string,
    opts: { from?: string; to?: string; side?: 'Customer' | 'Vendor' } = {},
  ): Promise<PartyStatement> {
    return call(() => apiClient.get(`/finance/statements/${encodeURIComponent(partyId)}`, { params: opts }), 'Failed to load the statement');
  }

  static async sendStatement(
    partyId: string,
    body: { to: string[]; from?: string; toDate?: string; side?: 'Customer' | 'Vendor'; subject?: string; message?: string },
  ): Promise<{ queued: number }> {
    return call(() => apiClient.post(`/finance/statements/${encodeURIComponent(partyId)}/send`, body), 'Failed to send the statement');
  }

  /** Customers (sales side) or vendors (purchase side) to invoice, from the CRM and the core masters. */
  static async getParties(side: 'Customer' | 'Vendor' = 'Customer'): Promise<InvoiceParty[]> {
    const rowsOf = (rows: any): any[] => (Array.isArray(rows) ? rows : Array.isArray(rows?.data) ? rows.data : []);
    const core = call<any>(
      () => apiClient.get(side === 'Customer' ? '/core/customers' : '/core/vendors'),
      `Failed to load ${side === 'Customer' ? 'customers' : 'vendors'}`,
    ).then(rowsOf);
    // Sales documents and their invoices name CRM customers, so those come first.
    const crm: any[] =
      side === 'Customer' ? await apiClient.get('/crm/customers').then((r) => rowsOf(r.data)).catch(() => []) : [];
    // Two records with one name stay apart: each has its own invoices under its own id.
    const known = new Set(crm.map((c) => c.id));
    const list = [...crm, ...(await core).filter((c) => !known.has(c.id))];
    return list.map((c) => ({
      id: c.id,
      code: c.customerCode ?? c.vendorCode,
      name: c.customerName ?? c.vendorName ?? c.name ?? '',
      email: c.email ?? undefined,
      phone: c.phone ?? c.mobile ?? undefined,
      gstNumber: c.gstNumber ?? c.gstin ?? undefined,
      billingAddress: [c.billingAddress ?? c.address ?? c.location, c.billingCity ?? c.city, c.billingState ?? c.state, c.billingZipCode ?? c.zipCode]
        .filter(Boolean)
        .join(', '),
      billingState: c.billingState ?? c.state ?? undefined,
      shippingAddress: [c.shippingAddress, c.shippingCity, c.shippingState, c.shippingZipCode].filter(Boolean).join(', ') || undefined,
      paymentTerms: c.paymentTerms ?? undefined,
      creditDays: c.creditDays ?? undefined,
      currency: c.currency ?? undefined,
    }));
  }
}

// Export singleton instance
export const invoiceService = InvoiceService;
