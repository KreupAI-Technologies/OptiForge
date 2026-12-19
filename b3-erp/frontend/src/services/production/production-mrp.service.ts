import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type MRPRunStatus = 'pending' | 'running' | 'completed' | 'failed';
export type PlannedOrderStatus = 'planned' | 'firmed' | 'released' | 'cancelled';
export type PlannedOrderType = 'purchase' | 'production' | 'transfer';
export type ShortageStatus = 'open' | 'resolved' | 'escalated';
export type ShortageSeverity = 'critical' | 'high' | 'medium' | 'low';

export interface MRPRun {
  id: string;
  companyId: string;
  runNumber: string;
  runType: 'full' | 'net_change' | 'selective';
  status: MRPRunStatus;
  runStartedAt?: string;
  runCompletedAt?: string;
  parameters: {
    planningHorizon: number;
    regenerationType: string;
    includeSafetyStock: boolean;
    includeOpenOrders: boolean;
    planItems?: string[];
  };
  summary?: {
    itemsProcessed: number;
    plannedOrdersCreated: number;
    shortagesIdentified: number;
    rescheduleMessages: number;
    errors: number;
  };
  messages?: {
    type: 'action' | 'warning' | 'exception';
    itemId: string;
    message: string;
    suggestedAction: string;
    priority: 'high' | 'medium' | 'low';
  }[];
  createdBy: string;
  createdAt: string;
}

export interface PlannedOrder {
  id: string;
  companyId: string;
  orderNumber: string;
  orderType: PlannedOrderType;
  status: PlannedOrderStatus;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom: string;
  plannedStartDate: string;
  plannedEndDate: string;
  requiredDate: string;
  mrpRunId?: string;
  demandSource?: {
    type: 'sales_order' | 'forecast' | 'safety_stock' | 'work_order';
    sourceId: string;
    sourceNumber: string;
  };
  supplier?: {
    supplierId: string;
    supplierName: string;
    leadTimeDays: number;
  };
  workCenter?: {
    workCenterId: string;
    workCenterName: string;
  };
  releasedOrderId?: string;
  firmedBy?: string;
  firmedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShortageRecord {
  id: string;
  companyId: string;
  shortageNumber: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  requiredQuantity: number;
  availableQuantity: number;
  shortageQuantity: number;
  uom: string;
  requiredDate: string;
  status: ShortageStatus;
  severity: ShortageSeverity;
  demandSource: {
    type: string;
    sourceId: string;
    sourceNumber: string;
  };
  impactedOrders?: {
    orderId: string;
    orderNumber: string;
    orderType: string;
    impactLevel: 'direct' | 'indirect';
  }[];
  resolutionOptions?: {
    option: string;
    description: string;
    cost: number;
    leadTime: number;
    isRecommended: boolean;
  }[];
  selectedResolution?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  createdBy: string;
  createdAt: string;
}

// ==================== Service Class ====================

class ProductionMRPService {
  private baseUrl = '/production';

  // MRP Runs
  async executeMRPRun(data: {
    runType: 'full' | 'net_change' | 'selective';
    parameters: Partial<MRPRun['parameters']>;
  }): Promise<MRPRun> {
    const response = await apiClient.post<MRPRun>(`${this.baseUrl}/mrp-runs`, data);
    return response.data;
  }

  async findAllMRPRuns(filters?: { status?: MRPRunStatus }): Promise<MRPRun[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    const response = await apiClient.get<MRPRun[]>(`${this.baseUrl}/mrp-runs?${params.toString()}`);
    return response.data;
  }

  async findMRPRunById(id: string): Promise<MRPRun> {
    const response = await apiClient.get<MRPRun>(`${this.baseUrl}/mrp-runs/${id}`);
    return response.data;
  }

  // Planned Orders
  async findAllPlannedOrders(filters?: {
    status?: PlannedOrderStatus;
    orderType?: PlannedOrderType;
    itemId?: string;
  }): Promise<PlannedOrder[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.orderType) params.append('orderType', filters.orderType);
    if (filters?.itemId) params.append('itemId', filters.itemId);
    const response = await apiClient.get<PlannedOrder[]>(`${this.baseUrl}/planned-orders?${params.toString()}`);
    return response.data;
  }

  async findPlannedOrderById(id: string): Promise<PlannedOrder> {
    const response = await apiClient.get<PlannedOrder>(`${this.baseUrl}/planned-orders/${id}`);
    return response.data;
  }

  async firmPlannedOrder(id: string, firmedBy: string): Promise<PlannedOrder> {
    const response = await apiClient.post<PlannedOrder>(`${this.baseUrl}/planned-orders/${id}/firm`, { firmedBy });
    return response.data;
  }

  async releasePlannedOrder(id: string, releasedOrderId: string): Promise<PlannedOrder> {
    const response = await apiClient.post<PlannedOrder>(`${this.baseUrl}/planned-orders/${id}/release`, { releasedOrderId });
    return response.data;
  }

  // Shortage Records
  async findAllShortages(filters?: { status?: ShortageStatus; severity?: ShortageSeverity }): Promise<ShortageRecord[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.severity) params.append('severity', filters.severity);
    const response = await apiClient.get<ShortageRecord[]>(`${this.baseUrl}/shortage-records?${params.toString()}`);
    return response.data;
  }

  async resolveShortage(id: string, resolution: string, resolvedBy: string): Promise<ShortageRecord> {
    const response = await apiClient.post<ShortageRecord>(`${this.baseUrl}/shortage-records/${id}/resolve`, { resolution, resolvedBy });
    return response.data;
  }

  async escalateShortage(id: string): Promise<ShortageRecord> {
    const response = await apiClient.post<ShortageRecord>(`${this.baseUrl}/shortage-records/${id}/escalate`, {});
    return response.data;
  }
}

export const productionMRPService = new ProductionMRPService();
