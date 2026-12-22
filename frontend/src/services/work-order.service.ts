import { apiClient } from './api/client';

// ============================================================================
// INTERFACES
// ============================================================================

export type WorkOrderStatus =
  | 'Draft'
  | 'Planned'
  | 'Released'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled';

export type WorkOrderPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface WorkOrderOperation {
  id: string;
  operationNumber: number;
  operationName: string;
  workCenterId: string;
  workCenterName: string;
  setupTime: number; // minutes
  runTime: number; // minutes per unit
  laborCost: number;
  overheadCost: number;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Skipped';
  startedAt?: string;
  completedAt?: string;
  operatorId?: string;
  operatorName?: string;
}

export interface WorkOrderMaterial {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  requiredQuantity: number;
  issuedQuantity: number;
  uom: string;
  warehouseId: string;
  warehouseName: string;
  status: 'Pending' | 'Partial' | 'Issued';
}

export interface WorkOrder {
  id: string;
  workOrderNumber: string;
  productId: string;
  productCode: string;
  productName: string;
  bomId?: string;
  bomCode?: string;
  plannedQuantity: number;
  completedQuantity: number;
  scrapQuantity: number;
  uom: string;
  priority: WorkOrderPriority;
  status: WorkOrderStatus;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  scheduledWorkCenterId?: string;
  scheduledWorkCenterName?: string;
  salesOrderId?: string;
  salesOrderNumber?: string;
  customerId?: string;
  customerName?: string;
  notes?: string;
  operations: WorkOrderOperation[];
  materials: WorkOrderMaterial[];
  estimatedCost: number;
  actualCost: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  releasedBy?: string;
  releasedAt?: string;
  completedBy?: string;
  completedAt?: string;
}

export interface CreateWorkOrderDto {
  productId: string;
  bomId?: string;
  plannedQuantity: number;
  priority: WorkOrderPriority;
  plannedStartDate: string;
  plannedEndDate: string;
  scheduledWorkCenterId?: string;
  salesOrderId?: string;
  notes?: string;
}

export interface UpdateWorkOrderDto extends Partial<CreateWorkOrderDto> {
  status?: WorkOrderStatus;
}

export interface WorkOrderFilters {
  status?: WorkOrderStatus;
  priority?: WorkOrderPriority;
  productId?: string;
  workCenterId?: string;
  fromDate?: string;
  toDate?: string;
  salesOrderId?: string;
  productionPlanId?: string;
  search?: string;
}

// ============================================================================
// SERVICE
// ============================================================================

/** A work order as GET /production/work-order returns it. */
interface ApiWorkOrder {
  id: string;
  workOrderNumber: string;
  status: string;
  priority: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  uom: string;
  plannedQuantity: number | string;
  producedQuantity: number | string;
  scrapQuantity: number | string;
  bomId?: string | null;
  bomCode?: string | null;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string | null;
  actualEndDate?: string | null;
  workCenterId?: string | null;
  workCenterCode?: string | null;
  customerId?: string | null;
  customerName?: string | null;
  salesOrderId?: string | null;
  salesOrderNumber?: string | null;
  notes?: string | null;
  estimatedTotalCost?: number | string;
  actualTotalCost?: number | string;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const opt = <T,>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);

/** The backend's 'Normal' and 'Urgent' priorities map onto this screen model's scale. */
const toPriority = (p: string): WorkOrderPriority =>
  p === 'Normal' ? 'Medium' : p === 'Urgent' ? 'High' : (p as WorkOrderPriority);

/** Submitted and Closed have no state of their own on these screens. */
const toStatus = (s: string): WorkOrderStatus =>
  s === 'Submitted' ? 'Planned' : s === 'Closed' ? 'Completed' : (s as WorkOrderStatus);

const toApiStatus = (s: WorkOrderStatus) => (s === 'Planned' ? 'Submitted' : s);

