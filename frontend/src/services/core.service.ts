import { sessionFetch } from '@/lib/session';
import { apiClient } from './api/client';

// ============================================================================
// Configuration
// ============================================================================

// ============================================================================
// TypeScript Interfaces
// ============================================================================

// UOM (Unit of Measure) Types
export enum UOMStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export interface UOM {
  id: string;
  code: string;
  name: string;
  symbol: string;
  description?: string;
  baseUnit?: string;
  conversionFactor?: number;
  category?: string;
  status: UOMStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateUOMDto {
  code: string;
  name: string;
  symbol: string;
  description?: string;
  baseUnit?: string;
  conversionFactor?: number;
  category?: string;
  status?: UOMStatus;
}

export interface UpdateUOMDto extends Partial<CreateUOMDto> { }

// Category Types
export enum CategoryStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export interface Category {
  id: string;
  code: string;
  name: string;
  description?: string;
  parentId?: string;
  parent?: Category;
  children?: Category[];
  icon?: string;
  color?: string;
  sortOrder: number;
  status: CategoryStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCategoryDto {
  code: string;
  name: string;
  description?: string;
  parentId?: string;
  icon?: string;
  color?: string;
  sortOrder?: number;
  status?: CategoryStatus;
}

export interface UpdateCategoryDto extends Partial<CreateCategoryDto> { }

// Customer Types
export enum CustomerStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  BLOCKED = 'BLOCKED',
}

export enum CustomerType {
  INDIVIDUAL = 'INDIVIDUAL',
  BUSINESS = 'BUSINESS',
  GOVERNMENT = 'GOVERNMENT',
}

export interface CustomerAddress {
  id?: string;
  type: 'billing' | 'shipping' | 'both';
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  isDefault: boolean;
}

export interface CustomerContact {
  id?: string;
  name: string;
  designation?: string;
  email?: string;
  phone?: string;
  isPrimary: boolean;
}

export interface Customer {
  id: string;
  code: string;
  name: string;
  displayName?: string;
  type: CustomerType;
  email?: string;
  phone?: string;
  website?: string;
  taxId?: string;
  creditLimit?: number;
  paymentTerms?: string;
  addresses: CustomerAddress[];
  contacts: CustomerContact[];
  notes?: string;
  tags?: string[];
  status: CustomerStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCustomerDto {
  code: string;
  name: string;
  displayName?: string;
  type: CustomerType;
  email?: string;
  phone?: string;
  website?: string;
  taxId?: string;
  creditLimit?: number;
  paymentTerms?: string;
  addresses?: CustomerAddress[];
  contacts?: CustomerContact[];
  notes?: string;
  tags?: string[];
  status?: CustomerStatus;
}

export interface UpdateCustomerDto extends Partial<CreateCustomerDto> { }

export interface CustomerFilters {
  search?: string;
  type?: CustomerType;
  status?: CustomerStatus;
  tags?: string[];
}

// Item Types
export enum ItemStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  DISCONTINUED = 'DISCONTINUED',
}

export enum ItemType {
  RAW_MATERIAL = 'RAW_MATERIAL',
  FINISHED_GOODS = 'FINISHED_GOODS',
  SEMI_FINISHED = 'SEMI_FINISHED',
  CONSUMABLE = 'CONSUMABLE',
  SERVICE = 'SERVICE',
  SPARE_PART = 'SPARE_PART',
}

export interface Item {
  id: string;
  code: string;
  name: string;
  description?: string;
  itemType: ItemType;
  categoryId?: string;
  category?: Category;
  uomId: string;
  uom?: UOM;
  sku?: string;
  barcode?: string;
  hsnCode?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  costPrice?: number;
  minStockLevel?: number;
  maxStockLevel?: number;
  reorderLevel?: number;
  reorderQuantity?: number;
  leadTimeDays?: number;
  weight?: number;
  weightUnit?: string;
  dimensions?: {
    length?: number;
    width?: number;
    height?: number;
    unit?: string;
  };
  imageUrl?: string;
  specifications?: Record<string, any>;
  tags?: string[];
  isStockable: boolean;
  isSellable: boolean;
  isPurchasable: boolean;
  status: ItemStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateItemDto {
  code: string;
  name: string;
  description?: string;
  itemType: ItemType;
  categoryId?: string;
  uomId: string;
  sku?: string;
  barcode?: string;
  hsnCode?: string;
  purchasePrice?: number;
  sellingPrice?: number;
  costPrice?: number;
  minStockLevel?: number;
  maxStockLevel?: number;
  reorderLevel?: number;
  reorderQuantity?: number;
  leadTimeDays?: number;
  weight?: number;
  weightUnit?: string;
  dimensions?: {
    length?: number;
    width?: number;
    height?: number;
    unit?: string;
  };
  imageUrl?: string;
  specifications?: Record<string, any>;
  tags?: string[];
  isStockable?: boolean;
  isSellable?: boolean;
  isPurchasable?: boolean;
  status?: ItemStatus;
}

export interface UpdateItemDto extends Partial<CreateItemDto> { }

export interface ItemFilters {
  search?: string;
  itemType?: ItemType;
  categoryId?: string;
  status?: ItemStatus;
  isStockable?: boolean;
  isSellable?: boolean;
  isPurchasable?: boolean;
  tags?: string[];
}

// ============================================================================
// Helper Functions
// ============================================================================


// ============================================================================
// Core Service Class
// ============================================================================

class CoreServiceClass {
  // ==========================================================================
  // UOM Methods
  // ==========================================================================

