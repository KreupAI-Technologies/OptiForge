import { apiClient } from './api/client';

// ============================================================================
// TypeScript Interfaces
// ============================================================================

/** Values stored by the backend (core_warehouses). */
export enum WarehouseStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
  MAINTENANCE = 'Under Maintenance',
  CLOSED = 'Closed',
}

export enum WarehouseType {
  MAIN = 'Main Warehouse',
  BRANCH = 'Branch Warehouse',
  TRANSIT = 'Transit Warehouse',
  VENDOR = 'Vendor Managed',
  CUSTOMER = 'Customer Location',
  QUARANTINE = 'Quarantine',
  SCRAP = 'Scrap Yard',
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
  facilities?: string[];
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
  availableCapacity: number;
  /** Recorded utilisation, percent. */
  utilizationPercentage: number;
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
  managerName?: string;
  status?: WarehouseStatus;
  /** Loading dock, cold storage, forklift and so on. */
  facilities?: string[];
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

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** API row (warehouseCode, warehouseName, addressLine1, storageCapacity...) to the screen model. */
export function toWarehouse(raw: any): Warehouse {
  const total = num(raw?.storageCapacity);
  return {
    id: raw?.id,
    code: raw?.warehouseCode ?? '',
    name: raw?.warehouseName ?? '',
    description: raw?.description ?? undefined,
    type: raw?.warehouseType,
    status: raw?.status,
    address: {
      street: [raw?.addressLine1, raw?.addressLine2].filter(Boolean).join(', '),
      city: raw?.city ?? '',
      state: raw?.state ?? '',
      country: raw?.country ?? '',
      postalCode: raw?.postalCode ?? '',
    },
    contactPerson: raw?.contactPerson ?? undefined,
    contactPhone: raw?.phone ?? undefined,
    contactEmail: raw?.email ?? undefined,
    totalCapacity: total,
    usedCapacity: Math.round(total * num(raw?.currentUtilization)) / 100,
    capacityUom: raw?.capacityUnit ?? '',
    isDefault: false,
    managerId: raw?.managerId ?? undefined,
    managerName: raw?.managerName ?? undefined,
    facilities: Array.isArray(raw?.facilities) ? raw.facilities : [],
    createdAt: raw?.createdAt ? String(raw.createdAt) : '',
    updatedAt: raw?.updatedAt ? String(raw.updatedAt) : '',
  };
}

/** Screen model to the warehouse API body. */
function toWarehouseApi(data: UpdateWarehouseDto): Record<string, unknown> {
  const body: Record<string, unknown> = {
    warehouseCode: data.code,
    warehouseName: data.name,
    warehouseType: data.type,
    description: data.description,
    addressLine1: data.address?.street,
    city: data.address?.city,
    state: data.address?.state,
    country: data.address?.country,
    postalCode: data.address?.postalCode,
    contactPerson: data.contactPerson,
    phone: data.contactPhone,
    email: data.contactEmail,
    storageCapacity: data.totalCapacity,
    capacityUnit: data.capacityUom,
    managerId: data.managerId,
    managerName: data.managerName,
    status: data.status,
    facilities: data.facilities,
  };
  for (const k of Object.keys(body)) if (body[k] === undefined || body[k] === '') delete body[k];
  return body;
}

class WarehouseService {
  /**
   * Get all warehouses with optional filters
   */
  async getAllWarehouses(filters?: WarehouseFilters): Promise<Warehouse[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.type) params.append('type', filters.type);
    const response = await apiClient.get<any[]>(`/inventory/warehouses?${params.toString()}`);
    let rows = (Array.isArray(response.data) ? response.data : []).map(toWarehouse);
    const q = filters?.search?.trim().toLowerCase();
    if (q) rows = rows.filter((w) => `${w.code} ${w.name} ${w.address.city}`.toLowerCase().includes(q));
    if (filters?.city) rows = rows.filter((w) => w.address.city === filters.city);
    if (filters?.managerId) rows = rows.filter((w) => w.managerId === filters.managerId);
    return rows;
  }

  /**
   * Get warehouse by ID
   */
  async getWarehouseById(id: string): Promise<Warehouse>  {

    const response = await apiClient.get<any>(`/inventory/warehouses/${id}`);
    return toWarehouse(response.data);
}

  /**
   * Get all active warehouses
   */
  async getActiveWarehouses(): Promise<Warehouse[]>  {

    const response = await apiClient.get<any[]>('/inventory/warehouses/active');
    return (Array.isArray(response.data) ? response.data : []).map(toWarehouse);
}

  /**
   * Get capacity utilization for all warehouses
   */
  async getCapacityUtilization(): Promise<CapacityUtilization[]>  {

    const response = await apiClient.get<any[]>('/inventory/warehouses/capacity-utilization');
    return (Array.isArray(response.data) ? response.data : []).map((c) => ({
      warehouseId: c.warehouseId,
      warehouseName: c.warehouseName ?? '',
      totalCapacity: num(c.totalCapacity),
      availableCapacity: num(c.availableCapacity),
      utilizationPercentage: num(c.currentUtilization),
    }));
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

    const response = await apiClient.post<any>('/inventory/warehouses', toWarehouseApi(data));
    return toWarehouse(response.data);
}

  /**
   * Update an existing warehouse
   */
  async updateWarehouse(id: string, data: UpdateWarehouseDto): Promise<Warehouse>  {

    const response = await apiClient.put<any>(`/inventory/warehouses/${id}`, toWarehouseApi(data));
    return toWarehouse(response.data);
}

  /**
   * Activate a warehouse
   */
  async activateWarehouse(id: string): Promise<Warehouse>  {

    const response = await apiClient.post<any>(`/inventory/warehouses/${id}/activate`, {});
    return toWarehouse(response.data);
}

  /**
   * Deactivate a warehouse
   */
  async deactivateWarehouse(id: string): Promise<Warehouse>  {

    const response = await apiClient.post<any>(`/inventory/warehouses/${id}/deactivate`, {});
    return toWarehouse(response.data);
}
}

export const warehouseService = new WarehouseService();
