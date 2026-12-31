import apiClient from '@/lib/api-client';
import { companyCurrency } from '@/lib/currency';

/**
 * Purchase orders, against the NestJS backend
 * (procurement/controllers/purchase-order.controller.ts).
 *
 * Lifecycle: Draft -> (submit) Pending Approval -> (approve: checked against and
 * committed to the department budget) Approved -> (send) Sent to Vendor ->
 * receipts -> (close) Closed. Reject sends a submitted PO back (edit reopens it
 * as a draft); cancel is allowed until something is received.
 *
 * The backend speaks its own shape; this service maps it to the one the
 * screens use. There is no mock data: a failed call throws.
 */

// ==================== TypeScript Interfaces ====================

export type POStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Sent to Vendor'
  | 'Partially Received'
  | 'Fully Received'
  | 'Closed'
  | 'Cancelled';

export interface PurchaseOrderItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  quantity: number;
  receivedQuantity: number;
  unit: string;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  deliveryDate: string;
  warehouseId?: string;
  warehouseName?: string;
}

export interface BudgetCommitment {
  budgetId: string;
  budgetName: string;
  amount: number;
  committedAt: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  prReference?: string;
  prId?: string;
  rfqReference?: string;
  vendorId: string;
  vendorCode: string;
  vendorName: string;
  vendorAddress?: string;
  vendorContact?: string;
  orderDate: string;
  deliveryDate: string;
  deliveryAddress?: string;
  vendorContactPerson?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  deliveryLocation?: string;
  deliveryContactPerson?: string;
  deliveryContactPhone?: string;
  status: POStatus;
  paymentTerms: string;
  currency: string;
  exchangeRate: number;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  shippingCost: number;
  totalAmount: number;
  receivedAmount: number;
  receivedPercentage: number;
  department?: string;
  buyerName?: string;
  notes?: string;
  terms?: string;
  poType?: string;
  deliveryTerms?: string;
  shippingMethod?: string;
  costCenter?: string;
  project?: string;
  specialInstructions?: string;
  packingInstructions?: string;
  discountPercentage?: number;
  formDetails?: Record<string, any>;
  items: PurchaseOrderItem[];
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectionReason?: string;
  infoRequested?: boolean;
  infoRequestMessage?: string;
  budgetCommitment?: BudgetCommitment | null;
  sentToVendorAt?: string;
  sentTo?: string;
  cancellationReason?: string;
  closedAt?: string;
  closedBy?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePurchaseOrderDto {
  vendorId: string;
  vendorName?: string;
  deliveryDate: string;
  deliveryAddress?: string;
  paymentTerms: string;
  currency: string;
  department?: string;
  prNumber?: string;
  prId?: string;
  notes?: string;
  terms?: string;
  rfqNumber?: string;
  poDate?: string;
  poType?: string;
  buyerName?: string;
  vendorAddress?: string;
  vendorContactPerson?: string;
  vendorPhone?: string;
  vendorEmail?: string;
  deliveryTerms?: string;
  shippingMethod?: string;
  costCenter?: string;
  project?: string;
  specialInstructions?: string;
  packingInstructions?: string;
  /** On the whole order, after the line discounts: a percent or an amount. */
  discountPercentage?: number;
  discountAmount?: number;
  /** What a form asks beyond the fields above; kept as sent. */
  formDetails?: Record<string, unknown>;
  items: {
    itemId: string;
    itemCode?: string;
    itemName?: string;
    description?: string;
    uom?: string;
    quantity: number;
    unitPrice: number;
    discount?: number;
    taxRate?: number;
    deliveryDate: string;
    warehouseId?: string;
  }[];
}

export interface UpdatePurchaseOrderDto extends Partial<CreatePurchaseOrderDto> {}

export interface PurchaseOrderFilters {
  status?: POStatus;
  vendorId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// ==================== Backend shape mapping ====================

interface BackendPOItem {
  id: string;
  lineNumber: number;
  itemId: string;
  itemCode?: string;
  itemName: string;
  description?: string;
  uom?: string;
  orderedQuantity: number | string;
  receivedQuantity?: number | string;
  unitPrice: number | string;
  discountPercentage?: number | string;
  taxRate?: number | string;
  taxAmount?: number | string;
  totalAmount?: number | string;
  requiredDate?: string;
}

interface BackendPO {
  id: string;
  poNumber: string;
  poDate: string;
  deliveryDate: string;
  status: string;
  vendorId: string;
  vendorName: string;
  deliveryAddress?: string;
  vendorAddress?: string | null;
  vendorContactPerson?: string | null;
  vendorPhone?: string | null;
  vendorEmail?: string | null;
  deliveryLocation?: string | null;
  deliveryContactPerson?: string | null;
  deliveryContactPhone?: string | null;
  currency?: string;
  paymentTerms?: string;
  subtotal: number | string;
  taxAmount: number | string;
  totalAmount: number | string;
  receivedAmount?: number | string;
  receivedPercentage?: number | string;
  buyerName?: string;
  department?: string;
  prId?: string;
  prNumber?: string;
  isApproved?: boolean;
  approvedBy?: string;
  approverName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectionReason?: string;
  infoRequested?: boolean;
  infoRequestMessage?: string;
  budgetCommitment?: BudgetCommitment | null;
  sentAt?: string;
  sentTo?: string;
  cancellationReason?: string;
  notes?: string;
  rfqNumber?: string | null;
  poType?: string;
  deliveryTerms?: string;
  shippingMethod?: string | null;
  costCenter?: string | null;
  project?: string | null;
  discountPercentage?: number | string;
  discountAmount?: number | string;
  termsAndConditions?: string | null;
  specialInstructions?: string | null;
  packingInstructions?: string | null;
  formDetails?: Record<string, any> | null;
  items?: BackendPOItem[];
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

const STATUS_FROM_BACKEND: Record<string, POStatus> = {
  Draft: 'Draft',
  Submitted: 'Pending Approval',
  Approved: 'Approved',
  Rejected: 'Rejected',
  'In Progress': 'Sent to Vendor',
  'Partially Received': 'Partially Received',
  'Fully Received': 'Fully Received',
  Closed: 'Closed',
  Cancelled: 'Cancelled',
};

const STATUS_TO_BACKEND: Record<POStatus, string> = {
  Draft: 'Draft',
  'Pending Approval': 'Submitted',
  Approved: 'Approved',
  Rejected: 'Rejected',
  'Sent to Vendor': 'In Progress',
  'Partially Received': 'Partially Received',
  'Fully Received': 'Fully Received',
  Closed: 'Closed',
  Cancelled: 'Cancelled',
};

const BACKEND_PAYMENT_TERMS = ['Immediate', 'Net 15', 'Net 30', 'Net 45', 'Net 60', 'Net 90', 'COD', 'Advance', 'Custom'];

/** 'net30', 'NET_30', 'Net 30 days' -> 'Net 30'; unknown -> undefined (backend default). */
export function normalizePaymentTerms(v?: string): string | undefined {
  if (!v) return undefined;
  const exact = BACKEND_PAYMENT_TERMS.find((t) => t.toLowerCase() === v.toLowerCase());
  if (exact) return exact;
  const days = v.match(/(\d{2})/);
  if (days && BACKEND_PAYMENT_TERMS.includes(`Net ${days[1]}`)) return `Net ${days[1]}`;
  const lower = v.toLowerCase();
  if (lower.includes('advance')) return 'Advance';
  if (lower.includes('cod') || lower.includes('delivery')) return 'COD';
  if (lower.includes('immediate')) return 'Immediate';
  return 'Custom';
}

const n = (v: unknown): number => Number(v) || 0;
const day = (v?: string | null): string => (v ? String(v).slice(0, 10) : '');

export function fromBackend(po: BackendPO): PurchaseOrder {
  return {
    id: po.id,
    poNumber: po.poNumber,
    prReference: po.prNumber ?? undefined,
    prId: po.prId ?? undefined,
    vendorId: po.vendorId,
    vendorCode: po.vendorId,
    vendorName: po.vendorName,
    orderDate: day(po.poDate),
    deliveryDate: day(po.deliveryDate),
    deliveryAddress: po.deliveryAddress ?? undefined,
    vendorAddress: po.vendorAddress ?? undefined,
    vendorContactPerson: po.vendorContactPerson ?? undefined,
    vendorPhone: po.vendorPhone ?? undefined,
    vendorEmail: po.vendorEmail ?? undefined,
    deliveryLocation: po.deliveryLocation ?? undefined,
    deliveryContactPerson: po.deliveryContactPerson ?? undefined,
    deliveryContactPhone: po.deliveryContactPhone ?? undefined,
    status: STATUS_FROM_BACKEND[po.status] ?? (po.status as POStatus),
    paymentTerms: po.paymentTerms ?? '',
    currency: po.currency || companyCurrency(),
    exchangeRate: 1,
    subtotal: n(po.subtotal),
    discountAmount: n(po.discountAmount),
    discountPercentage: n(po.discountPercentage),
    taxAmount: n(po.taxAmount),
    shippingCost: 0,
    totalAmount: n(po.totalAmount),
    receivedAmount: n(po.receivedAmount),
    receivedPercentage: n(po.receivedPercentage),
    department: po.department ?? undefined,
    buyerName: po.buyerName ?? undefined,
    notes: po.notes ?? undefined,
    terms: po.termsAndConditions ?? undefined,
    rfqReference: po.rfqNumber ?? undefined,
    vendorContact: po.vendorContactPerson ?? undefined,
    poType: po.poType,
    deliveryTerms: po.deliveryTerms,
    shippingMethod: po.shippingMethod ?? undefined,
    costCenter: po.costCenter ?? undefined,
    project: po.project ?? undefined,
    specialInstructions: po.specialInstructions ?? undefined,
    packingInstructions: po.packingInstructions ?? undefined,
    formDetails: po.formDetails ?? undefined,
    items: (po.items ?? [])
      .slice()
      .sort((a, b) => a.lineNumber - b.lineNumber)
      .map((it) => ({
        id: it.id,
        itemId: it.itemId,
        itemCode: it.itemCode ?? it.itemId,
        itemName: it.itemName,
        description: it.description ?? undefined,
        quantity: n(it.orderedQuantity),
        receivedQuantity: n(it.receivedQuantity),
        unit: it.uom ?? '',
        unitPrice: n(it.unitPrice),
        discount: n(it.discountPercentage),
        taxRate: n(it.taxRate),
        taxAmount: n(it.taxAmount),
        totalAmount: n(it.totalAmount),
        deliveryDate: day(it.requiredDate) || day(po.deliveryDate),
      })),
    approvedBy: po.approvedBy ?? undefined,
    approvedByName: po.approverName ?? po.approvedBy ?? undefined,
    approvedAt: po.approvedAt ?? undefined,
    approvalNotes: po.approvalNotes ?? undefined,
    rejectionReason: po.rejectionReason ?? undefined,
    infoRequested: !!po.infoRequested,
    infoRequestMessage: po.infoRequestMessage ?? undefined,
    budgetCommitment: po.budgetCommitment ?? null,
    sentToVendorAt: po.sentAt ?? undefined,
    sentTo: po.sentTo ?? undefined,
    cancellationReason: po.cancellationReason ?? undefined,
    createdBy: po.createdBy ?? '',
    createdAt: po.createdAt,
    updatedAt: po.updatedAt,
  };
}

const BACKEND_DELIVERY_TERMS = ['EXW', 'FOB', 'CIF', 'CIP', 'DAP', 'DDP'];
const BACKEND_PO_TYPES = ['Standard', 'Blanket', 'Contract', 'Planned', 'Service'];
/** Fields the server knows under the same name. */
const AS_SENT = [
  'rfqNumber', 'poDate', 'buyerName', 'vendorAddress', 'vendorContactPerson', 'vendorPhone', 'vendorEmail', 'shippingMethod',
  'costCenter', 'project', 'specialInstructions', 'packingInstructions', 'discountPercentage', 'discountAmount', 'formDetails',
] as const;

function toBackend(data: UpdatePurchaseOrderDto): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (data.vendorId !== undefined) body.vendorId = data.vendorId;
  if (data.vendorName !== undefined) body.vendorName = data.vendorName;
  if (data.deliveryDate !== undefined) body.deliveryDate = data.deliveryDate;
  if (data.deliveryAddress !== undefined) body.deliveryAddress = data.deliveryAddress;
  if (data.paymentTerms !== undefined) body.paymentTerms = normalizePaymentTerms(data.paymentTerms);
  if (data.currency !== undefined) body.currency = data.currency;
  if (data.department !== undefined) body.department = data.department;
  if (data.prNumber !== undefined) body.prNumber = data.prNumber;
  if (data.prId !== undefined) body.prId = data.prId;
  if (data.notes !== undefined) body.notes = data.notes;
  if (data.terms !== undefined) body.termsAndConditions = data.terms;
  for (const k of AS_SENT) if (data[k] !== undefined) body[k] = data[k];
  if (data.deliveryTerms && BACKEND_DELIVERY_TERMS.includes(data.deliveryTerms)) body.deliveryTerms = data.deliveryTerms;
  const type = BACKEND_PO_TYPES.find((t) => t.toLowerCase() === (data.poType ?? '').toLowerCase());
  if (type) body.poType = type;
  if (data.items !== undefined) {
    body.items = data.items.map((it, i) => {
      const code = it.itemCode || it.itemId;
      return {
        lineNumber: i + 1,
        itemId: it.itemId || code,
        itemCode: code,
        itemName: it.itemName || code,
        description: it.description ?? '',
        uom: it.uom || 'Nos',
        orderedQuantity: Number(it.quantity) || 0,
        unitPrice: Number(it.unitPrice) || 0,
        discountPercentage: Number(it.discount) || 0,
        taxRate: Number(it.taxRate) || 0,
        requiredDate: it.deliveryDate || data.deliveryDate,
      };
    });
  }
  return body;
}

const BASE = '/procurement/purchase-orders';

// ==================== Service Class ====================

class PurchaseOrderService {
  async getAllPurchaseOrders(filters?: PurchaseOrderFilters): Promise<{ data: PurchaseOrder[]; total: number }> {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = STATUS_TO_BACKEND[filters.status];
    if (filters?.vendorId) params.vendorId = filters.vendorId;
    if (filters?.search) params.search = filters.search;
    const { data } = await apiClient.get<BackendPO[]>(BASE, { params });
    let rows = (Array.isArray(data) ? data : []).map(fromBackend);
    if (filters?.fromDate) rows = rows.filter((r) => r.orderDate >= filters.fromDate!);
    if (filters?.toDate) rows = rows.filter((r) => r.orderDate <= filters.toDate!);
    return { data: rows, total: rows.length };
  }