  // ==========================================================================
  // Category Methods
  // ==========================================================================

  async getAllCategories(): Promise < Category[] > {
    const response = await apiClient.get<Category[]>('/common-masters/item-categories');
  return response.data;
}

  async getCategoryById(id: string): Promise < Category > {
    const response = await apiClient.get<Category>(`/core/categories/${id}`);
  return response.data;
}

  async createCategory(data: CreateCategoryDto): Promise < Category > {
    const response = await apiClient.post<Category>('/core/categories', data);
  return response.data;
}

  async updateCategory(id: string, data: UpdateCategoryDto): Promise < Category > {
    const response = await apiClient.put<Category>(`/core/categories/${id}`, data);
  return response.data;
}

  async deleteCategory(id: string): Promise < void> {
    await apiClient.delete<void>(`/core/categories/${id}`);
}

  // ==========================================================================
  // Customer Methods
  // ==========================================================================

  async getAllCustomers(filters ?: CustomerFilters): Promise < Customer[] > {

    const params = new URLSearchParams();
  if(filters?.search) params.append('search', filters.search);
  if(filters?.type) params.append('type', filters.type);
  if(filters?.status) params.append('status', filters.status);
  if(filters?.tags) params.append('tags', filters.tags.join(','));

  const queryString = params.toString();
  const response = await apiClient.get<Customer[]>(
    `/core/customers${queryString ? `?${queryString}` : ''}`
  );
  return response.data;
}

  async getCustomerById(id: string): Promise < Customer > {
    const response = await apiClient.get<Customer>(`/core/customers/${id}`);
  return response.data;
}

  async createCustomer(data: CreateCustomerDto): Promise < Customer > {
    const response = await apiClient.post<Customer>('/core/customers', data);
  return response.data;
}

  async updateCustomer(id: string, data: UpdateCustomerDto): Promise < Customer > {
    const response = await apiClient.put<Customer>(`/core/customers/${id}`, data);
  return response.data;
}

  async deleteCustomer(id: string): Promise < void> {
    await apiClient.delete<void>(`/core/customers/${id}`);
}

  // ==========================================================================
  // Item Methods
  // ==========================================================================

  async getAllItems(filters ?: ItemFilters): Promise < Item[] > {

    const params = new URLSearchParams();
  if(filters?.search) params.append('search', filters.search);
  if(filters?.itemType) params.append('itemType', filters.itemType);
  if(filters?.categoryId) params.append('categoryId', filters.categoryId);
  if(filters?.status) params.append('status', filters.status);
  if(filters?.isStockable !== undefined) params.append('isStockable', String(filters.isStockable));
if (filters?.isSellable !== undefined) params.append('isSellable', String(filters.isSellable));
if (filters?.isPurchasable !== undefined) params.append('isPurchasable', String(filters.isPurchasable));
if (filters?.tags) params.append('tags', filters.tags.join(','));

const queryString = params.toString();
const response = await apiClient.get<Item[]>(
  `/common-masters/items${queryString ? `?${queryString}` : ''}`
);
return response.data;
  }

  async getItemById(id: string): Promise < Item > {
    const response = await apiClient.get<Item>(`/core/items/${id}`);
  return response.data;
}

  async createItem(data: CreateItemDto): Promise < Item > {
    const response = await apiClient.post<Item>('/core/items', data);
  return response.data;
}

  async updateItem(id: string, data: UpdateItemDto): Promise < Item > {
    const response = await apiClient.put<Item>(`/core/items/${id}`, data);
  return response.data;
}

  async deleteItem(id: string): Promise < void> {
    await apiClient.delete<void>(`/core/items/${id}`);
}
}

// Export as singleton
export const CoreService = new CoreServiceClass();

// ============================================================================
// coreService — flexible request client used by feature services
// (reports-management, support-management). Accepts a full options object with
// method/url/params/data and returns the unwrapped response payload.
// ============================================================================

const CORE_API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

export interface CoreRequestOptions {
  method: string;
  url: string;
  params?: Record<string, unknown>;
  data?: unknown;
  headers?: Record<string, string>;
}

/** Build a query string from a params object, skipping null/undefined values. */
function buildQueryString(params?: Record<string, unknown>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    search.append(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const coreService = {
  async request<T>(options: CoreRequestOptions): Promise<T> {
    const isAbsolute = /^https?:\/\//i.test(options.url);
    const base = isAbsolute ? '' : CORE_API_BASE_URL;
    const url = `${base}${options.url}${buildQueryString(options.params)}`;

    const response = await sessionFetch(url, {
      method: options.method,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      body: options.data !== undefined ? JSON.stringify(options.data) : undefined,
    });

    if (!response.ok) {
      let message = response.statusText || `HTTP ${response.status}`;
      try {
        const body = await response.json();
        if (body?.message) {
          message = Array.isArray(body.message) ? body.message.join('; ') : body.message;
        }
      } catch {
        // keep statusText fallback
      }
      throw new Error(message);
    }

    const payload = await response.json();
    // Unwrap the standard { success, data } envelope when present.
    return (payload && typeof payload === 'object' && 'data' in payload
      ? payload.data
      : payload) as T;
  },
};
