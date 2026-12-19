import { apiClient } from './api/client';

// ============================================================================
// TypeScript Interfaces
// ============================================================================

export enum TransferStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  DISPATCHED = 'DISPATCHED',
  IN_TRANSIT = 'IN_TRANSIT',
  RECEIVED = 'RECEIVED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum TransferType {
  INTER_WAREHOUSE = 'INTER_WAREHOUSE',
  INTRA_WAREHOUSE = 'INTRA_WAREHOUSE',
  PRODUCTION_ISSUE = 'PRODUCTION_ISSUE',
  PRODUCTION_RETURN = 'PRODUCTION_RETURN',
}

export enum TransferPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export interface TransferItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  requestedQuantity: number;
  dispatchedQuantity?: number;
  receivedQuantity?: number;
  uom: string;
  unitCost: number;
  totalCost: number;
  batchNumber?: string;
  serialNumbers?: string[];
  sourceLocationId?: string;
  sourceLocationName?: string;
  targetLocationId?: string;
  targetLocationName?: string;
  remarks?: string;
  receivedCondition?: 'GOOD' | 'DAMAGED' | 'PARTIAL';
}

export interface StockTransfer {
  id: string;
  transferNumber: string;
  transferType: TransferType;
  status: TransferStatus;
  priority: TransferPriority;
  sourceWarehouseId: string;
  sourceWarehouseName: string;
  targetWarehouseId: string;
  targetWarehouseName: string;
  requestDate: string;
  requiredDate?: string;
  dispatchDate?: string;
  expectedArrivalDate?: string;
  actualArrivalDate?: string;
  referenceType?: string;
  referenceNumber?: string;
  referenceId?: string;
  items: TransferItem[];
  totalItems: number;
  totalRequestedQuantity: number;
  totalDispatchedQuantity?: number;
  totalReceivedQuantity?: number;
  totalValue: number;
  shippingMethod?: string;
  trackingNumber?: string;
  vehicleNumber?: string;
  driverName?: string;
  driverContact?: string;
  remarks?: string;
  attachments?: string[];
  requestedBy: string;
  requestedByName: string;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  dispatchedBy?: string;
  dispatchedByName?: string;
  dispatchedAt?: string;
  receivedBy?: string;
  receivedByName?: string;
  receivedAt?: string;
  rejectedBy?: string;
  rejectedByName?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTransferDto {
  transferType: TransferType;
  priority?: TransferPriority;
  sourceWarehouseId: string;
  targetWarehouseId: string;
  requiredDate?: string;
  referenceType?: string;
  referenceNumber?: string;
  referenceId?: string;
  items: {
    itemId: string;
    requestedQuantity: number;
    batchNumber?: string;
    serialNumbers?: string[];
    sourceLocationId?: string;
    targetLocationId?: string;
    remarks?: string;
  }[];
  shippingMethod?: string;
  remarks?: string;
}

export interface DispatchTransferDto {
  items: {
    itemId: string;
    dispatchedQuantity: number;
    batchNumber?: string;
    serialNumbers?: string[];
  }[];
  vehicleNumber?: string;
  driverName?: string;
  driverContact?: string;
  trackingNumber?: string;
  expectedArrivalDate?: string;
  remarks?: string;
}

export interface ReceiveTransferDto {
  items: {
    itemId: string;
    receivedQuantity: number;
    receivedCondition: 'GOOD' | 'DAMAGED' | 'PARTIAL';
    targetLocationId?: string;
    remarks?: string;
  }[];
  remarks?: string;
}

export interface TransferFilters {
  transferType?: TransferType;
  status?: TransferStatus;
  priority?: TransferPriority;
  sourceWarehouseId?: string;
  targetWarehouseId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

// ============================================================================
// Stock Transfer Service
// ============================================================================

class StockTransferService {
  private simulateDelay(ms: number = 300): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get all stock transfers with optional filters
   */
  async getAllTransfers(filters?: TransferFilters): Promise<StockTransfer[]> {

    const params = new URLSearchParams();
    if (filters?.transferType) params.append('transferType', filters.transferType);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.priority) params.append('priority', filters.priority);
    if (filters?.sourceWarehouseId) params.append('sourceWarehouseId', filters.sourceWarehouseId);
    if (filters?.targetWarehouseId) params.append('targetWarehouseId', filters.targetWarehouseId);
    if (filters?.fromDate) params.append('fromDate', filters.fromDate);
    if (filters?.toDate) params.append('toDate', filters.toDate);
    if (filters?.search) params.append('search', filters.search);

    const response = await apiClient.get<StockTransfer[]>(`/inventory/stock-transfers?${params.toString()}`);
    return response.data || [];
  }

  /**
   * Get transfer by ID
   */
  async getTransferById(id: string): Promise<StockTransfer> {

    const response = await apiClient.get<StockTransfer>(`/inventory/stock-transfers/${id}`);
    return response.data;
  }

  /**
   * Get transfers that are in transit
   */
  async getInTransit(): Promise<StockTransfer[]> {

    const response = await apiClient.get<StockTransfer[]>('/inventory/stock-transfers/in-transit');
    return response.data || [];
  }

  /**
   * Create a new stock transfer
   */
  async createTransfer(data: CreateTransferDto): Promise<StockTransfer> {

    const response = await apiClient.post<StockTransfer>('/inventory/stock-transfers', data);
    return response.data;
  }

  /**
   * Submit transfer for approval
   */
  async submitTransfer(id: string): Promise<StockTransfer> {

    const response = await apiClient.post<StockTransfer>(`/inventory/stock-transfers/${id}/submit`, {});
    return response.data;
  }

  /**
   * Approve transfer
   */
  async approveTransfer(id: string): Promise<StockTransfer> {

    const response = await apiClient.post<StockTransfer>(`/inventory/stock-transfers/${id}/approve`, {});
    return response.data;
  }

  /**
   * Reject transfer
   */
  async rejectTransfer(id: string, rejectionReason?: string): Promise<StockTransfer> {

    const response = await apiClient.post<StockTransfer>(
      `/inventory/stock-transfers/${id}/reject`,
      { rejectionReason }
    );
    return response.data;
  }

  /**
   * Delete transfer
   */
  async deleteTransfer(id: string): Promise<void> {

    await apiClient.delete(`/inventory/stock-transfers/${id}`);
  }

  /**
   * Dispatch transfer
   */
  async dispatchTransfer(id: string, data?: DispatchTransferDto): Promise<StockTransfer> {

    const response = await apiClient.post<StockTransfer>(`/inventory/stock-transfers/${id}/dispatch`, data || {});
    return response.data;
  }

  /**
   * Receive transfer
   */
  async receiveTransfer(id: string, data?: ReceiveTransferDto): Promise<StockTransfer> {

    const response = await apiClient.post<StockTransfer>(`/inventory/stock-transfers/${id}/receive`, data || {});
    return response.data;
  }
}

export const stockTransferService = new StockTransferService();
