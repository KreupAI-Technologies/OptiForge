/**
 * Financial statements read from the posted general ledger
 * (GET /finance/reports/*), and their PDF / Excel / CSV copies
 * (GET /finance/{statement}/export/{format}). Dates are local calendar days,
 * YYYY-MM-DD.
 */
import { sessionFetch } from '@/lib/session';
import { localDay } from '@/lib/local-day';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export interface Pair {
  current: number;
  previous: number;
}

export interface StatementLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  amount: number;
  previousAmount: number;
  variance: number;
  variancePercent: number | null;
}

export interface StatementSection {
  key: string;
  name: string;
  items: StatementLine[];
  total: number;
  previousTotal: number;
  variance: number;
  variancePercent: number | null;
}

export interface ProfitLoss {
  reportType: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  comparePeriod: { start: string; end: string };
  sections: {
    revenue: StatementSection;
    costOfGoodsSold: StatementSection;
    operatingExpenses: StatementSection;
    otherIncome: StatementSection;
    financialExpenses: StatementSection;
    otherExpenses: StatementSection;
  };
  grossProfit: Pair;
  operatingProfit: Pair;
  netProfit: Pair;
  totalIncome: Pair;
  totalExpenses: number;
  margins: Record<'gross' | 'operating' | 'net', { current: number | null; previous: number | null }>;
}

export interface BalanceSheet {
  reportType: string;
  currency: string;
  asOfDate: string;
  compareAsOfDate: string;
  sections: {
    currentAssets: StatementSection;
    nonCurrentAssets: StatementSection;
    currentLiabilities: StatementSection;
    nonCurrentLiabilities: StatementSection;
    equity: StatementSection;
  };
  totalAssets: Pair;
  totalLiabilities: Pair;
  totalEquity: Pair;
  totalLiabilitiesAndEquity: Pair;
  difference: number;
  isBalanced: boolean;
}

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';
  accountSubType: string | null;
  openingDebit: number;
  openingCredit: number;
  periodDebit: number;
  periodCredit: number;
  closingDebit: number;
  closingCredit: number;
}

export interface TrialBalance {
  reportType: string;
  currency: string;
  startDate: string;
  asOfDate: string;
  data: TrialBalanceRow[];
  totals: Omit<TrialBalanceRow, 'accountId' | 'accountCode' | 'accountName' | 'accountType' | 'accountSubType'>;
  difference: number;
  isBalanced: boolean;
}

export interface CashFlowItem {
  accountId: string | null;
  accountCode: string;
  accountName: string;
  inflow: number;
  outflow: number;
  net: number;
}

export interface CashFlowActivity {
  key: 'operating' | 'investing' | 'financing';
  name: string;
  items: CashFlowItem[];
  inflow: number;
  outflow: number;
  net: number;
}

export interface CashFlow {
  reportType: string;
  method: 'direct';
  currency: string;
  periodStart: string;
  periodEnd: string;
  cashAccounts: { accountId: string; accountCode: string; accountName: string; opening: number; closing: number }[];
  openingCash: number;
  closingCash: number;
  netChange: number;
  activities: { operating: CashFlowActivity; investing: CashFlowActivity; financing: CashFlowActivity };
  reconciles: boolean;
}

export interface CashForecastAssumptions {
  horizonDays: number;
  bucket: 'week' | 'month';
  collectionEfficiency: number;
  collectionDelayDays: number;
  paymentDelayDays: number;
  includeRunRate: boolean;
}

export interface CashForecastPeriod {
  start: string;
  end: string;
  label: string;
  openingBalance: number;
  receipts: number;
  supplierPayments: number;
  otherPayments: number;
  payments: number;
  netCashFlow: number;
  closingBalance: number;
  status: 'surplus' | 'deficit' | 'critical';
}

export interface ExpectedItem {
  documentNumber: string;
  partyName: string;
  dueDate: string;
  expectedDate: string;
  amount: number;
}

export interface CashForecast {
  today: string;
  assumptions: CashForecastAssumptions;
  runRate: { perDay: number; from: string; to: string; days: number } | null;
  openReceivables: number;
  openPayables: number;
  periods: CashForecastPeriod[];
  totals: {
    openingBalance: number;
    receipts: number;
    payments: number;
    closingBalance: number;
    receivablesAfterHorizon: number;
    payablesAfterHorizon: number;
    uncollectedReceivables: number;
  };
  lowestBalance: { period: string; amount: number } | null;
  firstShortfall: { period: string; amount: number } | null;
  expectedReceipts: ExpectedItem[];
  expectedPayments: ExpectedItem[];
}

