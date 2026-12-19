import { apiClient } from './api/client';

// ============================================================================
// TypeScript Interfaces
// ============================================================================

export enum WarehouseStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  MAINTENANCE = 'MAINTENANCE',
}

export enum WarehouseType {
  RAW_MATERIAL = 'RAW_MATERIAL',
  FINISHED_GOODS = 'FINISHED_GOODS',
  WIP = 'WIP',
  SPARE_PARTS = 'SPARE_PARTS',
  GENERAL = 'GENERAL',
  COLD_STORAGE = 'COLD_STORAGE',
}

export interface WarehouseLocation {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
  zone: string;
  aisle?: string;
  rack?: string;
  shelf?: string;
  bin?: string;
  capacity: number;
  usedCapacity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Warehouse {
  id: string;
  code: string;
  name: string;
  description?: string;
  type: WarehouseType;
  status: WarehouseStatus;
  address: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  totalCapacity: number;
  usedCapacity: number;
  capacityUom: string;
  isDefault: boolean;
  managerId?: string;
  managerName?: string;
  operatingHours?: {
    start: string;
    end: string;
    days: string[];
  };
  locations?: WarehouseLocation[];
  createdAt: string;
  updatedAt: string;
}

export interface WarehouseStockSummary {
  warehouseId: string;
  warehouseName: string;
  totalItems: number;
  totalValue: number;
  lowStockItems: number;
  outOfStockItems: number;
  topCategories: {
    category: string;
    itemCount: number;
    value: number;
  }[];
  recentMovements: {
    type: 'IN' | 'OUT' | 'TRANSFER';
    count: number;
    date: string;
  }[];
}

export interface CapacityUtilization {
  warehouseId: string;
  warehouseName: string;
  totalCapacity: number;
  usedCapacity: number;
  availableCapacity: number;
  utilizationPercentage: number;
  trend: 'INCREASING' | 'DECREASING' | 'STABLE';
}

export interface CreateWarehouseDto {
  code: string;
  name: string;
  description?: string;
  type: WarehouseType;
  address: {
    street: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
  };
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  totalCapacity: number;
  capacityUom: string;
  isDefault?: boolean;
  managerId?: string;
  operatingHours?: {
    start: string;
    end: string;
    days: string[];
  };
}

export interface UpdateWarehouseDto extends Partial<CreateWarehouseDto> { }

export interface WarehouseFilters {
  status?: WarehouseStatus;
  type?: WarehouseType;
  search?: string;
  city?: string;
  managerId?: string;
}

class WarehouseService {
  private async simulateDelay(ms: number = 300): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get all warehouses with optional filters
   */
  async getAllWarehouses(filters?: WarehouseFilters & { companyId?: string }): Promise<Warehouse[]> {

    const params = new URLSearchParams();
  if(filters?.status) params.append('status', filters.status);
  if(filters?.type) params.append('type', filters.type);
  if(filters?.search) params.append('search', filters.search);
  if(filters?.city) params.append('city', filters.city);
  if(filters?.managerId) params.append('managerId', filters.managerId);
  if(filters?.companyId) params.append('companyId', filters.companyId);

  const response = await apiClient.get<Warehouse[]>(`/api/v1/common-masters/warehouses?${params.toString()}`);
  return response.data || [];
}

  /**
   * Get warehouse by ID
   */
  async getWarehouseById(id: string): Promise<Warehouse>  {

    const response = await apiClient.get<Warehouse>(`/inventory/warehouses/${id}`);
  return response.data;
}

  /**
   * Get all active warehouses
   */
  async getActiveWarehouses(): Promise<Warehouse[]>  {

    const response = await apiClient.get<Warehouse[]>('/inventory/warehouses/active');
  return response.data || [];
}

  /**
   * Get capacity utilization for all warehouses
   */
  async getCapacityUtilization(): Promise<CapacityUtilization[]>  {

    const response = await apiClient.get<CapacityUtilization[]>('/inventory/warehouses/capacity-utilization');
  return response.data || [];
}

  /**
   * Get locations for a specific warehouse
   */
  async getWarehouseLocations(warehouseId: string): Promise<WarehouseLocation[]>  {

    const response = await apiClient.get<WarehouseLocation[]>(`/inventory/warehouses/${warehouseId}/locations`);
  return response.data || [];
}

  /**
   * Get stock summary for a specific warehouse
   */
  async getWarehouseStockSummary(warehouseId: string): Promise<WarehouseStockSummary>  {

    const response = await apiClient.get<WarehouseStockSummary>(`/inventory/warehouses/${warehouseId}/stock-summary`);
  return response.data;
}

  /**
   * Create a new warehouse
   */
  async createWarehouse(data: CreateWarehouseDto): Promise<Warehouse>  {

    const response = await apiClient.post<Warehouse>('/inventory/warehouses', data);
  return response.data;
}

  /**
   * Update an existing warehouse
   */
  async updateWarehouse(id: string, data: UpdateWarehouseDto): Promise<Warehouse>  {

    const response = await apiClient.put<Warehouse>(`/inventory/warehouses/${id}`, data);
  return response.data;
}

  /**
   * Activate a warehouse
   */
  async activateWarehouse(id: string): Promise<Warehouse>  {

    const response = await apiClient.post<Warehouse>(`/inventory/warehouses/${id}/activate`, {});
  return response.data;
}

  /**
   * Deactivate a warehouse
   */
  async deactivateWarehouse(id: string): Promise<Warehouse>  {

    const response = await apiClient.post<Warehouse>(`/inventory/warehouses/${id}/deactivate`, {});
  return response.data;
}
}

export const warehouseService = new WarehouseService();
