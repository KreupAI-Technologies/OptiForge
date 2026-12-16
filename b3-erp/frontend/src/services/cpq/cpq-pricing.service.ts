/**
 * CPQ pricing engine client: `/cpq/pricing/*` on the NestJS backend.
 * Types mirror the TypeORM entities in
 * backend/src/modules/cpq/entities/pricing-*.entity.ts. No mock fallbacks:
 * a failed request throws an Error carrying the server's message.
 */
import { apiClient, call } from './http';

// ==================== Types (entity-accurate) ====================

export type PricingRuleType = 'markup' | 'markdown' | 'fixed_price' | 'formula' | 'tiered';
export type PricingApplyTo = 'product' | 'category' | 'customer' | 'channel' | 'global';

export interface PricingCondition {
  field: string;
  operator: string;
  value: unknown;
}

interface Audited {
  id: string;
  companyId: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PricingRule extends Audited {
  name: string;
  description?: string | null;
  ruleType: PricingRuleType;
  applyTo: PricingApplyTo;
  targetId?: string | null;
  conditions?: PricingCondition[] | null;
  value: number;
  valueType: 'fixed' | 'percentage';
  formula?: string | null;
  priority: number;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
}

export interface VolumeTier {
  minQuantity: number;
  maxQuantity?: number;
  discountPercentage?: number;
  discountAmount?: number;
  unitPrice?: number;
}

export interface VolumeDiscount extends Audited {
  name: string;
  description?: string | null;
  discountBasis: 'quantity' | 'value' | 'weight';
  productId?: string | null;
  productCategory?: string | null;
  tiers: VolumeTier[];
  isCumulative: boolean;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
}

export interface CustomerPricing extends Audited {
  customerId: string;
  customerName?: string | null;
  productId?: string | null;
  productCategory?: string | null;
  pricingType: 'fixed_price' | 'discount_percentage' | 'cost_plus';
  value: number;
  currency: string;
  priority: number;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  notes?: string | null;
}

export interface ContractPricing extends Audited {
  contractId: string;
  contractNumber: string;
  customerId: string;
  productId?: string | null;
  productCategory?: string | null;
  contractPrice?: number | null;
  discountPercentage?: number | null;
  currency: string;
  minQuantity?: number | null;
  maxQuantity?: number | null;
  committedVolume?: number | null;
  utilizedVolume?: number | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface BuyXGetY {
  buyQuantity: number;
  getQuantity: number;
  getProductId?: string;
  discountOnGet: number;
}

export interface PromotionalPricing extends Audited {
  promoCode: string;
  name: string;
  description?: string | null;
  promotionType: 'percentage' | 'fixed_amount' | 'buy_x_get_y' | 'bundle_discount';
  discountValue: number;
  productId?: string | null;
  productCategory?: string | null;
  bundleId?: string | null;
  buyXGetY?: BuyXGetY | null;
  minimumOrderValue?: number | null;
  minimumQuantity?: number | null;
  maxUsageCount?: number | null;
  currentUsageCount: number;
  maxUsagePerCustomer?: number | null;
  eligibleCustomerIds?: string[] | null;
  eligibleChannels?: string[] | null;
  startDate: string;
  endDate: string;
  isActive: boolean;
  isStackable: boolean;
}

export interface DynamicRuleStep {
  condition: string;
  operator: string;
  value: unknown;
  adjustment: number;
  adjustmentType: 'percentage' | 'fixed';
}

export interface DynamicPricingRule extends Audited {
  name: string;
  description?: string | null;
  pricingStrategy: 'demand_based' | 'time_based' | 'inventory_based' | 'competitor_based' | 'custom';
  productId?: string | null;
  productCategory?: string | null;
  rules: DynamicRuleStep[];
  minPriceFloor?: number | null;
  maxPriceCeiling?: number | null;
  updateFrequencyMinutes?: number | null;
  isActive: boolean;
  lastExecutedAt?: string | null;
}

export interface PriceCalculationResult {
  listPrice: number;
  unitPrice: number;
  extendedPrice: number;
  discounts: { type: string; amount: number; description: string }[];
  totalDiscount: number;
}

export interface PromoValidation {
  isValid: boolean;
  promotion?: PromotionalPricing;
  error?: string;
}

type Filters = Record<string, string | number | boolean | undefined>;

function qs(filters?: Filters): string {
  const p = new URLSearchParams();
  Object.entries(filters ?? {}).forEach(([k, v]) => {
    if (v !== undefined && v !== '') p.append(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** One CRUD resource under /cpq/pricing. */
function resource<T>(path: string, label: string) {
  const url = `/cpq/pricing/${path}`;
  return {
    list: (filters?: Filters) => call<T[]>(() => apiClient.get(`${url}${qs(filters)}`), `Could not load ${label}`),
    create: (data: Partial<T>) => call<T>(() => apiClient.post(url, data), `Could not create ${label}`),
    update: (id: string, data: Partial<T>) =>
      call<T>(() => apiClient.patch(`${url}/${id}`, data), `Could not update ${label}`),
    remove: (id: string) => call<void>(() => apiClient.delete(`${url}/${id}`), `Could not delete ${label}`),
  };
}

// ==================== Service ====================

class CPQPricingService {
  readonly rules = resource<PricingRule>('rules', 'pricing rule');
  readonly volumeDiscounts = resource<VolumeDiscount>('volume-discounts', 'volume discount');
  readonly customerPricing = resource<CustomerPricing>('customer-pricing', 'customer pricing');
  readonly contractPricing = resource<ContractPricing>('contract-pricing', 'contract pricing');
  readonly promotions = resource<PromotionalPricing>('promotions', 'promotion');
  readonly dynamic = resource<DynamicPricingRule>('dynamic', 'dynamic pricing rule');

  // Pricing rules
  findAllRules(filters?: { ruleType?: string; applyTo?: string; isActive?: boolean }) {
    return this.rules.list(filters);
  }
  createRule(data: Partial<PricingRule>) {
    return this.rules.create(data);
  }
  updateRule(id: string, data: Partial<PricingRule>) {
    return this.rules.update(id, data);
  }
  deleteRule(id: string) {
    return this.rules.remove(id);
  }

  // Volume discounts
  findAllVolumeDiscounts(filters?: { productId?: string; isActive?: boolean }) {
    return this.volumeDiscounts.list(filters);
  }
  createVolumeDiscount(data: Partial<VolumeDiscount>) {
    return this.volumeDiscounts.create(data);
  }

  // Customer pricing (no customerId: every row of the company)
  findAllCustomerPricing(filters?: { customerId?: string; productId?: string }) {
    return this.customerPricing.list(filters);
  }

  // Contract pricing
  findAllContractPricing(filters?: { customerId?: string; contractId?: string; isActive?: boolean }) {
    return this.contractPricing.list(filters);
  }

  // Promotions
  findAllPromotions(filters?: { isActive?: boolean }) {
    return this.promotions.list(filters);
  }
  validatePromoCode(promoCode: string, customerId?: string, orderValue?: number) {
    return call<PromoValidation>(
      () => apiClient.post('/cpq/pricing/promotions/validate', { promoCode, customerId, orderValue }),
      'Could not validate the promo code',
    );
  }

  // Dynamic pricing
  findAllDynamicRules(filters?: { pricingStrategy?: string; isActive?: boolean }) {
    return this.dynamic.list(filters);
  }

  /** Runs the backend price waterfall (contract, customer, volume, rules). */
  calculatePrice(params: { productId: string; basePrice: number; quantity: number; customerId?: string }) {
    return call<PriceCalculationResult>(
      () => apiClient.post('/cpq/pricing/calculate', params),
      'Could not calculate the price',
    );
  }
}

export const cpqPricingService = new CPQPricingService();
