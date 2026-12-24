export interface CustomerCategory {
  id: string;
  categoryCode: string;
  categoryName: string;
  description: string;

  // Pricing & Discounts
  defaultDiscount: number;
  maxDiscountAllowed: number;
  priceListId: string;
  priceListName: string;
  defaultPriceList?: string;

  // Credit & Payment
  defaultCreditLimit: number;
  defaultPaymentTerms: string;
  creditPeriod: number;
  requiresApproval: boolean;

  // Business Classification
  businessType: 'dealer' | 'distributor' | 'retailer' | 'end_user' | 'institutional' | 'government';
  priority: 'vip' | 'high' | 'medium' | 'low';
  tier?: 'platinum' | 'gold' | 'silver' | 'bronze';
  volumeDiscountApplicable?: boolean;
  creditDays?: number;
  specialPricingApplicable?: boolean;

  // Territory
  defaultTerritory?: string;
  shippingChargesApply: boolean;

  // Usage & Performance
  customersCount: number;
  totalSales: number;
  avgOrderValue: number;
  outstandingAmount: number;

  isActive: boolean;
  createdBy: string;
  createdDate: string; currency?: string;
}

export function getCustomerCategoryStats(rows: CustomerCategory[]) {
  return {
    total: rows.length,
    active: rows.filter(c => c.isActive).length,
    totalCustomers: rows.reduce((sum, c) => sum + (Number(c.customersCount) || 0), 0),
    totalSales: rows.reduce((sum, c) => sum + (Number(c.totalSales) || 0), 0),
    totalOutstanding: rows.reduce((sum, c) => sum + (Number(c.outstandingAmount) || 0), 0),
    avgDiscount: Math.round(rows.reduce((sum, c) => sum + (Number(c.defaultDiscount) || 0), 0) / (rows.length || 1)),
    avgOrderValue: Math.round(rows.reduce((sum, c) => sum + (Number(c.avgOrderValue) || 0), 0) / (rows.length || 1)),
    vipCategories: rows.filter(c => c.priority === 'vip').length
  };
}
