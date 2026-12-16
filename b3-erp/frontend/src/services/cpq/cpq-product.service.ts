import { apiClient, apiError } from './http';

const wrap = <T>(p: Promise<T>, msg: string): Promise<T> =>
  p.catch((e) => {
    throw apiError(e, msg);
  });

// ==================== TypeScript Interfaces ====================

/** Mirrors backend entities/product-configuration.entity.ts CPQProduct. */
export interface CPQProduct {
  id: string;
  companyId: string;
  sku: string;
  name: string;
  description?: string | null;
  category: string;
  subCategory?: string | null;
  basePrice: number;
  currency: string;
  unit?: string | null;
  isConfigurable: boolean;
  isActive: boolean;
  images?: { url: string; isPrimary: boolean; altText: string }[] | null;
  specifications?: { name: string; value: string; unit?: string }[] | null;
  attributes?: Record<string, unknown> | null;
  weight?: number | null;
  manufacturerId?: string | null;
  manufacturerPartNumber?: string | null;
  leadTimeDays?: number | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Mirrors backend ProductOption (cpq_product_options). */
export interface ProductOption {
  id: string;
  companyId: string;
  productId: string;
  optionGroupName: string;
  optionName: string;
  description?: string | null;
  selectionType: 'single' | 'multiple' | 'dropdown' | 'text' | 'number';
  isRequired: boolean;
  priceAdjustment: number;
  priceAdjustmentType: 'fixed' | 'percentage';
  sortOrder: number;
  isActive: boolean;
  validationRules?: Record<string, unknown> | null;
}

/** Mirrors backend ProductBundle (cpq_product_bundles). */
export interface ProductBundle {
  id: string;
  companyId: string;
  bundleCode: string;
  name: string;
  description?: string | null;
  bundleType: 'fixed' | 'configurable' | 'dynamic';
  basePrice: number;
  discountPercentage: number;
  currency: string;
  isActive: boolean;
  validFrom?: string | null;
  validUntil?: string | null;
}

export interface BundleItem {
  id: string;
  bundleId: string;
  productId: string;
  product?: CPQProduct;
  quantity: number;
  minQuantity?: number | null;
  maxQuantity?: number | null;
  isOptional: boolean;
  allowQuantityChange?: boolean;
  itemDiscountPercentage?: number | null;
  sortOrder: number;
}

export interface SelectedOption {
  optionId: string;
  optionName: string;
  value: unknown;
  priceAdjustment: number;
}

/** Mirrors backend ProductConfiguration (cpq_product_configurations). */
export interface ProductConfiguration {
  id: string;
  companyId: string;
  configurationNumber: string;
  name?: string | null;
  productId: string;
  customerId?: string | null;
  quoteId?: string | null;
  selectedOptions: SelectedOption[];
  basePrice: number;
  optionsTotal: number;
  totalPrice: number;
  currency: string;
  status: 'draft' | 'valid' | 'invalid' | 'expired';
  validationErrors?: { field: string; message: string }[] | null;
  createdBy?: string | null;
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
    isActive?: boolean;
    isConfigurable?: boolean;
    search?: string;
  }): Promise<CPQProduct[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    if (filters?.search) params.append('search', filters.search);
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

  /** CRUD adapter for the generic maintenance screen. */
  readonly products = {
    list: () => wrap(this.findAllProducts(), 'Could not load products'),
    create: (data: Partial<CPQProduct>) => wrap(this.createProduct(data), 'Could not create the product'),
    update: (id: string, data: Partial<CPQProduct>) => wrap(this.updateProduct(id, data), 'Could not update the product'),
    remove: (id: string) => wrap(this.deleteProduct(id), 'Could not delete the product'),
  };

  // Options
  findProductOptions(productId: string): Promise<ProductOption[]> {
    return wrap(apiClient.get<ProductOption[]>(`${this.baseUrl}/${productId}/options`).then((r) => r.data), 'Could not load options');
  }

  createOption(productId: string, data: Partial<ProductOption>): Promise<ProductOption> {
    return wrap(apiClient.post<ProductOption>(`${this.baseUrl}/${productId}/options`, data).then((r) => r.data), 'Could not create the option');
  }

  updateOption(id: string, data: Partial<ProductOption>): Promise<ProductOption> {
    return wrap(apiClient.patch<ProductOption>(`${this.baseUrl}/options/${id}`, data).then((r) => r.data), 'Could not update the option');
  }

  deleteOption(id: string): Promise<void> {
    return wrap(apiClient.delete(`${this.baseUrl}/options/${id}`).then(() => undefined), 'Could not delete the option');
  }

  // Bundles
  findAllBundles(filters?: { isActive?: boolean }): Promise<ProductBundle[]> {
    return wrap(
      apiClient.get<ProductBundle[]>(`${this.baseUrl}/bundles`, { params: filters }).then((r) => r.data),
      'Could not load bundles',
    );
  }

  findBundleItems(id: string): Promise<BundleItem[]> {
    return wrap(apiClient.get<BundleItem[]>(`${this.baseUrl}/bundles/${id}/items`).then((r) => r.data), 'Could not load bundle items');
  }

  /** CRUD adapter for the bundle screen: items travel with the bundle. */
  readonly bundles = {
    list: () => this.findAllBundles(),
    create: (data: Partial<ProductBundle> & { items?: Partial<BundleItem>[] }) => {
      const { items, ...bundle } = data;
      return wrap(
        apiClient.post<ProductBundle>(`${this.baseUrl}/bundles`, { bundle, items: items ?? [] }).then((r) => r.data),
        'Could not create the bundle',
      );
    },
    update: async (id: string, data: Partial<ProductBundle> & { items?: Partial<BundleItem>[] }) => {
      const { items, ...bundle } = data;
      const saved = await wrap(
        apiClient.patch<ProductBundle>(`${this.baseUrl}/bundles/${id}`, bundle).then((r) => r.data),
        'Could not update the bundle',
      );
      if (items) {
        await wrap(apiClient.patch(`${this.baseUrl}/bundles/${id}/items`, items), 'Could not update the bundle items');
      }
      return saved;
    },
    remove: (id: string) =>
      wrap(apiClient.delete(`${this.baseUrl}/bundles/${id}`).then(() => undefined), 'Could not delete the bundle'),
  };

  bundlePrice(id: string): Promise<{ baseTotal: number; discountAmount: number; finalPrice: number }> {
    return wrap(
      apiClient.get<{ baseTotal: number; discountAmount: number; finalPrice: number }>(`${this.baseUrl}/bundles/${id}/price`).then((r) => r.data),
      'Could not price the bundle',
    );
  }

  /** CRUD adapter for one product's options. */
  optionsOf(productId: string) {
    return {
      list: () => this.findProductOptions(productId),
      create: (data: Partial<ProductOption>) => this.createOption(productId, data),
      update: (id: string, data: Partial<ProductOption>) => this.updateOption(id, data),
      remove: (id: string) => this.deleteOption(id),
    };
  }

  findBundleById(id: string): Promise<ProductBundle> {
    return wrap(apiClient.get<ProductBundle>(`${this.baseUrl}/bundles/${id}`).then((r) => r.data), 'Could not load the bundle');
  }

  // Configurations: create, then validate and price on the server.
  createConfiguration(data: {
    productId: string;
    name?: string;
    customerId?: string;
    selectedOptions: SelectedOption[];
  }): Promise<ProductConfiguration> {
    return wrap(
      apiClient.post<ProductConfiguration>(`${this.baseUrl}/configurations`, data).then((r) => r.data),
      'Could not save the configuration',
    );
  }

  updateConfiguration(id: string, data: Partial<ProductConfiguration>): Promise<ProductConfiguration> {
    return wrap(
      apiClient.patch<ProductConfiguration>(`${this.baseUrl}/configurations/${id}`, data).then((r) => r.data),
      'Could not update the configuration',
    );
  }

  validateConfiguration(id: string): Promise<{ isValid: boolean; errors: { field: string; message: string }[] }> {
    return wrap(
      apiClient
        .post<{ isValid: boolean; errors: { field: string; message: string }[] }>(`${this.baseUrl}/configurations/${id}/validate`)
        .then((r) => r.data),
      'Could not validate the configuration',
    );
  }

  calculateConfigurationPrice(id: string): Promise<ProductConfiguration> {
    return wrap(
      apiClient.post<ProductConfiguration>(`${this.baseUrl}/configurations/${id}/calculate-price`).then((r) => r.data),
      'Could not price the configuration',
    );
  }
}

export const cpqProductService = new CPQProductService();