type N = number | null;
export interface FinancialRatios {
  periodStart: string;
  asOfDate: string;
  liquidity: { currentRatio: N; quickRatio: N; cashRatio: N; workingCapital: number };
  profitability: { grossMargin: N; operatingMargin: N; netMargin: N; returnOnAssets: N; returnOnEquity: N };
  leverage: { debtToEquity: N; debtRatio: N; equityRatio: N; interestCover: N };
  efficiency: { assetTurnover: N; inventoryTurnover: N; daysInventory: N; daysSalesOutstanding: N; daysPayableOutstanding: N };
  basis: { revenue: number; netProfit: number; totalAssets: number; totalLiabilities: number; equity: number };
}

export interface LedgerEntry {
  id: string;
  date: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  transactionNumber: string;
  referenceNumber: string | null;
  referenceType: string | null;
  transactionType: string;
  journalEntryId: string | null;
  description: string;
  partyName: string | null;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface GeneralLedgerReport {
  currency: string;
  periodStart: string;
  periodEnd: string;
  accounts: {
    accountId: string;
    accountCode: string;
    accountName: string;
    accountType: string;
    openingBalance: number;
    totalDebit: number;
    totalCredit: number;
    closingBalance: number;
    transactions: number;
  }[];
  entries: LedgerEntry[];
  truncated: boolean;
}

export interface CustomerRevenue {
  partyId: string;
  partyName: string;
  invoices: number;
  creditNotes: number;
  revenue: number;
  tax: number;
  previous: number;
  growth: number | null;
  share: number | null;
}

export interface RevenueByCustomer {
  periodStart: string;
  periodEnd: string;
  comparePeriod: { start: string; end: string };
  customers: CustomerRevenue[];
  totals: { revenue: number; previous: number; growth: number | null; tax: number; invoices: number; creditNotes: number; customers: number };
}

export interface CustomerDocuments {
  periodStart: string;
  periodEnd: string;
  partyId: string;
  partyName: string | null;
  documents: {
    id: string;
    invoiceNumber: string;
    invoiceType: string;
    invoiceDate: string;
    dueDate: string | null;
    status: string;
    subtotal: number;
    tax: number;
    total: number;
    balance: number;
  }[];
}

export interface MonthlyTrend {
  type: string;
  periodStart: string;
  periodEnd: string;
  months: string[];
  lines: { accountId: string; accountCode: string; accountName: string; values: number[]; total: number }[];
  totals: number[];
  total: number;
  lastMonthChange: number | null;
}

export interface CostCenterReport {
  periodStart: string;
  periodEnd: string;
  noCostCenter: string;
  costCenters: {
    code: string;
    name: string;
    manager: string | null;
    income: number;
    expense: number;
    net: number;
    budget: number;
    variance: number;
    utilization: number | null;
  }[];
  totals: { income: number; expense: number; budget: number; unassignedExpense: number };
}

export interface TaxSummary {
  periodStart: string;
  periodEnd: string;
  accounts: {
    accountId: string;
    accountCode: string;
    accountName: string;
    group: string;
    side: 'payable' | 'recoverable';
    opening: number;
    debit: number;
    credit: number;
    closing: number;
  }[];
  summary: { gstOutput: number; gstInput: number; netGstPayable: number; tdsDeducted: number; tdsSuffered: number };
}

export interface BudgetVariance {
  budget: { id: string; code: string; name: string; status: string };
  periodStart: string;
  periodEnd: string;
  data: {
    accountId: string;
    accountCode: string;
    accountName: string;
    accountType: string | null;
    budgeted: number;
    actual: number;
    variance: number;
    variancePercent: number | null;
    utilization: number | null;
    favourable: boolean;
  }[];
  totals: { budgeted: number; actual: number; variance: number; utilization: number | null };
}

export type StatementName = 'profit-loss' | 'balance-sheet' | 'cash-flow' | 'trial-balance';
export type ExportFormat = 'pdf' | 'excel' | 'csv';

const day = (d: string | Date) => localDay(d);

async function get<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const res = await sessionFetch(`${API_BASE_URL}${path}${q.toString() ? `?${q}` : ''}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = await res.json();
      message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message || message;
    } catch {
      /* not JSON */
    }
    throw new Error(message || `Request failed (${res.status})`);
  }
  return res.json();
}

export class FinancialReportsService {
  static getProfitLoss(p: { startDate?: string | Date; endDate: string | Date; compareStartDate?: string; compareEndDate?: string }) {
    return get<ProfitLoss>('/finance/reports/profit-loss', {
      startDate: p.startDate ? day(p.startDate) : undefined,
      endDate: day(p.endDate),
      compareStartDate: p.compareStartDate,
      compareEndDate: p.compareEndDate,
    });
  }

  static getBalanceSheet(p: { asOfDate: string | Date; compareAsOfDate?: string }) {
    return get<BalanceSheet>('/finance/reports/balance-sheet', {
      asOfDate: day(p.asOfDate),
      compareAsOfDate: p.compareAsOfDate,
    });
  }

  static getCashFlow(p: { startDate?: string | Date; endDate: string | Date }) {
    return get<CashFlow>('/finance/reports/cash-flow', {
      startDate: p.startDate ? day(p.startDate) : undefined,
      endDate: day(p.endDate),
    });
  }

  static getTrialBalance(p: { startDate?: string | Date; endDate: string | Date; includeZeroBalances?: boolean }) {
    return get<TrialBalance>('/finance/reports/trial-balance', {
      startDate: p.startDate ? day(p.startDate) : undefined,
      asOfDate: day(p.endDate),
      includeZeroBalances: p.includeZeroBalances ? 'true' : undefined,
    });
  }

  static getRevenueByCustomer(p: { startDate?: string; endDate: string }) {
    return get<RevenueByCustomer>('/finance/reports/revenue-by-customer', p);
  }

  static getCustomerDocuments(partyId: string, p: { startDate?: string; endDate: string }) {
    return get<CustomerDocuments>(`/finance/reports/revenue-by-customer/${encodeURIComponent(partyId)}`, p);
  }

  static getMonthlyTrend(p: { type: 'Income' | 'Expense'; months?: number; endDate?: string }) {
    return get<MonthlyTrend>('/finance/reports/monthly-trend', {
      type: p.type,
      months: p.months ? String(p.months) : undefined,
      endDate: p.endDate,
    });
  }

  static getCostCenters(p: { startDate?: string; endDate: string }) {
    return get<CostCenterReport>('/finance/reports/cost-centers', p);
  }

  static getTaxSummary(p: { startDate?: string; endDate: string }) {
    return get<TaxSummary>('/finance/reports/tax-summary', p);
  }

  static getBudgetVariance(budgetId: string) {
    return get<BudgetVariance>('/finance/reports/budget-variance', { budgetId });
  }

  static getGeneralLedger(p: { accountId?: string; costCenter?: string; startDate?: string; endDate: string }) {
    return get<GeneralLedgerReport>('/finance/reports/general-ledger-report', {
      costCenter: p.costCenter,
      accountId: p.accountId,
      startDate: p.startDate,
      endDate: p.endDate,
    });
  }

  /** Cash forecast from open invoices, the cash balance and the recent run rate of other payments. */
  static getCashForecast(a: CashForecastAssumptions) {
    return get<CashForecast>('/finance/cash-forecast', {
      horizonDays: String(a.horizonDays),
      bucket: a.bucket,
      collectionEfficiency: String(a.collectionEfficiency),
      collectionDelayDays: String(a.collectionDelayDays),
      paymentDelayDays: String(a.paymentDelayDays),
      includeRunRate: a.includeRunRate ? 'true' : 'false',
    });
  }

  static getRatios(p: { startDate?: string; asOfDate: string }) {
    return get<FinancialRatios>('/finance/reports/financial-ratios', { startDate: p.startDate, asOfDate: p.asOfDate });
  }

  /** A PDF, Excel or CSV copy of a statement, with the same figures as the screen. */
  static async exportStatement(
    statement: StatementName,
    format: ExportFormat,
    p: { startDate?: string | Date; endDate: string | Date },
  ): Promise<Blob> {
    const q = new URLSearchParams();
    if (p.startDate) q.set('startDate', day(p.startDate));
    q.set(statement === 'balance-sheet' ? 'asOfDate' : 'endDate', day(p.endDate));
    const res = await sessionFetch(`${API_BASE_URL}/finance/${statement}/export/${format}?${q}`, { credentials: 'include' });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.blob();
  }
}

export const financialReportsService = FinancialReportsService;
