/**
 * Sales order fulfilment: the orders behind the Sales > Orders status pages
 * (confirmed, in production, ready, shipped, delivered, tracking), the steps
 * that move them on, and billing them through finance invoices.
 *
 * Backend: /sales/orders (OrderService). Production and logistics events also
 * move orders on, so the pages reflect the shop floor without re-keying.
 */
import apiClient from '@/lib/api-client';
import { companyCurrency } from '@/lib/currency';

export type OrderStatus =
  | 'draft'
  | 'confirmed'
  | 'approved'
  | 'handover_pending'
  | 'handover_accepted'
  | 'in_production'
  | 'ready_for_dispatch'
  | 'shipped'
  | 'delivered'
  | 'completed'
  | 'cancelled';

export type OrderStep = 'confirm' | 'approve' | 'start-production' | 'ready' | 'ship' | 'deliver' | 'complete' | 'cancel';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'Draft',
  confirmed: 'Confirmed',
  approved: 'Approved',
  handover_pending: 'Handover pending',
  handover_accepted: 'Handed over',
  in_production: 'In production',
  ready_for_dispatch: 'Ready for dispatch',
  shipped: 'Shipped',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/** Order of the stages, for progress bars and the tracking timeline. */
export const STAGES: OrderStatus[] = [
  'draft',
  'confirmed',
  'approved',
  'in_production',
  'ready_for_dispatch',
  'shipped',
  'delivered',
  'completed',
];

export function stageIndex(status: OrderStatus): number {
  if (status === 'handover_pending' || status === 'handover_accepted') return STAGES.indexOf('approved');
  return STAGES.indexOf(status);
}

/** Steps each status may take, mirroring the backend's ORDER_STEPS. */
const STEP_FROM: Record<OrderStep, OrderStatus[]> = {
  confirm: ['draft'],
  approve: ['confirmed'],
  'start-production': ['approved', 'handover_accepted'],
  ready: ['approved', 'handover_accepted', 'in_production'],
  ship: ['ready_for_dispatch'],
  deliver: ['shipped'],
  complete: ['delivered'],
  cancel: [
    'draft',
    'confirmed',
    'approved',
    'handover_pending',
    'handover_accepted',
    'in_production',
    'ready_for_dispatch',
  ],
};

export const STEP_LABEL: Record<OrderStep, string> = {
  confirm: 'Confirm order',
  approve: 'Approve order',
  'start-production': 'Start production',
  ready: 'Mark ready for dispatch',
  ship: 'Ship',
  deliver: 'Confirm delivery',
  complete: 'Close order',
  cancel: 'Cancel order',
};

export function stepsFor(status: OrderStatus): OrderStep[] {
  return (Object.keys(STEP_FROM) as OrderStep[]).filter((s) => STEP_FROM[s].includes(status));
}

const BILLABLE: OrderStatus[] = [
  'approved',
  'handover_pending',
  'handover_accepted',
  'in_production',
  'ready_for_dispatch',
  'shipped',
  'delivered',
  'completed',
];
export const canInvoice = (status: OrderStatus) => BILLABLE.includes(status);

export interface FulfilmentOrderLine {
  itemCode: string;
  itemName: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  lineTotal: number;
}

