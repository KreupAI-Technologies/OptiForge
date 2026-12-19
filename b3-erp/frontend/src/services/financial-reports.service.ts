/**
 * Financial Reports Service
 * Handles financial statements and reports generation
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Type Definitions
// ============================================================================

export interface ReportPeriod {
  startDate: Date;
  endDate: Date;
  periodName?: string;
  fiscalYear?: number;
  fiscalPeriod?: number;
}

export interface ReportParams {
  startDate: Date;
  endDate: Date;
  comparePeriod?: boolean;
  compareStartDate?: Date;
  compareEndDate?: Date;
  currency?: string;
  format?: 'summary' | 'detailed';
}

// Balance Sheet Types
export interface BalanceSheetLineItem {
  accountId: string;
  accountCode: string;
  accountName: string;
  balance: number;
  previousBalance?: number;
  variance?: number;
  variancePercent?: number;
  children?: BalanceSheetLineItem[];
}

export interface BalanceSheetSection {
  name: string;
  total: number;
  previousTotal?: number;
  variance?: number;
  variancePercent?: number;
  items: BalanceSheetLineItem[];
}

export interface BalanceSheet {
  reportDate: Date;
  periodEnd: Date;
  currency: string;
  assets: {
    currentAssets: BalanceSheetSection;
    nonCurrentAssets: BalanceSheetSection;
    totalAssets: number;
    previousTotalAssets?: number;
  };
  liabilities: {
    currentLiabilities: BalanceSheetSection;
    nonCurrentLiabilities: BalanceSheetSection;
    totalLiabilities: number;
    previousTotalLiabilities?: number;
  };
  equity: {
    section: BalanceSheetSection;
    totalEquity: number;
    previousTotalEquity?: number;
  };
  totalLiabilitiesAndEquity: number;
  previousTotalLiabilitiesAndEquity?: number;
  isBalanced: boolean;
}

// Profit & Loss Types
export interface ProfitLossLineItem {
  accountId: string;
  accountCode: string;
  accountName: string;
  amount: number;
  previousAmount?: number;
  variance?: number;
  variancePercent?: number;
  percentOfRevenue?: number;
  children?: ProfitLossLineItem[];
}

export interface ProfitLossSection {
  name: string;
  total: number;
  previousTotal?: number;
  variance?: number;
  variancePercent?: number;
  percentOfRevenue?: number;
  items: ProfitLossLineItem[];
}

export interface ProfitLoss {
  reportDate: Date;
  periodStart: Date;
  periodEnd: Date;
  currency: string;
  revenue: ProfitLossSection;
  costOfGoodsSold: ProfitLossSection;
  grossProfit: number;
  previousGrossProfit?: number;
  grossMargin: number;
  operatingExpenses: ProfitLossSection;
  operatingIncome: number;
  previousOperatingIncome?: number;
  operatingMargin: number;
  otherIncomeExpenses: ProfitLossSection;
  incomeBeforeTax: number;
  previousIncomeBeforeTax?: number;
  taxExpense: number;
  previousTaxExpense?: number;
  netIncome: number;
  previousNetIncome?: number;
  netMargin: number;
  variance?: number;
  variancePercent?: number;
}

// Cash Flow Types
export enum CashFlowCategory {
  OPERATING = 'OPERATING',
  INVESTING = 'INVESTING',
  FINANCING = 'FINANCING',
}

export interface CashFlowLineItem {
  description: string;
  amount: number;
  previousAmount?: number;
  accountId?: string;
}

export interface CashFlowSection {
  category: CashFlowCategory;
  name: string;
  items: CashFlowLineItem[];
  netCashFlow: number;
  previousNetCashFlow?: number;
}

export interface CashFlow {
  reportDate: Date;
  periodStart: Date;
  periodEnd: Date;
  currency: string;
  beginningCash: number;
  previousBeginningCash?: number;
  operatingActivities: CashFlowSection;
  investingActivities: CashFlowSection;
  financingActivities: CashFlowSection;
  netChangeInCash: number;
  previousNetChangeInCash?: number;
  endingCash: number;
  previousEndingCash?: number;
}

// Trial Balance Types
export interface TrialBalanceLineItem {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface TrialBalance {
  reportDate: Date;
  asOfDate: Date;
  currency: string;
  accounts: TrialBalanceLineItem[];
  totalDebits: number;
  totalCredits: number;
  isBalanced: boolean;
  variance: number;
}

// ============================================================================
// Financial Reports Service
// ============================================================================

export class FinancialReportsService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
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

  // Get Balance Sheet
  static async getBalanceSheet(params: ReportParams): Promise<BalanceSheet> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());
    if (params.comparePeriod) queryParams.set('comparePeriod', 'true');
    if (params.compareStartDate) queryParams.set('compareStartDate', params.compareStartDate.toISOString());
    if (params.compareEndDate) queryParams.set('compareEndDate', params.compareEndDate.toISOString());
    if (params.currency) queryParams.set('currency', params.currency);
    if (params.format) queryParams.set('format', params.format);

    return this.request<BalanceSheet>(`/finance/reports/balance-sheet?${queryParams.toString()}`);
  }

  // Get Profit & Loss Statement
  static async getProfitLoss(params: ReportParams): Promise<ProfitLoss> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());
    if (params.comparePeriod) queryParams.set('comparePeriod', 'true');
    if (params.compareStartDate) queryParams.set('compareStartDate', params.compareStartDate.toISOString());
    if (params.compareEndDate) queryParams.set('compareEndDate', params.compareEndDate.toISOString());
    if (params.currency) queryParams.set('currency', params.currency);
    if (params.format) queryParams.set('format', params.format);

    return this.request<ProfitLoss>(`/finance/reports/profit-loss?${queryParams.toString()}`);
  }

  // Get Cash Flow Statement
  static async getCashFlow(params: ReportParams): Promise<CashFlow> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());
    if (params.comparePeriod) queryParams.set('comparePeriod', 'true');
    if (params.compareStartDate) queryParams.set('compareStartDate', params.compareStartDate.toISOString());
    if (params.compareEndDate) queryParams.set('compareEndDate', params.compareEndDate.toISOString());
    if (params.currency) queryParams.set('currency', params.currency);
    if (params.format) queryParams.set('format', params.format);

    return this.request<CashFlow>(`/finance/reports/cash-flow?${queryParams.toString()}`);
  }

  // Get Trial Balance
  static async getTrialBalance(params: ReportParams): Promise<TrialBalance> {

    const queryParams = new URLSearchParams();
    queryParams.set('asOfDate', params.endDate.toISOString());
    if (params.currency) queryParams.set('currency', params.currency);
    if (params.format) queryParams.set('format', params.format);

    return this.request<TrialBalance>(`/finance/reports/trial-balance?${queryParams.toString()}`);
  }

  // Get Report Periods (for period selectors)
  static async getReportPeriods(fiscalYear?: number): Promise<ReportPeriod[]> {

    const queryParams = new URLSearchParams();
    if (fiscalYear) queryParams.set('fiscalYear', fiscalYear.toString());

    return this.request<ReportPeriod[]>(`/finance/report-periods?${queryParams.toString()}`);
  }

  // Export Report to PDF
  static async exportToPdf(
    reportType: 'balance-sheet' | 'profit-loss' | 'cash-flow' | 'trial-balance',
    params: ReportParams
  ): Promise<Blob> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());
    if (params.currency) queryParams.set('currency', params.currency);

    const response = await fetch(
      `${API_BASE_URL}/finance/${reportType}/export/pdf?${queryParams.toString()}`,
      {
        credentials: 'include',
        headers: {
          Accept: 'application/pdf',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Export failed: ${response.statusText}`);
    }

    return response.blob();
  }

  // Export Report to Excel
  static async exportToExcel(
    reportType: 'balance-sheet' | 'profit-loss' | 'cash-flow' | 'trial-balance',
    params: ReportParams
  ): Promise<Blob> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());
    if (params.currency) queryParams.set('currency', params.currency);

    const response = await fetch(
      `${API_BASE_URL}/finance/${reportType}/export/excel?${queryParams.toString()}`,
      {
        credentials: 'include',
        headers: {
          Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Export failed: ${response.statusText}`);
    }

    return response.blob();
  }

  // Get Financial Ratios
  static async getFinancialRatios(params: ReportParams): Promise<{
    liquidity: {
      currentRatio: number;
      quickRatio: number;
      cashRatio: number;
    };
    profitability: {
      grossMargin: number;
      operatingMargin: number;
      netMargin: number;
      returnOnAssets: number;
      returnOnEquity: number;
    };
    leverage: {
      debtToEquity: number;
      debtToAssets: number;
      interestCoverage: number;
    };
    efficiency: {
      assetTurnover: number;
      receivablesTurnover: number;
      inventoryTurnover: number;
      payablesTurnover: number;
    };
  }> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());

    return this.request(`/finance/reports/financial-ratios?${queryParams.toString()}`);
  }

  // Get Budget vs Actual Comparison
  static async getBudgetVsActual(params: ReportParams): Promise<{
    periodStart: Date;
    periodEnd: Date;
    categories: {
      name: string;
      budget: number;
      actual: number;
      variance: number;
      variancePercent: number;
      status: 'on-track' | 'over-budget' | 'under-budget';
    }[];
    totalBudget: number;
    totalActual: number;
    totalVariance: number;
  }> {

    const queryParams = new URLSearchParams();
    queryParams.set('startDate', params.startDate.toISOString());
    queryParams.set('endDate', params.endDate.toISOString());

    return this.request(`/finance/reports/budget-variance?${queryParams.toString()}`);
  }
}

// Export singleton instance
export const financialReportsService = FinancialReportsService;
