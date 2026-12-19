export interface PriceList {
  id: string;
  priceListCode: string;
  priceListName: string;
  description: string;

  // Pricing
  pricingMethod: 'fixed' | 'markup' | 'discount_from_mrp';
  basePrice: 'cost' | 'standard' | 'mrp';
  priceListType?: string;
  markupPercentage?: number;
  discountPercentage?: number;

  // Applicability
  applicableFor: 'sales' | 'purchase';
  customerCategory?: string;
  applicableCustomerCategories?: string[];
  territory?: string;
  territoryRestrictions?: string[];
  currency: string;
  exchangeRateApplied?: number;

  // Validity
  effectiveFrom: string;
  validFrom?: string;
  validTo?: string | null;
  effectiveTo: string | null;
  autoUpdate: boolean;
  roundingRule?: 'none' | 'nearest' | 'up' | 'down';

  // Items
  itemsCount: number;
  minPrice: number;
  maxPrice: number;
  avgPrice: number;

  // Usage
  customersUsing: number;
  transactionsCount: number;
  totalAmount: number;
  totalRevenue?: number;
  lastUsedDate: string;

  isDefault: boolean;
  isActive: boolean;
  createdBy: string;
  createdDate: string;
}