export interface FulfilmentOrder {
  id: string;
  orderNumber: string;
  orderDate: string;
  status: OrderStatus;
  customerId: string;
  customerName: string;
  contactEmail: string;
  contactPhone: string;
  poNumber?: string;
  items: FulfilmentOrderLine[];
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  totalAmount: number;
  currency: string;
  paymentTerms: string;
  paymentStatus: string;
  priority?: string;
  requestedDeliveryDate?: string;
  promisedDeliveryDate?: string;
  actualDeliveryDate?: string;
  shippingAddress: string;
  shippingMethod?: string;
  carrier?: string;
  trackingNumber?: string;
  shippedAt?: string;
  completedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  salesPersonName?: string;
  contactPerson?: string;
  deliveryTerms?: string;
  specialInstructions?: string;
  customerNotes?: string;
  confirmedAt?: string;
  confirmedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEntry {
  status: string;
  date: string;
  description: string;
}

export interface StepDetails {
  /** Customer PO number, for confirm. */
  poNumber?: string;
  carrier?: string;
  trackingNumber?: string;
  shippingMethod?: string;
  date?: string;
  reason?: string;
}

function address(a: any): string {
  if (!a) return '';
  if (typeof a === 'string') return a;
  return [a.addressLine1, a.addressLine2, a.city, a.state, a.postalCode, a.country]
    .filter((v) => typeof v === 'string' && v.trim())
    .join(', ');
}

function toOrder(r: any): FulfilmentOrder {
  return {
    id: String(r.id),
    orderNumber: r.orderNumber ?? '',
    orderDate: r.orderDate ?? '',
    status: (r.status ?? 'draft') as OrderStatus,
    customerId: r.customerId ?? '',
    customerName: r.customerName ?? '',
    contactEmail: r.contactEmail ?? '',
    contactPhone: r.contactPhone ?? '',
    poNumber: r.poNumber ?? undefined,
    items: (Array.isArray(r.items) ? r.items : []).map((i: any) => ({
      itemCode: i.itemCode ?? '',
      itemName: i.itemName ?? '',
      quantity: Number(i.quantity) || 0,
      unit: i.unit ?? '',
      unitPrice: Number(i.unitPrice) || 0,
      lineTotal: Number(i.lineTotal) || 0,
    })),
    subtotal: Number(r.subtotal) || 0,
    totalDiscount: Number(r.totalDiscount) || 0,
    totalTax: Number(r.totalTax) || 0,
    totalAmount: Number(r.totalAmount) || 0,
    currency: r.currency || companyCurrency(),
    paymentTerms: r.paymentTerms ?? '',
    paymentStatus: r.paymentStatus ?? 'pending',
    priority: r.priority,
    requestedDeliveryDate: r.requestedDeliveryDate || undefined,
    promisedDeliveryDate: r.promisedDeliveryDate || undefined,
    actualDeliveryDate: r.actualDeliveryDate || undefined,
    shippingAddress: address(r.shippingAddress),
    shippingMethod: r.shippingMethod,
    carrier: r.carrier,
    trackingNumber: r.trackingNumber,
    shippedAt: r.shippedAt,
    completedAt: r.completedAt,
    cancelledAt: r.cancelledAt,
    cancellationReason: r.cancellationReason,
    salesPersonName: r.salesPersonName,
    contactPerson: r.contactPerson || undefined,
    deliveryTerms: r.deliveryTerms || undefined,
    specialInstructions: r.specialInstructions || undefined,
    customerNotes: r.customerNotes || undefined,
    confirmedAt: r.confirmedAt || undefined,
    confirmedBy: r.confirmedBy || undefined,
    approvedAt: r.approvedAt || undefined,
    approvedBy: r.approvedBy || undefined,
    createdBy: r.createdBy || undefined,
    createdAt: r.createdAt ?? '',
    updatedAt: r.updatedAt ?? '',
  };
}

/** The backend's own message, not just the HTTP status. */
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

const unwrap = (d: any) => (d && !Array.isArray(d) && Array.isArray(d.data) ? d.data : d);

export const SalesFulfilmentService = {
  /** Orders in any of the given statuses, newest first. */
  async list(statuses: OrderStatus[]): Promise<FulfilmentOrder[]> {
    const batches = await Promise.all(
      statuses.map((status) =>
        call(() => apiClient.get('/sales/orders', { params: { status } }), 'Could not load orders'),
      ),
    );
    return batches
      .flatMap((b: any) => (unwrap(b) ?? []) as any[])
      .map(toOrder)
      .sort((a, b) => (b.orderDate || '').localeCompare(a.orderDate || ''));
  },

  async get(id: string): Promise<FulfilmentOrder> {
    return toOrder(await call(() => apiClient.get(`/sales/orders/${id}`), 'Could not load the order'));
  },

  async timeline(id: string): Promise<TimelineEntry[]> {
    const r: any = await call(() => apiClient.get(`/sales/orders/${id}/tracking`), 'Could not load tracking');
    return Array.isArray(r?.timeline) ? r.timeline : [];
  },

  async advance(id: string, step: OrderStep, details: StepDetails = {}): Promise<FulfilmentOrder> {
    const body = Object.fromEntries(Object.entries(details).filter(([, v]) => v !== undefined && v !== ''));
    return toOrder(
      await call(() => apiClient.post(`/sales/orders/${id}/steps/${step}`, body), `Could not ${STEP_LABEL[step].toLowerCase()}`),
    );
  },

  async createInvoice(id: string): Promise<{ invoiceId: string; invoiceNumber: string }> {
    return call(() => apiClient.post(`/sales/orders/${id}/invoice`, {}), 'Could not raise the invoice');
  },
};
