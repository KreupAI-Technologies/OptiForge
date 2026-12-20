/**
 * Financial statements read from the posted general ledger
 * (GET /finance/reports/*), and their PDF / Excel / CSV copies
 * (GET /finance/{statement}/export/{format}). Dates are local calendar days,
 * YYYY-MM-DD.
 */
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

export type StatementName = 'profit-loss' | 'balance-sheet' | 'cash-flow' | 'trial-balance';
export type ExportFormat = 'pdf' | 'excel' | 'csv';

const day = (d: string | Date) => localDay(d);

async function get<T>(path: string, params: Record<string, string | undefined>): Promise<T> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v);
  const res = await fetch(`${API_BASE_URL}${path}${q.toString() ? `?${q}` : ''}`, {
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

  /** A PDF, Excel or CSV copy of a statement, with the same figures as the screen. */
  static async exportStatement(
    statement: StatementName,
    format: ExportFormat,
    p: { startDate?: string | Date; endDate: string | Date },
  ): Promise<Blob> {
    const q = new URLSearchParams();
    if (p.startDate) q.set('startDate', day(p.startDate));
    q.set(statement === 'balance-sheet' ? 'asOfDate' : 'endDate', day(p.endDate));
    const res = await fetch(`${API_BASE_URL}/finance/${statement}/export/${format}?${q}`, { credentials: 'include' });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return res.blob();
  }
}

export const financialReportsService = FinancialReportsService;
