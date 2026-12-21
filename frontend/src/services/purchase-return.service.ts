import apiClient from '@/lib/api-client';

// Purchase returns (GAP-23).
// Backend: procurement/controllers/purchase-return.controller.ts (/procurement/purchase-returns)
// and the debit note lifecycle on procurement/controllers/purchase-invoice.controller.ts.

export type PurchaseReturnStatus =
  | 'Draft'
  | 'Submitted'
  | 'Approved'
  | 'Rejected'
  | 'Dispatched'
  | 'Received by Vendor'
  | 'Credit Note Received'
  | 'Completed'
  | 'Cancelled';

export const PURCHASE_RETURN_STATUSES: PurchaseReturnStatus[] = [
  'Draft',
  'Submitted',
  'Approved',
  'Rejected',
  'Dispatched',
  'Received by Vendor',
  'Credit Note Received',
  'Completed',
  'Cancelled',
];

export type ReturnReason =
  | 'Damaged'
  | 'Defective'
  | 'Wrong Item'
  | 'Excess Quantity'
  | 'Quality Issue'
  | 'Expired'
  | 'Not as per Specification'
  | 'Other';

export const RETURN_REASONS: ReturnReason[] = [
  'Quality Issue',
  'Damaged',
  'Defective',
  'Wrong Item',
  'Excess Quantity',
  'Expired',
  'Not as per Specification',
  'Other',
];

export interface PurchaseReturnLine {
  lineNumber: number;
  grnItemId: string;
  poItemId?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  description: string;
  uom: string;
  receivedQuantity: number;
  returnQuantity: number;
  unitPrice: number;
  lineTotal: number;
  taxAmount: number;
  totalAmount: number;
  batchNumber?: string;
  serialNumber?: string;
  returnReason: string;
  remarks: string;
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  returnDate: string;
  status: PurchaseReturnStatus;
  vendorId?: string;
  vendorName: string;
  vendorCode?: string;
  returnReason: ReturnReason;
  returnReasonDescription?: string;
  goodsReceiptId?: string;
  goodsReceiptNumber?: string;
  purchaseOrderId?: string;
  purchaseOrderNumber?: string;
  currency?: string;
  subtotal?: number;
  taxAmount?: number;
  totalAmount: number;
  items?: PurchaseReturnLine[];
  notes?: string;
  isApproved: boolean;
  isCreditNoteReceived: boolean;
  isInventoryAdjusted?: boolean;
  creditNoteNumber?: string;
  creditNoteAmount?: number;
  creditNoteDate?: string | null;
  debitNoteId?: string | null;
  debitNoteNumber?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalNotes?: string | null;
  rejectedBy?: string | null;
  rejectedAt?: string | null;
  rejectionReason?: string | null;
  dispatchDate?: string | null;
  dispatchedBy?: string | null;
  vehicleNumber?: string | null;
  driverName?: string | null;
  transporterName?: string | null;
  lrNumber?: string | null;
  eWayBillNumber?: string | null;
  inventoryAdjustedAt?: string | null;
  vendorAcknowledgmentDate?: string | null;
  vendorAcknowledgmentReference?: string | null;
  vendorAcknowledgmentRemarks?: string | null;
  vendorAcknowledgedBy?: string | null;
  vendorAcknowledgedAt?: string | null;
}

export interface PurchaseReturnFilters {
  status?: PurchaseReturnStatus;
  vendorId?: string;
  goodsReceiptId?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface Paginated<T> {
  results: T[];
  pagination: { total: number | null; page: number; limit: number; next: string | null; prev: string | null };
}

export interface PurchaseReturnVendor {
  vendorId: string;
  vendorName: string;
  returns: number;
}

export interface ReturnableGoodsReceipt {
  id: string;
  grnNumber: string;
  grnDate: string;
  vendorId: string;
  vendorName: string;
  purchaseOrderNumber: string | null;
  warehouseName: string | null;
  rejectedValue: number;
  lines: Array<{
    id: string;
    itemCode: string;
    itemName: string;
    uom: string;
    receivedQuantity: number;
    rejectedQuantity: number;
    unitPrice: number;
    rejectionReason: string | null;
  }>;
}

export interface SupplierDocumentSummary {
  id: string;
  internalInvoiceNumber: string;
  vendorInvoiceNumber: string | null;
  invoiceType: string;
  invoiceDate: string;
  /** Draft | Submitted | Matched | Approved | Rejected | Posted | Paid | ... */
  status: string;
  isApproved: boolean;
  isPostedToAccounting: boolean;
  journalEntryNumber: string | null;
  currency: string;
  subtotal: number;
  totalTaxAmount: number;
  totalAmount: number;
  balanceAmount: number;
  debitNoteAmount: number;
  againstInvoiceId: string | null;
}

export interface PurchaseReturnDebitNote {
  debitNote: SupplierDocumentSummary | null;
  againstInvoice: SupplierDocumentSummary | null;
}

export interface DispatchPurchaseReturnInput {
  dispatchDate?: string;
  vehicleNumber?: string;
  driverName?: string;
  transporterName?: string;
  lrNumber?: string;
  eWayBillNumber?: string;
}

export interface VendorReceivedPurchaseReturnInput {
  receivedDate?: string;
  reference?: string;
  remarks?: string;
}

export interface CompletePurchaseReturnInput {
  creditNoteNumber: string;
  creditNoteAmount: number;
  creditNoteDate?: string;
}

async function call<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data;
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
    const msg = e.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || e.message || 'Request failed');
  }
}

