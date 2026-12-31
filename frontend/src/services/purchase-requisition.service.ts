import apiClient from '@/lib/api-client';
import { companyCurrency } from '@/lib/currency';

/**
 * Purchase requisitions, against the NestJS backend
 * (procurement/controllers/purchase-requisition.controller.ts).
 *
 * The backend speaks its own shape (purpose, requesterName, totalAmount,
 * status "Submitted" / "Fully Ordered" ...); this service maps it to the shape
 * the screens use and back. There is no mock data: a failed call throws.
 */

// ==================== TypeScript Interfaces ====================

export type PRStatus = 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected' | 'Converted to PO' | 'Cancelled';
export type PRPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export interface PurchaseRequisitionItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  quantity: number;
  unit: string;
  estimatedUnitPrice: number;
  estimatedTotalPrice: number;
  requiredDate: string;
  warehouseId?: string;
  warehouseName?: string;
  suggestedVendorId?: string;
  suggestedVendorName?: string;
  specification?: string;
  category?: string;
  urgency?: string;
  notes?: string;
}

/** What the form asks beyond the requisition's own columns. */
export interface RequisitionDetails {
  /** What the requester says is left in the budget. */
  budgetAvailable?: number;
  requesterEmail?: string;
  requesterPhone?: string;
  deliveryLocation?: string;
  deliveryAddress?: string;
  deliveryInstructions?: string;
  contactPerson?: string;
  contactPhone?: string;
  alternativeOptions?: string;
}

