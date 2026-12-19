/**
 * Asset Service
 * Handles all asset-related API operations for the After-Sales module
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export type AssetStatus = 'active' | 'inactive' | 'under_maintenance' | 'retired' | 'sold' | 'disposed';
export type AssetCondition = 'excellent' | 'good' | 'fair' | 'poor' | 'non_operational';
export type AssetType = 'equipment' | 'appliance' | 'machinery' | 'furniture' | 'vehicle' | 'electronic';
export type MaintenanceFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'as_needed';

export interface AssetLocation {
  site: string;
  building?: string;
  floor?: string;
  room?: string;
  address: string;
  city: string;
  state: string;
  country: string;
}

export interface AssetMaintenanceSchedule {
  frequency: MaintenanceFrequency;
  lastMaintenanceDate?: string;
  nextMaintenanceDate?: string;
  maintenanceProvider?: string;
  estimatedCost?: number;
}

export interface AssetWarrantyInfo {
  warrantyId?: string;
  warrantyNumber?: string;
  isUnderWarranty: boolean;
  warrantyStartDate?: string;
  warrantyEndDate?: string;
  warrantyType?: string;
  coverage?: string;
}

export interface Asset {
  id: string;
  assetCode: string;
  name: string;
  description: string;
  type: AssetType;
  status: AssetStatus;
  condition: AssetCondition;
  serialNumber?: string;
  modelNumber?: string;
  manufacturer: string;
  customerId: string;
  customerName: string;
  purchaseDate: string;
  purchasePrice: number;
  currentValue: number;
  depreciationRate: number;
  location: AssetLocation;
  maintenanceSchedule: AssetMaintenanceSchedule;
  warrantyInfo: AssetWarrantyInfo;
  specifications?: Record<string, string>;
  documents?: string[];
  tags?: string[];
  notes?: string;
  installedDate?: string;
  installedBy?: string;
  lastServiceDate?: string;
  totalServiceCost: number;
  serviceCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAssetDto {
  name: string;
  description: string;
  type: AssetType;
  serialNumber?: string;
  modelNumber?: string;
  manufacturer: string;
  customerId: string;
  customerName: string;
  purchaseDate: string;
  purchasePrice: number;
  depreciationRate?: number;
  location: AssetLocation;
  maintenanceSchedule?: Partial<AssetMaintenanceSchedule>;
  warrantyInfo?: Partial<AssetWarrantyInfo>;
  specifications?: Record<string, string>;
  tags?: string[];
  notes?: string;
  installedDate?: string;
  installedBy?: string;
}

export interface UpdateAssetDto extends Partial<CreateAssetDto> {
  status?: AssetStatus;
  condition?: AssetCondition;
  currentValue?: number;
}

export interface AssetFilters {
  type?: AssetType;
  status?: AssetStatus;
  condition?: AssetCondition;
  customerId?: string;
  manufacturer?: string;
  isUnderWarranty?: boolean;
  maintenanceDue?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

// ============================================================================
// Asset Service Class
// ============================================================================

export class AssetService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get all assets with optional filters
   */
  static async getAllAssets(filters?: AssetFilters): Promise<Asset[]> {

    const queryParams = new URLSearchParams();
    if (filters?.type) queryParams.set('type', filters.type);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.condition) queryParams.set('condition', filters.condition);
    if (filters?.customerId) queryParams.set('customerId', filters.customerId);
    if (filters?.manufacturer) queryParams.set('manufacturer', filters.manufacturer);
    if (filters?.isUnderWarranty !== undefined) queryParams.set('isUnderWarranty', filters.isUnderWarranty.toString());
    if (filters?.maintenanceDue) queryParams.set('maintenanceDue', 'true');
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<Asset[]>(`/after-sales/assets?${queryParams.toString()}`);
  }

  /**
   * Get asset by ID
   */
  static async getAssetById(id: string): Promise<Asset> {
    return this.request<Asset>(`/after-sales/assets/${id}`);
  }

  /**
   * Get asset by code
   */
  static async getAssetByCode(code: string): Promise<Asset> {
    return this.request<Asset>(`/after-sales/assets/code/${code}`);
  }

  /**
   * Get assets by customer ID
   */
  static async getAssetsByCustomer(customerId: string): Promise<Asset[]> {
    return this.request<Asset[]>(`/after-sales/assets/customer/${customerId}`);
  }

  /**
   * Create a new asset
   */
  static async createAsset(data: CreateAssetDto): Promise<Asset> {
    return this.request<Asset>('/after-sales/assets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing asset
   */
  static async updateAsset(id: string, data: UpdateAssetDto): Promise<Asset> {
    return this.request<Asset>(`/after-sales/assets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete an asset
   */
  static async deleteAsset(id: string): Promise<void> {
    await this.request<void>(`/after-sales/assets/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get asset service history
   */
  static async getServiceHistory(assetId: string): Promise<Array<{
    serviceId: string;
    serviceDate: string;
    serviceType: string;
    description: string;
    cost: number;
    technician: string;
  }>> {
    return this.request<Array<{
      serviceId: string;
      serviceDate: string;
      serviceType: string;
      description: string;
      cost: number;
      technician: string;
    }>>(`/after-sales/assets/${assetId}/service-history`);
  }

  /**
   * Get asset statistics
   */
  static async getStatistics(): Promise<{
    totalAssets: number;
    activeAssets: number;
    assetsUnderMaintenance: number;
    retiredAssets: number;
    totalValue: number;
    totalServiceCost: number;
    assetsUnderWarranty: number;
    maintenanceDueCount: number;
    assetsByType: Record<string, number>;
    assetsByStatus: Record<string, number>;
    assetsByCondition: Record<string, number>;
  }> {

    return this.request<{
      totalAssets: number;
      activeAssets: number;
      assetsUnderMaintenance: number;
      retiredAssets: number;
      totalValue: number;
      totalServiceCost: number;
      assetsUnderWarranty: number;
      maintenanceDueCount: number;
      assetsByType: Record<string, number>;
      assetsByStatus: Record<string, number>;
      assetsByCondition: Record<string, number>;
    }>('/after-sales/assets/statistics');
  }
}

// Export singleton instance
export const assetService = AssetService;