export function mapApiWorkOrder(wo: ApiWorkOrder): WorkOrder {
  return {
    id: wo.id,
    workOrderNumber: wo.workOrderNumber,
    productId: wo.itemId,
    productCode: wo.itemCode,
    productName: wo.itemName,
    bomId: opt(wo.bomId),
    bomCode: opt(wo.bomCode),
    plannedQuantity: num(wo.plannedQuantity),
    completedQuantity: num(wo.producedQuantity),
    scrapQuantity: num(wo.scrapQuantity),
    uom: wo.uom,
    priority: toPriority(wo.priority),
    status: toStatus(wo.status),
    plannedStartDate: wo.plannedStartDate,
    plannedEndDate: wo.plannedEndDate,
    actualStartDate: opt(wo.actualStartDate),
    actualEndDate: opt(wo.actualEndDate),
    scheduledWorkCenterId: opt(wo.workCenterId),
    scheduledWorkCenterName: opt(wo.workCenterCode),
    salesOrderId: opt(wo.salesOrderId),
    salesOrderNumber: opt(wo.salesOrderNumber),
    customerId: opt(wo.customerId),
    customerName: opt(wo.customerName),
    notes: opt(wo.notes),
    operations: [],
    materials: [],
    estimatedCost: num(wo.estimatedTotalCost),
    actualCost: num(wo.actualTotalCost),
    createdBy: wo.createdBy ?? '',
    createdAt: wo.createdAt,
    updatedAt: wo.updatedAt,
  };
}

class WorkOrderService {
  /**
   * GET /production/work-order. The API filters by status, item and work
   * centre; the other filters apply to what it returns.
   */
  async getAllWorkOrders(filters: WorkOrderFilters = {}): Promise<WorkOrder[]> {
    const params = new URLSearchParams();
    if (filters.status) params.append('status', toApiStatus(filters.status));
    if (filters.productId) params.append('itemId', filters.productId);
    if (filters.workCenterId) params.append('workCenterId', filters.workCenterId);
    if (filters.productionPlanId) params.append('productionPlanId', filters.productionPlanId);
    const qs = params.toString();
    const response = await apiClient.get<ApiWorkOrder[]>(`/production/work-order${qs ? `?${qs}` : ''}`);
    let orders = (response.data ?? []).map(mapApiWorkOrder);

    if (filters.priority) orders = orders.filter((wo) => wo.priority === filters.priority);
    if (filters.salesOrderId) orders = orders.filter((wo) => wo.salesOrderId === filters.salesOrderId);
    if (filters.fromDate) orders = orders.filter((wo) => wo.plannedStartDate >= filters.fromDate!);
    if (filters.toDate) orders = orders.filter((wo) => wo.plannedEndDate <= filters.toDate!);
    if (filters.search) {
      const q = (filters.search ?? '').toLowerCase();
      orders = orders.filter(
        (wo) =>
          (wo.workOrderNumber ?? '').toLowerCase().includes(q) ||
          (wo.productName ?? '').toLowerCase().includes(q) ||
          (wo.productCode ?? '').toLowerCase().includes(q) ||
          wo.customerName?.toLowerCase().includes(q),
      );
    }
    return orders;
  }

  /** GET /production/work-order/:id */
  async getWorkOrderById(id: string): Promise<WorkOrder> {
    const response = await apiClient.get<ApiWorkOrder>(`/production/work-order/${id}`);
    return mapApiWorkOrder(response.data);
  }

  /**
   * Persist material/routing (and other) edits for a work order.
   * PUT /production/work-order/:id accepts routingId, materialsIssued,
   * operations, materials, etc.
   */
  async saveWorkOrderEdits(id: string, data: Record<string, unknown>): Promise<WorkOrder> {
    const response = await apiClient.put<WorkOrder>(`/production/work-order/${id}`, data);
    return response.data;
  }
}

export const workOrderService = new WorkOrderService();
