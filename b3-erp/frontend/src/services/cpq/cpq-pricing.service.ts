import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export interface PricingRule {
  id: string;
  companyId: string;
  ruleName: string;
  ruleType: 'base_price' | 'discount' | 'markup' | 'volume' | 'customer_specific' | 'promotional';
  priority: number;
  conditions: {
    field: string;
    operator: 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'in' | 'not_in';
    value: unknown;
  }[];
  adjustmentType: 'percentage' | 'fixed' | 'formula';
  adjustmentValue: number;
  formulaExpression?: string;
  applicableProducts?: string[];
  applicableCategories?: string[];
  applicableCustomerTiers?: string[];
  validFrom?: string;
  validTo?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VolumeDiscount {
  id: string;
  companyId: string;
  name: string;
  productId?: string;
  categoryId?: string;
  tiers: {
    minQuantity: number;
    maxQuantity?: number;
    discountPercentage: number;
  }[];
  isStackable: boolean;
  isActive: boolean;
  validFrom?: string;
  validTo?: string;
}

export interface CustomerPricing {
  id: string;
  companyId: string;
  customerId: string;
  customerName?: string;
  pricingType: 'discount' | 'special_price' | 'tier';
  discountPercentage?: number;
  specialPrices?: { productId: string; price: number }[];
  pricingTier?: string;
  contractReference?: string;
  validFrom?: string;
  validTo?: string;
  isActive: boolean;
}

export interface ContractPricing {
  id: string;
  companyId: string;
  contractId: string;
  contractNumber: string;
  customerId: string;
  customerName?: string;
  discountPercentage: number;
  priceList?: { productId: string; contractPrice: number }[];
  minimumOrderValue?: number;
  validFrom: string;
  validTo: string;
  isActive: boolean;
}

export interface PromotionalPricing {
  id: string;
  companyId: string;
  promotionName: string;
  promotionCode?: string;
  promotionType: 'percentage_off' | 'fixed_amount_off' | 'buy_x_get_y' | 'bundle_discount';
  discountValue: number;
  applicableProducts?: string[];
  applicableCategories?: string[];
  minimumPurchase?: number;
  maximumDiscount?: number;
  usageLimit?: number;
  usageCount: number;
  validFrom: string;
  validTo: string;
  isActive: boolean;
}

export interface PriceCalculationResult {
  productId: string;
  basePrice: number;
  quantity: number;
  appliedRules: { ruleId: string; ruleName: string; adjustment: number }[];
  volumeDiscount: number;
  customerDiscount: number;
  promotionalDiscount: number;
  contractPrice?: number;
  subtotal: number;
  totalDiscount: number;
  finalPrice: number;
  currency: string;
}

// ==================== Service Class ====================

class CPQPricingService {
  private baseUrl = '/cpq/pricing';

  // Pricing Rules
  async findAllRules(filters?: { ruleType?: string; isActive?: boolean }): Promise<PricingRule[]> {
    const params = new URLSearchParams();
    if (filters?.ruleType) params.append('ruleType', filters.ruleType);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<PricingRule[]>(`${this.baseUrl}/rules?${params.toString()}`);
    return response.data;
  }

  async createRule(data: Partial<PricingRule>): Promise<PricingRule> {
    const response = await apiClient.post<PricingRule>(`${this.baseUrl}/rules`, data);
    return response.data;
  }

  async updateRule(id: string, data: Partial<PricingRule>): Promise<PricingRule> {
    const response = await apiClient.patch<PricingRule>(`${this.baseUrl}/rules/${id}`, data);
    return response.data;
  }

  async deleteRule(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/rules/${id}`);
  }

  // Volume Discounts
  async findAllVolumeDiscounts(filters?: { productId?: string; isActive?: boolean }): Promise<VolumeDiscount[]> {
    const params = new URLSearchParams();
    if (filters?.productId) params.append('productId', filters.productId);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<VolumeDiscount[]>(`${this.baseUrl}/volume-discounts?${params.toString()}`);
    return response.data;
  }

  async createVolumeDiscount(data: Partial<VolumeDiscount>): Promise<VolumeDiscount> {
    const response = await apiClient.post<VolumeDiscount>(`${this.baseUrl}/volume-discounts`, data);
    return response.data;
  }

  // Customer Pricing
  async findAllCustomerPricing(filters?: { customerId?: string; isActive?: boolean }): Promise<CustomerPricing[]> {
    const params = new URLSearchParams();
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<CustomerPricing[]>(`${this.baseUrl}/customer-pricing?${params.toString()}`);
    return response.data;
  }

  async getCustomerPricing(customerId: string): Promise<CustomerPricing | null> {
    const response = await apiClient.get<CustomerPricing>(`${this.baseUrl}/customer-pricing/${customerId}`);
    return response.data;
  }

  async setCustomerPricing(customerId: string, data: Partial<CustomerPricing>): Promise<CustomerPricing> {
    const response = await apiClient.post<CustomerPricing>(`${this.baseUrl}/customer-pricing/${customerId}`, data);
    return response.data;
  }

  // Contract Pricing
  async findAllContractPricing(filters?: {
    customerId?: string;
    contractId?: string;
    isActive?: boolean;
  }): Promise<ContractPricing[]> {
    const params = new URLSearchParams();
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.contractId) params.append('contractId', filters.contractId);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<ContractPricing[]>(
      `${this.baseUrl}/contract-pricing?${params.toString()}`,
    );
    return response.data;
  }

  // Promotions
  async findAllPromotions(filters?: { isActive?: boolean }): Promise<PromotionalPricing[]> {
    const params = new URLSearchParams();
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<PromotionalPricing[]>(`${this.baseUrl}/promotions?${params.toString()}`);
    return response.data;
  }

  async validatePromoCode(code: string): Promise<{ isValid: boolean; promotion?: PromotionalPricing; message?: string }> {
    const response = await apiClient.post<{ isValid: boolean; promotion?: PromotionalPricing; message?: string }>(
      `${this.baseUrl}/promotions/validate`,
      { code }
    );
    return response.data;
  }

  // Price Calculation
  async calculatePrice(params: {
    productId: string;
    quantity: number;
    customerId?: string;
    promoCode?: string;
    selectedOptions?: Record<string, unknown>;
  }): Promise<PriceCalculationResult> {
    const response = await apiClient.post<PriceCalculationResult>(`${this.baseUrl}/calculate`, params);
    return response.data;
  }
}

export const cpqPricingService = new CPQPricingService();