  async getPurchaseOrderById(id: string): Promise<PurchaseOrder> {
    const { data } = await apiClient.get<BackendPO>(`${BASE}/${id}`);
    return fromBackend(data);
  }

  async getOutstandingOrders(): Promise<{ id: string; poNumber: string; vendorName: string; totalAmount: number; balanceAmount: number; status: string }[]> {
    const { data } = await apiClient.get(`${BASE}/outstanding`);
    return Array.isArray(data) ? data : [];
  }

  async createPurchaseOrder(data: CreatePurchaseOrderDto): Promise<PurchaseOrder> {
    const body = { ...toBackend(data), vendorName: data.vendorName || data.vendorId };
    const res = await apiClient.post<BackendPO>(BASE, body);
    return fromBackend(res.data);
  }

  async updatePurchaseOrder(id: string, data: UpdatePurchaseOrderDto): Promise<PurchaseOrder> {
    const res = await apiClient.put<BackendPO>(`${BASE}/${id}`, toBackend(data));
    return fromBackend(res.data);
  }

  async deletePurchaseOrder(id: string): Promise<void> {
    await apiClient.delete(`${BASE}/${id}`);
  }

  async submitPurchaseOrder(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/submit`, {});
    return fromBackend(res.data);
  }

  /** Approve; refused when the department budget cannot cover it. */
  async approvePurchaseOrder(id: string, notes?: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/approve`, notes ? { notes } : {});
    return fromBackend(res.data);
  }

  async rejectPurchaseOrder(id: string, reason: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/reject`, { reason });
    return fromBackend(res.data);
  }

  async requestInfo(id: string, message: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/request-info`, { message });
    return fromBackend(res.data);
  }

  async delegateApproval(id: string, delegatedTo: string, notes?: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/delegate`, { delegatedTo, notes });
    return fromBackend(res.data);
  }

  /** Record that the approved PO went to the vendor. */
  async sendToVendor(id: string, sentTo?: string, notes?: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/send`, { sentTo, notes });
    return fromBackend(res.data);
  }

  async cancelPurchaseOrder(id: string, reason?: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/cancel`, reason ? { reason } : {});
    return fromBackend(res.data);
  }

  async closePurchaseOrder(id: string): Promise<PurchaseOrder> {
    const res = await apiClient.post<BackendPO>(`${BASE}/${id}/close`, {});
    return fromBackend(res.data);
  }
}

export const purchaseOrderService = new PurchaseOrderService();