export interface PurchaseRequisition {
  id: string;
  prNumber: string;
  title: string;
  description?: string;
  requestedBy: string;
  requestedByName: string;
  department: string;
  priority: PRPriority;
  status: PRStatus;
  requestDate: string;
  requiredDate: string;
  estimatedTotal: number;
  currency: string;
  items: PurchaseRequisitionItem[];
  justification?: string;
  projectId?: string;
  projectName?: string;
  budgetCode?: string;
  costCenter?: string;
  details: RequisitionDetails;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectedBy?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  /** The approver sent it back with a question; the requester edits and resubmits. */
  infoRequested?: boolean;
  infoRequestMessage?: string;
  infoRequestedBy?: string;
  infoRequestedAt?: string;
  convertedToPOId?: string;
  convertedToPONumber?: string;
  convertedAt?: string;
  purchaseOrders?: { poId: string; poNumber: string; createdAt: string }[];
  attachments?: {
    id: string;
    fileName: string;
    fileUrl: string;
    uploadedAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePurchaseRequisitionDto {
  requestDate?: string;
  title: string;
  description?: string;
  department: string;
  priority: PRPriority;
  requiredDate: string;
  currency: string;
  justification?: string;
  projectId?: string;
  budgetCode?: string;
  costCenter?: string;
  requesterName?: string;
  details?: RequisitionDetails;
  items: {
    itemId: string;
    itemCode?: string;
    itemName?: string;
    uom?: string;
    description?: string;
    quantity: number;
    estimatedUnitPrice: number;
    requiredDate: string;
    warehouseId?: string;
    suggestedVendorName?: string;
    specification?: string;
    category?: string;
    urgency?: string;
    notes?: string;
  }[];
}

export interface UpdatePurchaseRequisitionDto extends Partial<CreatePurchaseRequisitionDto> {}

export interface PurchaseRequisitionFilters {
  status?: PRStatus;
  priority?: PRPriority;
  department?: string;
  requestedBy?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface ConvertToPoInput {
  vendorId: string;
  vendorName: string;
  deliveryAddress?: string;
  deliveryDate?: string;
  taxRate?: number;
  notes?: string;
}

/** The message the backend sent with a failed request, else the error's own. */
export function apiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  const data = (err as { response?: { data?: { message?: unknown } } })?.response?.data;
  const msg = data?.message;
  if (Array.isArray(msg)) return msg.join('; ');
  if (typeof msg === 'string' && msg) return msg;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

// ==================== Backend shape mapping ====================

interface BackendPRItem {
  lineNumber: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  description?: string;
  uom: string;
  quantity: number;
  estimatedUnitPrice: number;
  estimatedTotal: number;
  requiredDate?: string;
  specification?: string;
  accountCode?: string;
  category?: string;
  urgency?: string;
  preferredVendor?: string;
  notes?: string;
}

interface BackendPR {
  id: string;
  prNumber: string;
  prDate: string;
  requiredByDate: string;
  status: string;
  priority: PRPriority;
  requesterId: string;
  requesterName: string;
  department?: string;
  costCenter?: string;
  project?: string;
  budgetCode?: string;
  items: BackendPRItem[];
  totalAmount: number | string;
  purpose: string;
  justification?: string;
  approvedBy?: string;
  approverName?: string;
  approvedAt?: string;
  approvalNotes?: string;
  rejectedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  infoRequested?: boolean;
  infoRequestMessage?: string;
  infoRequestedBy?: string;
  infoRequestedAt?: string;
  purchaseOrders?: { poId: string; poNumber: string; createdAt: string }[];
  customFields?: RequisitionDetails | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

const STATUS_FROM_BACKEND: Record<string, PRStatus> = {
  Draft: 'Draft',
  Submitted: 'Pending Approval',
  Approved: 'Approved',
  Rejected: 'Rejected',
  'Partially Ordered': 'Converted to PO',
  'Fully Ordered': 'Converted to PO',
  Cancelled: 'Cancelled',
};

const STATUS_TO_BACKEND: Record<PRStatus, string> = {
  Draft: 'Draft',
  'Pending Approval': 'Submitted',
  Approved: 'Approved',
  Rejected: 'Rejected',
  'Converted to PO': 'Fully Ordered',
  Cancelled: 'Cancelled',
};

const day = (v?: string | null): string => (v ? String(v).slice(0, 10) : '');

export function fromBackend(pr: BackendPR): PurchaseRequisition {
  const firstPo = pr.purchaseOrders?.[0];
  return {
    id: pr.id,
    prNumber: pr.prNumber,
    title: pr.purpose,
    description: pr.notes ?? undefined,
    requestedBy: pr.requesterId,
    requestedByName: pr.requesterName,
    department: pr.department ?? '',
    priority: pr.priority,
    status: STATUS_FROM_BACKEND[pr.status] ?? (pr.status as PRStatus),
    requestDate: day(pr.prDate),
    requiredDate: day(pr.requiredByDate),
    estimatedTotal: Number(pr.totalAmount) || 0,
    currency: companyCurrency(),
    items: (pr.items ?? []).map((it, i) => ({
      id: `${pr.id}-${it.lineNumber ?? i + 1}`,
      itemId: it.itemId,
      itemCode: it.itemCode,
      itemName: it.itemName,
      description: it.description || it.specification,
      quantity: Number(it.quantity) || 0,
      unit: it.uom,
      estimatedUnitPrice: Number(it.estimatedUnitPrice) || 0,
      estimatedTotalPrice: Number(it.estimatedTotal) || 0,
      requiredDate: day(it.requiredDate),
      specification: it.specification,
      category: it.category,
      urgency: it.urgency,
      suggestedVendorName: it.preferredVendor,
      notes: it.notes,
    })),
    justification: pr.justification ?? undefined,
    projectId: pr.project ?? undefined,
    projectName: pr.project ?? undefined,
    budgetCode: pr.budgetCode ?? undefined,
    costCenter: pr.costCenter ?? undefined,
    details: pr.customFields ?? {},
    approvedBy: pr.approvedBy ?? undefined,
    approvedByName: pr.approverName ?? undefined,
    approvedAt: pr.approvedAt ?? undefined,
    approvalNotes: pr.approvalNotes ?? undefined,
    rejectedBy: pr.rejectedBy ?? undefined,
    rejectedByName: pr.rejectedBy ?? undefined,
    rejectedAt: pr.rejectedAt ?? undefined,
    rejectionReason: pr.rejectionReason ?? undefined,
    infoRequested: !!pr.infoRequested,
    infoRequestMessage: pr.infoRequestMessage ?? undefined,
    infoRequestedBy: pr.infoRequestedBy ?? undefined,
    infoRequestedAt: pr.infoRequestedAt ?? undefined,
    convertedToPOId: firstPo?.poId,
    convertedToPONumber: firstPo?.poNumber,
    convertedAt: firstPo?.createdAt,
    purchaseOrders: pr.purchaseOrders ?? [],
    createdAt: pr.createdAt,
    updatedAt: pr.updatedAt,
  };
}

function toBackend(data: UpdatePurchaseRequisitionDto): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  if (data.title !== undefined) body.purpose = data.title;
  if (data.description !== undefined) body.notes = data.description;
  if (data.department !== undefined) body.department = data.department;
  if (data.priority !== undefined) body.priority = data.priority;
  if (data.requestDate) body.prDate = data.requestDate;
  if (data.requiredDate !== undefined) body.requiredByDate = data.requiredDate;
  if (data.justification !== undefined) body.justification = data.justification;
  if (data.projectId !== undefined) body.project = data.projectId;
  if (data.budgetCode !== undefined) body.budgetCode = data.budgetCode;
  if (data.costCenter !== undefined) body.costCenter = data.costCenter;
  if (data.requesterName) body.requesterName = data.requesterName;
  if (data.details !== undefined) body.customFields = data.details;
  if (data.items !== undefined) {
    body.items = data.items.map((it, i) => {
      const quantity = Number(it.quantity) || 0;
      const price = Number(it.estimatedUnitPrice) || 0;
      const code = it.itemCode || it.itemId;
      return {
        lineNumber: i + 1,
        itemId: it.itemId || code,
        itemCode: code,
        itemName: it.itemName || code,
        description: it.description ?? '',
        uom: it.uom || 'Nos',
        quantity,
        estimatedUnitPrice: price,
        estimatedTotal: Math.round(quantity * price * 100) / 100,
        requiredDate: it.requiredDate || data.requiredDate,
        specification: it.specification || undefined,
        category: it.category || undefined,
        urgency: it.urgency || undefined,
        preferredVendor: it.suggestedVendorName || undefined,
        notes: it.notes,
      };
    });
  }
  return body;
}

const BASE = '/procurement/purchase-requisitions';

// ==================== Service Class ====================

class PurchaseRequisitionService {
  async getAllRequisitions(filters?: PurchaseRequisitionFilters): Promise<{ data: PurchaseRequisition[]; total: number }> {
    const params: Record<string, string> = {};
    if (filters?.status) params.status = STATUS_TO_BACKEND[filters.status];
    if (filters?.priority) params.priority = filters.priority;
    if (filters?.department) params.department = filters.department;
    if (filters?.requestedBy) params.requesterId = filters.requestedBy;
    if (filters?.search) params.search = filters.search;
    const { data } = await apiClient.get<BackendPR[]>(BASE, { params });
    let rows = (Array.isArray(data) ? data : []).map(fromBackend);
    if (filters?.fromDate) rows = rows.filter((r) => r.requestDate >= filters.fromDate!);
    if (filters?.toDate) rows = rows.filter((r) => r.requestDate <= filters.toDate!);
    return { data: rows, total: rows.length };
  }

  async getRequisitionById(id: string): Promise<PurchaseRequisition> {
    const { data } = await apiClient.get<BackendPR>(`${BASE}/${id}`);
    return fromBackend(data);
  }

  async createRequisition(data: CreatePurchaseRequisitionDto): Promise<PurchaseRequisition> {
    const today = new Date().toISOString().slice(0, 10);
    const body = {
      prDate: today,
      prType: 'Standard',
      ...toBackend(data),
      purpose: data.title || 'Purchase requisition',
      requiredByDate: data.requiredDate || today,
    };
    const res = await apiClient.post<BackendPR>(BASE, body);
    return fromBackend(res.data);
  }

  async updateRequisition(id: string, data: UpdatePurchaseRequisitionDto): Promise<PurchaseRequisition> {
    const res = await apiClient.put<BackendPR>(`${BASE}/${id}`, toBackend(data));
    return fromBackend(res.data);
  }

  async deleteRequisition(id: string): Promise<void> {
    await apiClient.delete(`${BASE}/${id}`);
  }

  async submitRequisition(id: string): Promise<PurchaseRequisition> {
    const res = await apiClient.post<BackendPR>(`${BASE}/${id}/submit`, {});
    return fromBackend(res.data);
  }

  async approveRequisition(id: string, notes?: string): Promise<PurchaseRequisition> {
    const res = await apiClient.post<BackendPR>(`${BASE}/${id}/approve`, notes ? { notes } : {});
    return fromBackend(res.data);
  }

  async rejectRequisition(id: string, reason: string): Promise<PurchaseRequisition> {
    const res = await apiClient.post<BackendPR>(`${BASE}/${id}/reject`, { reason });
    return fromBackend(res.data);
  }

  async requestInfo(id: string, message: string): Promise<PurchaseRequisition> {
    const res = await apiClient.post<BackendPR>(`${BASE}/${id}/request-info`, { message });
    return fromBackend(res.data);
  }

  async cancelRequisition(id: string, reason?: string): Promise<PurchaseRequisition> {
    const res = await apiClient.post<BackendPR>(`${BASE}/${id}/cancel`, reason ? { reason } : {});
    return fromBackend(res.data);
  }

  /** Raise a draft PO from an approved requisition, for the chosen vendor. */
  async convertToPO(
    id: string,
    input: ConvertToPoInput,
  ): Promise<{ requisition: PurchaseRequisition; poId: string; poNumber: string }> {
    const res = await apiClient.post<{ requisition: BackendPR; poId: string; poNumber: string }>(
      `${BASE}/${id}/convert-to-po`,
      input,
    );
    return { requisition: fromBackend(res.data.requisition), poId: res.data.poId, poNumber: res.data.poNumber };
  }

  async getPendingApprovals(): Promise<PurchaseRequisition[]> {
    const { data } = await apiClient.get<BackendPR[]>(`${BASE}/pending-approvals`);
    return (data ?? []).map(fromBackend);
  }

  async getDepartmentSummary(): Promise<{ department: string; count: number; totalValue: number }[]> {
    const { data } = await apiClient.get<{ department: string; count: number; totalValue: number }[]>(
      `${BASE}/department-summary`,
    );
    return data ?? [];
  }
}

export const purchaseRequisitionService = new PurchaseRequisitionService();
