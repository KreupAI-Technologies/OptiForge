import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type ProductStatus = 'active' | 'inactive' | 'discontinued';

export interface CPQProduct {
  id: string;
  companyId: string;
  sku: string;
  name: string;
  description?: string;
  category: string;
  subcategory?: string;
  basePrice: number;
  currency: string;
  status: ProductStatus;
  isConfigurable: boolean;
  hasOptions: boolean;
  minQuantity: number;
  maxQuantity?: number;
  leadTimeDays: number;
  imageUrl?: string;
  specifications?: Record<string, unknown>;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ProductOption {
  id: string;
  companyId: string;
  productId: string;
  optionGroupName: string;
  optionName: string;
  optionType: 'single_select' | 'multi_select' | 'text' | 'number' | 'boolean';
  isRequired: boolean;
  priceImpact: number;
  priceImpactType: 'fixed' | 'percentage';
  displayOrder: number;
  values?: { value: string; label: string; priceAdjustment?: number }[];
  isActive: boolean;
}

export interface ProductBundle {
  id: string;
  companyId: string;
  bundleSku: string;
  bundleName: string;
  description?: string;
  bundleType: 'fixed' | 'configurable';
  basePrice: number;
  discountPercentage: number;
  finalPrice: number;
  isActive: boolean;
  validFrom?: string;
  validTo?: string;
  items: BundleItem[];
}

export interface BundleItem {
  id: string;
  bundleId: string;
  productId: string;
  productName?: string;
  quantity: number;
  isOptional: boolean;
  priceOverride?: number;
  displayOrder: number;
}

export interface ConfigurationRule {
  id: string;
  companyId: string;
  ruleName: string;
  ruleType: 'requires' | 'excludes' | 'recommends' | 'price_adjustment';
  priority: number;
  conditions: Record<string, unknown>;
  actions: Record<string, unknown>;
  isActive: boolean;
}

export interface ProductConfiguration {
  id: string;
  companyId: string;
  productId: string;
  configurationName: string;
  selectedOptions: Record<string, unknown>;
  calculatedPrice: number;
  isValid: boolean;
  validationErrors?: string[];
  createdBy: string;
  createdAt: string;
}

// ==================== Service Class ====================

class CPQProductService {
  private baseUrl = '/cpq/products';

  // Products
  async createProduct(data: Partial<CPQProduct>): Promise<CPQProduct> {
    const response = await apiClient.post<CPQProduct>(this.baseUrl, data);
    return response.data;
  }

  async findAllProducts(filters?: {
    category?: string;
    status?: ProductStatus;
    isConfigurable?: boolean;
  }): Promise<CPQProduct[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.isConfigurable !== undefined) params.append('isConfigurable', String(filters.isConfigurable));
    const response = await apiClient.get<CPQProduct[]>(`${this.baseUrl}?${params.toString()}`);
    return response.data;
  }

  async findProductById(id: string): Promise<CPQProduct> {
    const response = await apiClient.get<CPQProduct>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  async updateProduct(id: string, data: Partial<CPQProduct>): Promise<CPQProduct> {
    const response = await apiClient.patch<CPQProduct>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async deleteProduct(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }

  // Options
  async findProductOptions(productId: string): Promise<ProductOption[]> {
    const response = await apiClient.get<ProductOption[]>(`${this.baseUrl}/${productId}/options`);
    return response.data;
  }

  async createOption(productId: string, data: Partial<ProductOption>): Promise<ProductOption> {
    const response = await apiClient.post<ProductOption>(`${this.baseUrl}/${productId}/options`, data);
    return response.data;
  }

  // Bundles
  async findAllBundles(filters?: { isActive?: boolean }): Promise<ProductBundle[]> {
    const params = new URLSearchParams();
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<ProductBundle[]>(`/cpq/bundles?${params.toString()}`);
    return response.data;
  }

  async findBundleById(id: string): Promise<ProductBundle> {
    const response = await apiClient.get<ProductBundle>(`/cpq/bundles/${id}`);
    return response.data;
  }

  async calculateBundlePrice(bundleId: string): Promise<{ basePrice: number; discount: number; finalPrice: number }> {
    const response = await apiClient.get<{ basePrice: number; discount: number; finalPrice: number }>(
      `/cpq/bundles/${bundleId}/calculate-price`
    );
    return response.data;
  }

  // Configurations
  async validateConfiguration(
    productId: string,
    selectedOptions: Record<string, unknown>
  ): Promise<{ isValid: boolean; errors: string[]; warnings: string[] }> {
    const response = await apiClient.post<{ isValid: boolean; errors: string[]; warnings: string[] }>(
      `${this.baseUrl}/${productId}/validate-configuration`,
      { selectedOptions }
    );
    return response.data;
  }

  async calculateConfigurationPrice(
    productId: string,
    selectedOptions: Record<string, unknown>
  ): Promise<{ basePrice: number; optionsPrice: number; totalPrice: number }> {
    const response = await apiClient.post<{ basePrice: number; optionsPrice: number; totalPrice: number }>(
      `${this.baseUrl}/${productId}/calculate-price`,
      { selectedOptions }
    );
    return response.data;
  }
}

export const cpqProductService = new CPQProductService();
