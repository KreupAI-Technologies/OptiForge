import { InvoiceStatus, type Invoice as FinanceInvoice, type PartyStatement } from '@/services/invoice.service';

/** An invoice as the portal preview lists it. */
export interface PortalInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  amount: number;
  /** Still owed. */
  amountDue: number;
  status: 'paid' | 'pending' | 'overdue';
}

export interface PortalReceipt {
  id: string;
  receiptNumber: string;
  invoiceNumber: string;
  date: string;
  amount: number;
  paymentMethod: string;
  transactionId: string;
}

export interface PortalStatementLine {
  id: string;
  date: string;
  type: 'invoice' | 'payment' | 'credit' | 'debit';
  reference: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

const day = (d: unknown) => {
  if (!d) return '';
  const x = d instanceof Date ? d : new Date(String(d));
  return Number.isFinite(x.getTime()) ? x.toISOString().slice(0, 10) : '';
};
const num = (v: unknown) => Number(v ?? 0) || 0;

/** Invoices a customer sees: issued ones only (no drafts, nothing cancelled or voided). */
const HIDDEN = new Set<InvoiceStatus>([
  InvoiceStatus.DRAFT,
  InvoiceStatus.PENDING_APPROVAL,
  InvoiceStatus.CANCELLED,
  InvoiceStatus.VOID,
]);

export function toPortalInvoices(invoices: FinanceInvoice[], today: string = day(new Date())): PortalInvoice[] {
  return invoices
    .filter((i) => !HIDDEN.has(i.status))
    .map((i) => {
      const dueDate = day(i.dueDate);
      const amountDue = num(i.amountDue);
      const status: PortalInvoice['status'] =
        i.status === InvoiceStatus.PAID || amountDue <= 0
          ? 'paid'
          : i.status === InvoiceStatus.OVERDUE || (dueDate && dueDate < today)
            ? 'overdue'
            : 'pending';
      return {
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        date: day(i.invoiceDate),
        dueDate,
        amount: num(i.totalAmount),
        amountDue,
        status, currency: i.currency,
      };
    })
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

/**
 * Receipts the customer has actually paid: posted to the ledger (Processed or
 * Reconciled; a Submitted or Approved receipt has not settled anything yet),
 * net of any refund. Fully refunded, bounced, cancelled or failed ones drop out.
 */
const SETTLED_RECEIPT = new Set(['Processed', 'Reconciled', 'Refunded']);

export function toPortalReceipts(payments: any[]): PortalReceipt[] {
  return (payments ?? [])
    .filter((p) => p && (p.paymentType ?? 'Receipt') === 'Receipt' && p.isPosted !== false && SETTLED_RECEIPT.has(String(p.status)))
    .map((p) => ({ p, amount: Math.round((num(p.amount) - num(p.refundAmount)) * 100) / 100 }))
    .filter(({ amount }) => amount > 0)
    .map(({ p, amount }) => ({
      id: String(p.id),
      receiptNumber: p.paymentNumber ?? '',
      invoiceNumber: Array.isArray(p.invoiceAllocations)
        ? p.invoiceAllocations.map((a: any) => a?.invoiceNumber).filter(Boolean).join(', ')
        : '',
      date: day(p.paymentDate),
      amount,
      paymentMethod: p.paymentMethod ?? '',
      transactionId: p.transactionReference ?? p.chequeNumber ?? p.referenceNumber ?? '',
    }))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
}

/** Ledger lines of the statement of account, typed for the portal's badges. */
export function toPortalStatement(st: PartyStatement): PortalStatementLine[] {
  return st.lines.map((l, i) => {
    const t = String(l.type ?? '').toLowerCase();
    const type: PortalStatementLine['type'] =
      t.includes('credit note') ? 'credit'
        : t.includes('debit note') ? 'debit'
          : t.includes('invoice') ? 'invoice'
            : t.includes('payment') || t.includes('receipt') ? 'payment'
              : l.credit > 0 ? 'credit' : 'debit';
    return {
      id: `${l.reference}-${i}`,
      date: l.date,
      type,
      reference: l.reference ?? '',
      description: l.description ?? '',
      debit: num(l.debit),
      credit: num(l.credit),
      balance: num(l.balance),
    };
  });
}
