/**
 * After-sales service billing over /after-sales/billing: invoices drafted from
 * completed field visits, contract instalments or by hand, then posted to
 * Finance as draft sales invoices. Payment status is read back from Finance.
 */
import { apiClient, call } from './crm-api';
import type { TimelineEvent } from './warranty.service';

export type ServiceInvoiceStatus = 'draft' | 'posted' | 'partially_paid' | 'paid' | 'cancelled';
export type LineKind = 'labor' | 'parts' | 'travel' | 'contract' | 'other';

export const INVOICE_STATUS_LABEL: Record<ServiceInvoiceStatus, string> = {
  draft: 'Draft',
  posted: 'In Finance',
  partially_paid: 'Part paid',
  paid: 'Paid',
  cancelled: 'Cancelled',
};
export const INVOICE_STATUS_TONE: Record<ServiceInvoiceStatus, string> = {
  draft: 'bg-gray-100 text-gray-700',
  posted: 'bg-blue-100 text-blue-700',
  partially_paid: 'bg-amber-100 text-amber-700',
  paid: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};
export const LINE_KINDS: LineKind[] = ['labor', 'parts', 'travel', 'other'];

export interface InvoiceLine {
  description: string;
  kind: LineKind;
  partNumber?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface ServiceInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string | null;
  invoiceType: string;
  customerId: string | null;
  customerName: string;
  customerGst: string | null;
  billingAddress: string | null;
  serviceRequestId: string | null;
  fieldJobId: string | null;
  contractId: string | null;
  items: InvoiceLine[];
  laborCharges: string | null;
  partsCharges: string | null;
  travelCharges: string | null;
  otherCharges: string | null;
  subtotal: string;
  discountPercent: string | null;
  discountAmount: string | null;
  taxableAmount: string;
  taxRate: string;
  cgst: string | null;
  sgst: string | null;
  igst: string | null;
  totalTax: string | null;
  totalAmount: string;
  roundOff: string | null;
  grandTotal: string;
  amountPaid: string | null;
  balanceDue: string | null;
  paymentStatus: string;
  paymentTerms: string | null;
  status: ServiceInvoiceStatus;
  financeInvoiceId: string | null;
  financeInvoiceNumber: string | null;
  financeStatus: string | null;
  sentAt: string | null;
  paidAt: string | null;
  cancellationReason: string | null;
  remarks: string | null;
  isOverdue: boolean;
  timeline: TimelineEvent[];
  createdBy: string | null;
  createdAt: string;
}

export interface Pricing {
  taxRate?: number;
  supply?: 'intra' | 'inter';
  discountPercent?: number;
  dueDate?: string;
  paymentTerms?: string;
  remarks?: string;
}

export interface LineInput {
  description: string;
  kind: LineKind;
  partNumber?: string;
  quantity: number;
  unitPrice: number;
}

export interface PendingBilling {
  fieldJobs: Array<{ id: string; jobNumber: string; customerId: string | null; customerName: string; completedAt: string | null; technicianName: string | null; workPerformed: string | null; totalCost: number }>;
  contracts: Array<{ id: string; contractNumber: string; customerId: string | null; customerName: string; billingFrequency: string | null; totalAmount: number; amountBilled: number; unbilled: number; nextInstalment: number }>;
  totals: { jobs: number; jobValue: string; contracts: number; contractValue: string };
}

export interface BillingStats {
  total: number;
  drafts: number;
  posted: number;
  paid: number;
  billed: string;
  collected: string;
  outstanding: string;
  overdue: number;
  byType: Record<string, string>;
}

const base = '/after-sales/billing';

export const serviceBilling = {
  list(params: { status?: string; invoiceType?: string; customerId?: string; search?: string } = {}) {
    return call<ServiceInvoice[]>(() => apiClient.get(`${base}/invoices`, { params }), 'Failed to load invoices');
  },
  get(id: string) {
    return call<ServiceInvoice>(() => apiClient.get(`${base}/invoices/${id}`), 'Invoice not found');
  },
  create(body: Pricing & { customerId?: string; customerName?: string; customerGst?: string; billingAddress?: string; invoiceType?: string; items: LineInput[] }) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices`, body), 'Failed to create the invoice');
  },
  fromFieldJob(jobId: string, body: Pricing = {}) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices/from-field-job/${jobId}`, body), 'Failed to bill the visit');
  },
  fromContract(contractId: string, body: Pricing & { amount?: number } = {}) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices/from-contract/${contractId}`, body), 'Failed to bill the contract');
  },
  update(id: string, body: Pricing & { items?: LineInput[]; customerGst?: string; billingAddress?: string }) {
    return call<ServiceInvoice>(() => apiClient.patch(`${base}/invoices/${id}`, body), 'Failed to save the invoice');
  },
  post(id: string) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices/${id}/post`), 'Failed to post to Finance');
  },
  /** A payment on an invoice sent before Finance existed (no Finance invoice behind it). */
  legacyPayment(id: string, body: { amount: number; reference?: string }) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices/${id}/legacy-payment`, body), 'Failed to record the payment');
  },
  sync(id: string) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices/${id}/sync`), 'Failed to refresh from Finance');
  },
  syncAll() {
    return call<{ updated: number }>(() => apiClient.post(`${base}/invoices/sync`), 'Failed to refresh from Finance');
  },
  cancel(id: string, reason: string) {
    return call<ServiceInvoice>(() => apiClient.post(`${base}/invoices/${id}/cancel`, { reason }), 'Failed to cancel');
  },
  pending() {
    return call<PendingBilling>(() => apiClient.get(`${base}/pending`), 'Failed to load work to bill');
  },
  statistics() {
    return call<BillingStats>(() => apiClient.get(`${base}/statistics`), 'Failed to load statistics');
  },
};