const BASE = '/procurement/purchase-returns';
const id = (v: string) => encodeURIComponent(v);
/** Drops empty strings so optional validated fields are left out, not sent blank. */
const compact = <T extends object>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as Partial<T>;

export const purchaseReturnService = {
  list(filters: PurchaseReturnFilters = {}): Promise<Paginated<PurchaseReturn>> {
    return call(apiClient.get<Paginated<PurchaseReturn>>(BASE, { params: compact(filters) }));
  },

  get(returnId: string): Promise<PurchaseReturn> {
    return call(apiClient.get<PurchaseReturn>(`${BASE}/${id(returnId)}`));
  },

  vendors(): Promise<PurchaseReturnVendor[]> {
    return call(apiClient.get<PurchaseReturnVendor[]>(`${BASE}/vendors`));
  },

  returnableGoodsReceipts(): Promise<ReturnableGoodsReceipt[]> {
    return call(apiClient.get<ReturnableGoodsReceipt[]>(`${BASE}/returnable-goods-receipts`));
  },

  /** Draft return for everything inspection rejected on the receipt. */
  createFromGoodsReceipt(goodsReceiptId: string, reason: string, returnReason?: ReturnReason): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/from-goods-receipt`, compact({ goodsReceiptId, reason, returnReason })));
  },

  submit(returnId: string): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/submit`, {}));
  },

  approve(returnId: string, notes?: string): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/approve`, compact({ notes })));
  },

  reject(returnId: string, reason: string): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/reject`, { reason }));
  },

  /** Goods leave: stock moves out and a draft supplier debit note is raised. */
  dispatch(returnId: string, input: DispatchPurchaseReturnInput): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/dispatch`, compact(input)));
  },

  /** The vendor confirmed the dispatched goods arrived. */
  vendorReceived(returnId: string, input: VendorReceivedPurchaseReturnInput): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/vendor-received`, compact(input)));
  },

  /** The vendor's credit note closes the return. */
  complete(returnId: string, input: CompletePurchaseReturnInput): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/complete`, compact(input)));
  },

  cancel(returnId: string): Promise<PurchaseReturn> {
    return call(apiClient.post<PurchaseReturn>(`${BASE}/${id(returnId)}/cancel`, {}));
  },

  /** Draft returns only. */
  remove(returnId: string): Promise<void> {
    return call(apiClient.delete<void>(`${BASE}/${id(returnId)}`));
  },

  debitNote(returnId: string): Promise<PurchaseReturnDebitNote> {
    return call(apiClient.get<PurchaseReturnDebitNote>(`${BASE}/${id(returnId)}/debit-note`));
  },

  // Debit note lifecycle (a purchase invoice of type Debit Note):
  // Draft -> submit (Matched) -> approve -> post-to-accounting (ledger; applied to the invoice).
  submitDebitNote(noteId: string): Promise<unknown> {
    return call(apiClient.post(`/procurement/purchase-invoices/${id(noteId)}/submit`, {}));
  },

  approveDebitNote(noteId: string, notes?: string): Promise<unknown> {
    return call(apiClient.post(`/procurement/purchase-invoices/${id(noteId)}/approve`, compact({ notes })));
  },

  postDebitNote(noteId: string): Promise<unknown> {
    return call(apiClient.post(`/procurement/purchase-invoices/${id(noteId)}/post-to-accounting`, {}));
  },
};

/** What the backend state machine allows from each status. */
export function allowedReturnActions(status: PurchaseReturnStatus) {
  return {
    submit: status === 'Draft',
    approve: status === 'Draft' || status === 'Submitted',
    reject: status === 'Submitted',
    dispatch: status === 'Approved',
    vendorReceived: status === 'Dispatched',
    complete: status === 'Dispatched' || status === 'Received by Vendor',
    cancel: status === 'Draft' || status === 'Submitted' || status === 'Approved',
    remove: status === 'Draft',
  };
}
