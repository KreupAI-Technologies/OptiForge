/**
 * Delivery notes (goods issue) over /sales/delivery-notes: raised against a
 * sales order from a warehouse, issued (stock leaves the warehouse and the
 * order moves to shipped once everything is issued), then acknowledged by the
 * customer (order delivered) or disputed.
 */
import apiClient from '@/lib/api-client';

export type DeliveryNoteStatus = 'draft' | 'issued' | 'acknowledged' | 'disputed' | 'cancelled';

export const DN_STATUS_LABEL: Record<DeliveryNoteStatus, string> = {
  draft: 'Draft',
  issued: 'Issued, in transit',
  acknowledged: 'Received by customer',
  disputed: 'Disputed',
  cancelled: 'Cancelled',
};

export interface DeliveryNoteItem {
  id: string;
  lineNumber: number;
  orderItemId?: string;
  productId?: string;
  productCode?: string;
  productName: string;
  orderedQuantity: number;
  deliveredQuantity: number;
  uom?: string;
  batchNumber?: string;
  serialNumbers?: string[];
  remarks?: string;
}

export interface DeliveryNote {
  id: string;
  deliveryNoteNumber: string;
  orderId?: string;
  orderNumber?: string;
  customerId?: string;
  customerName: string;
  deliveryAddress: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  contactPerson?: string;
  contactPhone?: string;
  deliveryDate?: string;
  status: DeliveryNoteStatus;
  warehouseId?: string;
  stockEntryId?: string;
  stockEntryNumber?: string;
  carrier?: string;
  trackingNumber?: string;
  vehicleNumber?: string;
  driverName?: string;
  issuedAt?: string;
  issuedBy?: string;
  receivedBy?: string;
  receivedDate?: string;
  disputeReason?: string;
  notes?: string;
  totalItems: number;
  totalDeliveredQty: number;
  items: DeliveryNoteItem[];
  createdBy?: string;
  createdAt: string;
}

export interface DeliverableOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  status: string;
}

export interface DeliverableLine {
  orderItemId: string;
  lineNumber: number;
  itemCode?: string;
  itemName: string;
  uom?: string;
  stocked: boolean;
  orderedQuantity: number;
  deliveredQuantity: number;
  inDraftNotes: number;
  remainingQuantity: number;
}

export interface CreateDeliveryNoteInput {
  orderId: string;
  warehouseId: string;
  lines: Array<{ orderItemId: string; quantity: number; batchNumber?: string }>;
  deliveryDate?: string;
  carrier?: string;
  trackingNumber?: string;
  vehicleNumber?: string;
  driverName?: string;
  notes?: string;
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

class DeliveryNoteService {
  list(filters: { status?: DeliveryNoteStatus[]; orderId?: string; search?: string } = {}) {
    const params: Record<string, string> = {};
    if (filters.status?.length) params.status = filters.status.join(',');
    if (filters.orderId) params.orderId = filters.orderId;
    if (filters.search) params.search = filters.search;
    return call<DeliveryNote[]>(() => apiClient.get('/sales/delivery-notes', { params }), 'Failed to load delivery notes');
  }

  get(id: string) {
    return call<DeliveryNote>(() => apiClient.get(`/sales/delivery-notes/${id}`), 'Delivery note not found');
  }

  deliverableOrders() {
    return call<DeliverableOrder[]>(() => apiClient.get('/sales/delivery-notes/orders'), 'Failed to load orders');
  }

  deliverable(orderId: string) {
    return call<{ orderNumber: string; customerName: string; lines: DeliverableLine[] }>(
      () => apiClient.get(`/sales/delivery-notes/orders/${orderId}`),
      'Failed to load the order lines',
    );
  }

  create(body: CreateDeliveryNoteInput) {
    return call<DeliveryNote>(() => apiClient.post('/sales/delivery-notes', body), 'Failed to create the delivery note');
  }

  issue(id: string) {
    return call<DeliveryNote>(() => apiClient.post(`/sales/delivery-notes/${id}/issue`), 'Failed to issue the delivery note');
  }

  acknowledge(id: string, body: { receivedBy: string; receivedDate?: string }) {
    return call<DeliveryNote>(() => apiClient.post(`/sales/delivery-notes/${id}/acknowledge`, body), 'Failed to record the receipt');
  }

  dispute(id: string, reason: string) {
    return call<DeliveryNote>(() => apiClient.post(`/sales/delivery-notes/${id}/dispute`, { reason }), 'Failed to record the dispute');
  }

  cancel(id: string) {
    return call<DeliveryNote>(() => apiClient.post(`/sales/delivery-notes/${id}/cancel`), 'Failed to cancel the delivery note');
  }
}

export const deliveryNoteService = new DeliveryNoteService();
