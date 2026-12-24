// CPQ live-data service: bare-JSON dashboard/list endpoints, through the
// shared apiClient (auth cookie; the backend sets the tenant from the session).
//
// Endpoint source of truth (OptiForge NestJS, port 3001, /api/v1):
//   GET /cpq/quotes                          -> CPQ quote rows
//   GET /cpq/quotes/version-rows             -> one row per version of revised quotes
//   GET /cpq/analytics/dashboards/products   -> ProductsDashboardLive
//   GET /cpq/analytics/dashboards/discounts  -> DiscountsDashboardLive
//   GET /cpq/analytics/dashboards/sales-cycle-> SalesCycleDashboardLive
//   GET /cpq/analytics/dashboards/pricing    -> PricingDashboardLive

import { apiClient, call } from './http';

/** Dashboard time window: last-7-days, last-30-days, last-90-days, last-6-months, last-year. */
export type DashboardRange = string;

function getJson<T>(path: string, params?: Record<string, string | undefined>): Promise<T> {
  return call<T>(() => apiClient.get(path, { params }), `Could not load ${path}`);
}

// ==================== Quote rows (list) ====================

export interface CPQQuoteRow {
  id: string;
  quoteNumber: string;
  customerName?: string | null;
  status?: string;
  totalAmount?: number | string;
  currency?: string;
  quoteDate?: string;
  createdAt?: string;
  items?: unknown[] | null;
  discountPercentage?: number | string;
  validityDays?: number;
  [key: string]: unknown;
}

export interface CPQQuoteVersionRow {
  id: string;
  quoteNumber?: string | null;
  version?: string | null;
  customerName?: string | null;
  value?: number | string;
  changes?: string[] | null;
  changeType?: string;
  createdBy?: string | null;
  createdDate?: string | null;
  status?: string;
  quoteId?: string;
  versionQuoteNumber?: string;
  quoteStatus?: string;
  discountPercentage?: number;
  currency?: string;
  validityDays?: number | null;
  paymentTerms?: string | null;
  deliveryTerms?: string | null;
  itemCount?: number;
  [key: string]: unknown;
}

// ==================== Dashboard shapes ====================

export interface ProductsDashboardLive {
  metrics: { totalLineItems: number; distinctProducts: number; totalRevenue: number };
  topProducts: {
    productId: string;
    name?: string;
    timesQuoted: number;
    totalRevenue: number;
    avgSellingPrice: number;
  }[];
}

export interface DiscountsDashboardLive {
  metrics: {
    avgDiscountPercentage: number;
    totalDiscountAmount: number;
    quotesWithDiscount: number;
  };
  discountTrend: { month: string; avgDiscount: number }[];
  discountDistribution: { range: string; count: number; percentage: number }[];
  marginImpact: { month: string; avgMargin: number }[];
}

export interface SalesCycleDashboardLive {
  metrics: {
    avgCycleDays: number;
    avgApprovalDays: number;
    conversionRate: number;
    totalDeals: number;
  };
  cycleTrend: { month: string; avgDays: number }[];
  conversionFunnel: { stage: string; count: number }[];
  cycleBySize: { range: string; avgDays: number }[];
}

export interface PricingDashboardLive {
  metrics: {
    avgDiscountPercentage: number;
    avgMarginPercentage: number;
    totalRevenue: number;
    wonRevenue: number;
  };
  discountTrend: { month: string; avgDiscount: number }[];
  marginTrend: { month: string; avgMargin: number }[];
  discountVsDealSize: { range: string; avgDiscount: number; count: number }[];
}

// ==================== Service ====================

export const cpqAnalyticsLiveService = {
  async getQuotes(): Promise<CPQQuoteRow[]> {
    const data = await getJson<CPQQuoteRow[] | { data?: CPQQuoteRow[] }>('/cpq/quotes');
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async getQuoteVersions(): Promise<CPQQuoteVersionRow[]> {
    const data = await getJson<CPQQuoteVersionRow[] | { data?: CPQQuoteVersionRow[] }>(
      '/cpq/quotes/version-rows',
    );
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  getProductsDashboard(range?: DashboardRange): Promise<ProductsDashboardLive> {
    return getJson<ProductsDashboardLive>('/cpq/analytics/dashboards/products', { range });
  },

  getDiscountsDashboard(range?: DashboardRange): Promise<DiscountsDashboardLive> {
    return getJson<DiscountsDashboardLive>('/cpq/analytics/dashboards/discounts', { range });
  },

  getSalesCycleDashboard(range?: DashboardRange): Promise<SalesCycleDashboardLive> {
    return getJson<SalesCycleDashboardLive>('/cpq/analytics/dashboards/sales-cycle', { range });
  },

  getPricingDashboard(range?: DashboardRange): Promise<PricingDashboardLive> {
    return getJson<PricingDashboardLive>('/cpq/analytics/dashboards/pricing', { range });
  },
};
