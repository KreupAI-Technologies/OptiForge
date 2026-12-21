import { apiClient } from './http';

// ==================== TypeScript Interfaces ====================

export interface CPQDashboardSummary {
  quoteMetrics: {
    total: number;
    draft: number;
    pending: number;
    approved: number;
    sent: number;
    won: number;
    lost: number;
  };
  valueMetrics: {
    totalPipelineValue: number;
    wonValue: number;
    avgDealSize: number;
  };
  performanceMetrics: {
    winRate: number;
    avgDiscountPercentage: number;
  };
}

// ==================== Service Class ====================

class CPQAnalyticsService {
  private baseUrl = '/cpq/analytics';

  // Dashboard
  async getDashboardSummary(filters?: { fromDate?: Date; toDate?: Date }): Promise<CPQDashboardSummary> {
    const params = new URLSearchParams();
    if (filters?.fromDate) params.append('fromDate', filters.fromDate.toISOString());
    if (filters?.toDate) params.append('toDate', filters.toDate.toISOString());
    const response = await apiClient.get<CPQDashboardSummary>(`${this.baseUrl}/dashboard?${params.toString()}`);
    return response.data;
  }

  // ==================== Aggregated Dashboards ====================
  // These aggregate the cpq_quotes / cpq_quote_items tables on the backend.

  async getWinRateDashboard(range?: string): Promise<WinRateDashboard> {
    const response = await apiClient.get<WinRateDashboard>(
      `${this.baseUrl}/dashboards/win-rate`,
      { params: { range } },
    );
    return response.data;
  }

  async getQuotesDashboard(range?: string): Promise<QuotesDashboard> {
    const response = await apiClient.get<QuotesDashboard>(
      `${this.baseUrl}/dashboards/quotes`,
      { params: { range } },
    );
    return response.data;
  }

  async getDiscountsDashboard(range?: string): Promise<DiscountsDashboard> {
    const response = await apiClient.get<DiscountsDashboard>(
      `${this.baseUrl}/dashboards/discounts`,
      { params: { range } },
    );
    return response.data;
  }

  async getSalesCycleDashboard(range?: string): Promise<SalesCycleDashboard> {
    const response = await apiClient.get<SalesCycleDashboard>(
      `${this.baseUrl}/dashboards/sales-cycle`,
      { params: { range } },
    );
    return response.data;
  }

  async getPricingDashboard(range?: string): Promise<PricingDashboard> {
    const response = await apiClient.get<PricingDashboard>(
      `${this.baseUrl}/dashboards/pricing`,
      { params: { range } },
    );
    return response.data;
  }

  async getProductsDashboard(range?: string): Promise<ProductsDashboard> {
    const response = await apiClient.get<ProductsDashboard>(
      `${this.baseUrl}/dashboards/products`,
      { params: { range } },
    );
    return response.data;
  }
}

// ==================== Dashboard Interfaces ====================

export interface WinRateDashboard {
  metrics: {
    overallWinRate: number;
    dealsWon: number;
    dealsLost: number;
    avgWonDealSize: number;
    avgLostDealSize: number;
  };
  winLossTrend: { month: string; won: number; lost: number; winRate: number }[];
  lossReasons: { reason: string; count: number; percentage: number }[];
  dealSizeWinRate: { range: string; won: number; lost: number; winRate: number }[];
  regionWinRate: { region: string; won: number; lost: number; winRate: number; deals: number }[];
}

export interface QuotesDashboard {
  metrics: {
    totalQuotes: number;
    totalValue: number;
    avgQuoteValue: number;
    conversionRate: number;
  };
  volumeTrend: { month: string; count: number; value: number }[];
  statusDistribution: { status: string; count: number }[];
  avgQuoteValue: { month: string; value: number }[];
  topPerformers: { name: string; quotes: number; converted: number; conversionRate: number; value: number }[];
  turnaroundTime: { range: string; count: number; percentage: number }[];
}

export interface DiscountsDashboard {
  metrics: {
    avgDiscountPercentage: number;
    totalDiscountAmount: number;
    quotesWithDiscount: number;
  };
  discountTrend: { month: string; avgDiscount: number }[];
  discountDistribution: { range: string; count: number; percentage: number }[];
  marginImpact: { month: string; avgMargin: number }[];
}

export interface SalesCycleDashboard {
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

export interface PricingDashboard {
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

export interface ProductsDashboard {
  metrics: {
    totalLineItems: number;
    distinctProducts: number;
    totalRevenue: number;
  };
  topProducts: {
    productId: string;
    name: string;
    timesQuoted: number;
    totalRevenue: number;
    avgSellingPrice: number;
  }[];
}

export const cpqAnalyticsService = new CPQAnalyticsService();
