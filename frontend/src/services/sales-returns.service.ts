/**
 * Sales returns (RMA) over /sales/returns: request against a shipped order,
 * approve (RA number), receive, inspect, then complete, which restocks the
 * goods and raises a credit note in finance or a no-charge replacement order.
 */
import apiClient from '@/lib/api-client';

export type ReturnStatus = 'pending' | 'approved' | 'rejected' | 'received' | 'inspected' | 'completed';
export type ReturnResolution = 'refund' | 'replacement';
export type Disposition = 'restock' | 'scrap' | 'repair';

export const RETURN_STATUS_LABEL: Record<ReturnStatus, string> = {
  pending: 'Awaiting approval',
  approved: 'Approved, awaiting goods',
  rejected: 'Rejected',
  received: 'Received, to inspect',
  inspected: 'Inspected, to close',
  completed: 'Completed',
};

export const RETURN_REASONS = [
  'Damaged in transit',
  'Defective',
  'Wrong item',
  'Not as described',
  'Quality issue',
  'Customer changed mind',
  'Other',
];

export interface SalesReturnLine {
  id: string;
  lineNumber: number;
  productId?: string;
  productCode?: string;
  productName: string;
  uom?: string;
  orderedQuantity: number;
  returnQuantity: number;
  receivedQuantity: number;
  unitPrice: number;
  refundAmount: number;
  condition?: string;
  inspectionResult?: 'pass' | 'fail';
  inspectionNotes?: string;
  disposition?: Disposition;
  returnReason?: string;
}

export interface SalesReturn {
  id: string;
  returnNumber: string;
  raNumber?: string | null;
  resolution: ReturnResolution;
  status: ReturnStatus;
  orderId?: string;
  orderNumber?: string;
  invoiceNumber?: string;
  customerName: string;
  returnDate: string;
  reasonCategory?: string;
  returnReason: string;
  description?: string;
  currency: string;
  subtotal: number;
  restockingFee: number;
  shippingRefund: number;
  totalRefundAmount: number;
  approvedBy?: string;
  rejectionReason?: string;
  receivedAt?: string;
  returnCarrier?: string;
  returnTrackingNumber?: string;
  inspectedAt?: string;
  completedAt?: string;
  refundStatus?: string;
  creditNoteId?: string | null;
  creditNoteNumber?: string | null;
  replacementOrderId?: string | null;
  replacementOrderNumber?: string | null;
  stockEntryNumber?: string | null;
  createdBy?: string;
  createdAt: string;
  items: SalesReturnLine[];
}

export interface ReturnableLine {
  orderItemId: string;
  itemCode?: string;
  itemName: string;
  uom?: string;
  unitPrice: number;
  orderedQuantity: number;
  returnedQuantity: number;
  returnableQuantity: number;
}

export interface Returnable {
  orderId: string;
  orderNumber: string;
  status: string;
  customerName: string;
  canReturn: boolean;
  lines: ReturnableLine[];
}

export interface CreateReturnInput {
  orderId: string;
  resolution: ReturnResolution;
  reasonCategory?: string;
  returnReason: string;
  description?: string;
  restockingFee?: number;
  shippingRefund?: number;
  lines: Array<{ orderItemId: string; quantity: number }>;
}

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

export const SalesReturnsService = {
  list(filters: { status?: ReturnStatus[]; resolution?: ReturnResolution } = {}) {
    const params: Record<string, string> = {};
    if (filters.status?.length) params.status = filters.status.join(',');
    if (filters.resolution) params.resolution = filters.resolution;
    return call<SalesReturn[]>(() => apiClient.get('/sales/returns', { params }), 'Could not load returns');
  },
  get(id: string) {
    return call<SalesReturn>(() => apiClient.get(`/sales/returns/${id}`), 'Could not load the return');
  },
  returnable(orderId: string) {
    return call<Returnable>(() => apiClient.get(`/sales/returns/returnable/${orderId}`), 'Could not load the order');
  },
  create(input: CreateReturnInput) {
    return call<SalesReturn>(() => apiClient.post('/sales/returns', input), 'Could not create the return');
  },
  approve(id: string) {
    return call<SalesReturn>(() => apiClient.post(`/sales/returns/${id}/approve`, {}), 'Could not approve');
  },
  reject(id: string, reason: string) {
    return call<SalesReturn>(() => apiClient.post(`/sales/returns/${id}/reject`, { reason }), 'Could not reject');
  },
  receive(id: string, body: { carrier?: string; trackingNumber?: string; lines: Array<{ id: string; receivedQuantity: number; condition?: string }> }) {
    return call<SalesReturn>(() => apiClient.post(`/sales/returns/${id}/receive`, body), 'Could not record receipt');
  },
  inspect(id: string, body: { notes?: string; lines: Array<{ id: string; inspectionResult: 'pass' | 'fail'; disposition: Disposition; notes?: string }> }) {
    return call<SalesReturn>(() => apiClient.post(`/sales/returns/${id}/inspect`, body), 'Could not record inspection');
  },
  complete(id: string, warehouseId?: string) {
    return call<SalesReturn>(
      () => apiClient.post(`/sales/returns/${id}/complete`, warehouseId ? { warehouseId } : {}),
      'Could not complete the return',
    );
  },
};
