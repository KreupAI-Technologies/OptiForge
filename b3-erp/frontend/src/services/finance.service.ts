/**
 * Finance Service
 * Handles dashboard statistics and chart of accounts
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Type Definitions
// ============================================================================

/** Values stored by the backend (chart_of_accounts.accountType). */
export enum AccountType {
  ASSET = 'Asset',
  LIABILITY = 'Liability',
  EQUITY = 'Equity',
  REVENUE = 'Income',
  EXPENSE = 'Expense',
}

/** Screen status; the API stores isActive. */
export enum AccountStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

/** Default sub-type and normal balance per account type (chart_of_accounts rules). */
const ACCOUNT_DEFAULTS: Record<AccountType, { subType: string; balance: 'Debit' | 'Credit' }> = {
  [AccountType.ASSET]: { subType: 'Current Asset', balance: 'Debit' },
  [AccountType.LIABILITY]: { subType: 'Current Liability', balance: 'Credit' },
  [AccountType.EQUITY]: { subType: 'Reserves', balance: 'Credit' },
  [AccountType.REVENUE]: { subType: 'Operating Income', balance: 'Credit' },
  [AccountType.EXPENSE]: { subType: 'Operating Expense', balance: 'Debit' },
};

/** Accepts 'ASSET', 'asset', 'Asset', 'revenue', 'Income'... */
export function toAccountType(v: unknown): AccountType {
  const k = String(v ?? '').trim().toLowerCase();
  if (k === 'liability') return AccountType.LIABILITY;
  if (k === 'equity') return AccountType.EQUITY;
  if (k === 'revenue' || k === 'income') return AccountType.REVENUE;
  if (k === 'expense') return AccountType.EXPENSE;
  return AccountType.ASSET;
}

/**
 * Chart-of-accounts row from the API (accountCode, accountName, accountType,
 * currentBalance, parentAccountId, isActive...) with the screen aliases
 * (code, name, type, balance, parentId, status) added.
 */
export function toLedgerAccount(raw: any): Account & Record<string, any> {
  return {
    ...raw,
    code: String(raw?.accountCode ?? raw?.code ?? ''),
    name: String(raw?.accountName ?? raw?.name ?? ''),
    type: toAccountType(raw?.accountType ?? raw?.type),
    parentId: raw?.parentAccountId ?? raw?.parentId ?? undefined,
    balance: Number(raw?.currentBalance ?? raw?.balance ?? 0) || 0,
    currency: raw?.currency ?? 'INR',
    isReconcilable: Boolean(raw?.requiresReconciliation ?? raw?.isReconcilable),
    isBankAccount: String(raw?.accountSubType ?? '').toLowerCase().includes('bank'),
    status: raw?.isActive === false ? AccountStatus.INACTIVE : AccountStatus.ACTIVE,
    children: Array.isArray(raw?.children) ? raw.children.map(toLedgerAccount) : undefined,
  };
}

export interface Account {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  parentId?: string;
  description?: string;
  balance: number;
  currency: string;
  isReconcilable: boolean;
  isBankAccount: boolean;
  status: AccountStatus;
  createdAt: Date;
  updatedAt: Date;
  children?: Account[];
}

export interface DashboardAgingSlice {
  period: string;
  amount: number;
  percentage: number;
}

export interface DashboardAgingSummary {
  total: number;
  overdue: number;
  overduePercentage: number;
  averageDays: number | null;
  parties: number;
  aging: DashboardAgingSlice[];
}

export interface DashboardAlert {
  id: string;
  type: 'warning' | 'info' | 'error';
  priority: 'high' | 'medium' | 'low';
  title: string;
  message: string;
  href?: string;
}

/** GET /finance/dashboard-stats: figures from the posted ledger for a period. */
export interface FinanceDashboardStats {
  from: string;
  to: string;
  lastUpdated: string;
  overview: {
    totalRevenue: number;
    totalExpenses: number;
    netProfit: number;
    profitMargin: number;
    totalAssets: number;
    totalLiabilities: number;
    equity: number;
    workingCapital: number;
    currentRatio: number | null;
    quickRatio: number | null;
    debtToEquity: number | null;
    returnOnAssets: number | null;
    returnOnEquity: number | null;
  };
  cashPosition: {
    totalCash: number;
    openingCash: number;
    change: number | null;
    accounts: Array<{ id: string; code: string; name: string; balance: number }>;
  };
  accountsReceivable: DashboardAgingSummary;
  accountsPayable: DashboardAgingSummary;
  profitability: {
    grossProfit: number;
    grossMargin: number;
    operatingProfit: number;
    operatingMargin: number;
    netProfit: number;
    netMargin: number;
    financialExpenses: number;
  };
  cashFlowData: Array<{ month: string; operating: number; investing: number; financing: number; net: number }>;
  revenueByCategory: Array<{ name: string; value: number; percentage: number }>;
  expenseByCategory: Array<{ name: string; value: number; percentage: number }>;
  kpiTrends: Array<{ month: string; revenue: number; profit: number; margin: number; cashFlow: number }>;
  alerts: DashboardAlert[];
  recentJournals: Array<{
    id: string;
    journalNumber: string;
    date: string;
    description: string;
    source: string;
    reference: string | null;
    amount: number;
  }>;
}

export interface RecentTransaction {
  id: string;
  date: Date;
  description: string;
  amount: number;
  type: 'credit' | 'debit';
  accountName: string;
}

export interface MonthlyData {
  month: string;
  amount: number;
}

export interface CategoryData {
  category: string;
  amount: number;
  percentage: number;
}

export interface CreateAccountDto {
  code: string;
  name: string;
  type: AccountType;
  /** One of the ledger's sub-types; defaults per type. */
  subType?: string;
  parentId?: string;
  description?: string;
  currency?: string;
  isReconcilable?: boolean;
  allowPosting?: boolean;
  isActive?: boolean;
}

export interface UpdateAccountDto {
  name?: string;
  subType?: string;
  description?: string;
  status?: AccountStatus;
  isReconcilable?: boolean;
  allowPosting?: boolean;
  currency?: string;
}

const dropUndefined = (o: Record<string, unknown>) => {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
};

export interface StatutoryComplianceReport {
  companyId: string;
  reportType: string;
  period: { startDate: string; endDate: string };
  totalLiability: number;
  transactions: number;
  isCompliant: boolean;
  generatedAt: Date;
}

// ============================================================================
// Integration & expense-claim types
// ============================================================================

export interface FinanceIntegration {
  id: string;
  name: string;
  type: string;
  provider?: string | null;
  status: string;
  connectionType?: string;
  connection_type?: string;
  frequency?: string;
  lastSync?: string | null;
  last_sync?: string | null;
  nextSync?: string | null;
  next_sync?: string | null;
  dataFlow?: string;
  data_flow?: string;
  version?: string | null;
  endpoint?: string | null;
}

export interface ExpenseClaimDetail {
  id: string;
  claimNumber?: string;
  employeeId?: string;
  employeeName?: string;
  claimDate?: string;
  totalAmount?: number | string;
  category?: string;
  description?: string;
  status?: string;
  approvedBy?: string | null;
  approvedDate?: string | null;
  paidDate?: string | null;
  paidBy?: string | null;
  paymentReference?: string | null;
  rejectionReason?: string | null;
}

// ============================================================================
// Finance Service
// ============================================================================

export class FinanceService {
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
      // Prefer the backend's own explanation (validation and business rules).
      let detail = '';
      try {
        const body = await response.clone().json();
        detail = Array.isArray(body?.message) ? body.message.join(', ') : body?.message ?? '';
      } catch {
        /* not JSON */
      }
      throw new Error(detail || `API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // Fixed-asset depreciation
  /**
   * Books one month's depreciation for every active asset in a monthly
   * financial period (default: the period covering today) and posts it to
   * the ledger. Running the same period again books nothing new.
   */
  static async runDepreciation(periodId?: string): Promise<{
    periodId: string;
    periodName: string;
    processed: number;
    alreadyDone: number;
    skipped: number;
    totalDepreciation: number;
    runDate: string;
  }> {
    const query = periodId ? `?periodId=${encodeURIComponent(periodId)}` : '';
    return this.request(`/finance/fixed-assets/depreciation/run${query}`, { method: 'POST' });
  }

  /** An extra depreciation adjustment (on top of the period run), posted to the ledger. */
  static async manualDepreciationEntry(
    assetCode: string,
    amount: number,
    note?: string,
  ): Promise<any> {
    return this.request('/finance/fixed-assets/depreciation/manual-entry', {
      method: 'POST',
      body: JSON.stringify({ assetCode, amount, note }),
    });
  }

  // Dashboard Statistics
  static async getDashboardStats(range: { from?: string; to?: string } = {}): Promise<FinanceDashboardStats> {
    const q = new URLSearchParams();
    if (range.from) q.set('from', range.from);
    if (range.to) q.set('to', range.to);
    const qs = q.toString();
    return this.request<FinanceDashboardStats>(`/finance/dashboard-stats${qs ? `?${qs}` : ''}`);
  }


  // Chart of Accounts Methods
  static async getChartOfAccounts(filters?: {
    type?: AccountType;
    status?: AccountStatus;
    search?: string;
  }): Promise<Account[]> {
    const queryParams = new URLSearchParams();
    if (filters?.type) queryParams.set('accountType', filters.type);
    if (filters?.status) queryParams.set('isActive', String(filters.status === AccountStatus.ACTIVE));

    const raw = await this.request<any[]>(`/finance/chart-of-accounts?${queryParams.toString()}`);
    const rows = (Array.isArray(raw) ? raw : []).map(toLedgerAccount);
    const q = filters?.search?.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((a) => `${a.code} ${a.name}`.toLowerCase().includes(q));
  }

  static async getAccountById(id: string): Promise<Account> {
    return toLedgerAccount(await this.request<any>(`/finance/chart-of-accounts/${id}`));
  }

  static async getAccountByCode(code: string): Promise<Account> {
    return toLedgerAccount(await this.request<any>(`/finance/chart-of-accounts/code/${code}`));
  }

  static async getAccountsByType(type: AccountType): Promise<Account[]> {
    const rows = await this.request<any[]>(`/finance/chart-of-accounts/type/${type}`);
    return (Array.isArray(rows) ? rows : []).map(toLedgerAccount);
  }

  static async createAccount(data: CreateAccountDto): Promise<Account> {
    const type = toAccountType(data.type);
    const body = dropUndefined({
      accountCode: data.code,
      accountName: data.name,
      accountType: type,
      accountSubType: data.subType || ACCOUNT_DEFAULTS[type].subType,
      normalBalance: ACCOUNT_DEFAULTS[type].balance,
      parentAccountId: data.parentId,
      description: data.description,
      currency: data.currency,
      requiresReconciliation: data.isReconcilable,
      allowPosting: data.allowPosting,
      isActive: data.isActive,
    });
    return this.request<Account>('/finance/chart-of-accounts', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  static async updateAccount(id: string, data: UpdateAccountDto): Promise<Account> {
    const body = dropUndefined({
      accountName: data.name,
      accountSubType: data.subType,
      description: data.description,
      isActive: data.status === undefined ? undefined : String(data.status).toUpperCase() === AccountStatus.ACTIVE,
      requiresReconciliation: data.isReconcilable,
      allowPosting: data.allowPosting,
      currency: data.currency,
    });
    return this.request<Account>(`/finance/chart-of-accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  static async deleteAccount(id: string): Promise<void> {
    await this.request<void>(`/finance/chart-of-accounts/${id}`, {
      method: 'DELETE',
    });
  }

  // Hierarchical Chart of Accounts
  static async getChartOfAccountsTree(): Promise<Account[]> {
    const rows = await this.request<any[]>('/finance/chart-of-accounts/tree');
    return (Array.isArray(rows) ? rows : []).map(toLedgerAccount);
  }

  // Statutory Reporting
  // Financial Reports
  // Backend returns an envelope: { reportType, data: [...], generatedAt }.
  // Returns the raw `data` array (may be empty) for the caller to transform.
  static async getTrialBalanceReport(params?: {
    periodId?: string;
    asOfDate?: string;
    includeZeroBalances?: boolean;
  }): Promise<any[]> {
    const queryParams = new URLSearchParams();
    if (params?.periodId) queryParams.set('periodId', params.periodId);
    if (params?.asOfDate) queryParams.set('asOfDate', params.asOfDate);
    if (params?.includeZeroBalances) queryParams.set('includeZeroBalances', 'true');
    const qs = queryParams.toString();
    const res = await this.request<any>(`/finance/reports/trial-balance${qs ? `?${qs}` : ''}`);
    return Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
  }

  // Receivables Aging (analytics — aggregates existing invoices, no new table)
  // Backend envelope: { reportType, asOfDate, data: [...], summary, generatedAt }.
  static async getReceivablesAging(params?: {
    asOfDate?: string;
    partyId?: string;
  }): Promise<{ data: any[]; summary: any }> {
    const queryParams = new URLSearchParams();
    if (params?.asOfDate) queryParams.set('asOfDate', params.asOfDate);
    if (params?.partyId) queryParams.set('partyId', params.partyId);
    const qs = queryParams.toString();
    const res = await this.request<any>(
      `/finance/reports/receivables-aging${qs ? `?${qs}` : ''}`,
    );
    return {
      data: Array.isArray(res?.data) ? res.data : [],
      summary: res?.summary ?? null,
    };
  }

  // Job Cost Sheets (config/tracking list — backed by job_cost_sheets table)
  static async getJobCostSheets(filters?: {
    status?: string;
    projectType?: string;
    search?: string;
  }): Promise<any[]> {
    const queryParams = new URLSearchParams();
    if (filters?.status && filters.status !== 'All') queryParams.set('status', filters.status);
    if (filters?.projectType && filters.projectType !== 'All') queryParams.set('projectType', filters.projectType);
    if (filters?.search) queryParams.set('search', filters.search);
    const qs = queryParams.toString();
    return this.request<any[]>(`/finance/cost-sheets${qs ? `?${qs}` : ''}`);
  }

  static async getJobCostSheet(id: string): Promise<any> {
    return this.request<any>(`/finance/cost-sheets/${id}`);
  }

  static async createJobCostSheet(data: any): Promise<any> {
    return this.request<any>('/finance/cost-sheets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateJobCostSheet(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/cost-sheets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteJobCostSheet(id: string): Promise<void> {
    await this.request<void>(`/finance/cost-sheets/${id}`, { method: 'DELETE' });
  }

  // Budgets (finance/budgets)
  static async getBudgets(filters?: {
    status?: string;
    budgetType?: string;
    department?: string;
    search?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.budgetType && filters.budgetType !== 'all') q.set('budgetType', filters.budgetType);
    if (filters?.department && filters.department !== 'all') q.set('department', filters.department);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString();
    return this.request<any[]>(`/finance/budgets${qs ? `?${qs}` : ''}`);
  }

  static async getBudget(id: string): Promise<any> {
    return this.request<any>(`/finance/budgets/${id}`);
  }

  static async createBudget(data: any): Promise<any> {
    return this.request<any>('/finance/budgets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateBudget(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/budgets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /** Roll one year's budgets into another year as Draft copies. */
  static async copyBudgetYear(data: { fromYear: number; toYear: number; upliftPercent?: number }): Promise<{ created: any[] }> {
    return this.request<{ created: any[] }>('/finance/budgets/copy-year', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async deleteBudget(id: string): Promise<void> {
    await this.request<void>(`/finance/budgets/${id}`, { method: 'DELETE' });
  }

  // Fixed Assets (finance/fixed-assets)
  static async getFixedAssets(filters?: {
    status?: string;
    category?: string;
    search?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.category && filters.category !== 'all') q.set('category', filters.category);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString();
    return this.request<any[]>(`/finance/fixed-assets${qs ? `?${qs}` : ''}`);
  }

  static async getFixedAssetsSummary(): Promise<any> {
    return this.request<any>('/finance/fixed-assets/summary');
  }

  static async getFixedAsset(id: string): Promise<any> {
    return this.request<any>(`/finance/fixed-assets/${id}`);
  }

  static async createFixedAsset(data: any): Promise<any> {
    return this.request<any>('/finance/fixed-assets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateFixedAsset(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/fixed-assets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteFixedAsset(id: string): Promise<void> {
    await this.request<void>(`/finance/fixed-assets/${id}`, { method: 'DELETE' });
  }

  // Cost Centers (finance/cost-centers)
  static async getCostCenters(filters?: {
    department?: string;
    isActive?: string;
    search?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.department && filters.department !== 'all') q.set('department', filters.department);
    if (filters?.isActive) q.set('isActive', filters.isActive);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString();
    return this.request<any[]>(`/finance/cost-centers${qs ? `?${qs}` : ''}`);
  }

  static async getCostCenter(id: string): Promise<any> {
    return this.request<any>(`/finance/cost-centers/${id}`);
  }

  static async createCostCenter(data: any): Promise<any> {
    return this.request<any>('/finance/cost-centers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateCostCenter(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/cost-centers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteCostCenter(id: string): Promise<void> {
    await this.request<void>(`/finance/cost-centers/${id}`, { method: 'DELETE' });
  }

  // Tax Masters (finance/tax-masters)
  static async getTaxMasters(filters?: {
    taxType?: string;
    taxCategory?: string;
    isActive?: string;
    search?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.taxType && filters.taxType !== 'all') q.set('taxType', filters.taxType);
    if (filters?.taxCategory && filters.taxCategory !== 'all') q.set('taxCategory', filters.taxCategory);
    if (filters?.isActive) q.set('isActive', filters.isActive);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString();
    return this.request<any[]>(`/finance/tax-masters${qs ? `?${qs}` : ''}`);
  }

  static async getTaxMaster(id: string): Promise<any> {
    return this.request<any>(`/finance/tax-masters/${id}`);
  }

  static async createTaxMaster(data: any): Promise<any> {
    return this.request<any>('/finance/tax-masters', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateTaxMaster(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/tax-masters/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteTaxMaster(id: string): Promise<void> {
    await this.request<void>(`/finance/tax-masters/${id}`, { method: 'DELETE' });
  }

  // Cash dashboard analytics (finance/cash)
  static async getCashDashboard(): Promise<any> {
    return this.request<any>('/finance/cash/dashboard');
  }

  // Payables Aging (analytics — envelope: { data:[], summary })
  static async getPayablesAging(params?: {
    asOfDate?: string;
    partyId?: string;
  }): Promise<{ data: any[]; summary: any }> {
    const q = new URLSearchParams();
    if (params?.asOfDate) q.set('asOfDate', params.asOfDate);
    if (params?.partyId) q.set('partyId', params.partyId);
    const qs = q.toString();
    const res = await this.request<any>(
      `/finance/reports/payables-aging${qs ? `?${qs}` : ''}`,
    );
    return {
      data: Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [],
      summary: res?.summary ?? null,
    };
  }

  // Cash Flow report (analytics — envelope: { reportType, data:[], generatedAt })
  static async getCashFlowReport(params?: {
    periodId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<any> {
    const q = new URLSearchParams();
    if (params?.periodId) q.set('periodId', params.periodId);
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    const qs = q.toString();
    return this.request<any>(`/finance/reports/cash-flow${qs ? `?${qs}` : ''}`);
  }

  // Receivables (AR customer accounts) list
  static async getReceivables(filters?: {
    status?: string;
    riskRating?: string;
    search?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.riskRating && filters.riskRating !== 'all') q.set('riskRating', filters.riskRating);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString();
    const res = await this.request<any>(`/finance/receivables${qs ? `?${qs}` : ''}`);
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  // Account ledger transactions (chart-of-accounts/:id/transactions)
  // Backend envelope: { accountId, accountCode, accountName, transactions:[], summary }.
  static async getAccountTransactions(id: string): Promise<any> {
    return this.request<any>(`/finance/chart-of-accounts/${id}/transactions`);
  }

  // Journal Entries (accounting) detail pages
  static async getJournalEntries(): Promise<any[]> {
    const res = await this.request<any>('/finance/journal-entries');
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  static async getJournalEntry(id: string): Promise<any> {
    return this.request<any>(`/finance/journal-entries/${id}`);
  }

  static async createJournalEntry(data: any): Promise<any> {
    return this.request<any>('/finance/journal-entries', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async getJournalTemplates(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/journal-entries/templates'));
  }

  static async submitJournalEntry(id: string): Promise<any> {
    return this.request<any>(`/finance/journal-entries/${id}/submit`, { method: 'POST' });
  }

  static async updateJournalEntry(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/journal-entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Invoices list (finance/invoices) — supports invoiceType/status/party filters
  static async getInvoices(filters?: {
    invoiceType?: string;
    status?: string;
    partyId?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.invoiceType) q.set('invoiceType', filters.invoiceType);
    if (filters?.status) q.set('status', filters.status);
    if (filters?.partyId) q.set('partyId', filters.partyId);
    const qs = q.toString();
    const res = await this.request<any>(`/finance/invoices${qs ? `?${qs}` : ''}`);
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  // Invoices detail pages
  static async getInvoice(id: string): Promise<any> {
    return this.request<any>(`/finance/invoices/${id}`);
  }

  static async deleteInvoice(id: string): Promise<void> {
    await this.request<void>(`/finance/invoices/${id}`, { method: 'DELETE' });
  }

  // Payables (AP vendor accounts) list
  /** Posted documents a party still owes or is owed (finance invoices and procurement supplier invoices). */
  static async getPaymentOpenItems(
    partyId: string,
    side: 'Customer' | 'Vendor',
  ): Promise<Array<{
    id: string;
    number: string;
    source: string;
    invoiceDate: string;
    dueDate: string;
    totalAmount: number;
    paidAmount: number;
    balanceAmount: number;
    currency?: string;
  }>> {
    const q = new URLSearchParams({ partyId, side });
    const res = await this.request<any>(`/finance/payments/open-items?${q.toString()}`);
    return Array.isArray(res) ? res : [];
  }

  /** Bank accounts a payment can go through; none chosen = the default bank posting account. */
  static async getPaymentBankAccounts(): Promise<Array<{
    id: string;
    accountName: string;
    bankName: string;
    accountNumber: string;
    currency: string;
    hasLedgerAccount: boolean;
  }>> {
    const res = await this.request<any>('/finance/payments/bank-accounts');
    return Array.isArray(res) ? res : [];
  }

  static async getPayables(filters?: {
    status?: string;
    search?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.status && filters.status !== 'all') q.set('status', filters.status);
    if (filters?.search) q.set('search', filters.search);
    const qs = q.toString();
    const res = await this.request<any>(`/finance/payables${qs ? `?${qs}` : ''}`);
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  // Payments detail pages
  static async getPayments(): Promise<any[]> {
    const res = await this.request<any>('/finance/payments');
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  static async getPayment(id: string): Promise<any> {
    return this.request<any>(`/finance/payments/${id}`);
  }

  // Export the Profit & Loss statement as a PDF or Excel document (Blob).
  static async exportProfitLoss(
    format: 'pdf' | 'excel',
    params?: { startDate?: string; endDate?: string; periodId?: string },
  ): Promise<Blob> {
    const qs = new URLSearchParams();
    if (params?.startDate) qs.set('startDate', params.startDate);
    if (params?.endDate) qs.set('endDate', params.endDate);
    if (params?.periodId) qs.set('periodId', params.periodId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this.downloadBlob(`/finance/profit-loss/export/${format}${suffix}`);
  }

  // Payment activity timeline (audit-derived from payment status columns).
  static async getPaymentActivity(id: string): Promise<any[]> {
    const res = await this.request<any>(`/finance/payments/${id}/activity`);
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  // AP vendor accounts (used as the vendor lookup source for payables).
  static async getVendorAccounts(): Promise<any[]> {
    const res = await this.request<any>('/finance/payables');
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  // AR customer accounts (used as the customer lookup source for receivables).
  static async getCustomerAccounts(): Promise<any[]> {
    const res = await this.request<any>('/finance/receivables');
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  static async createPayment(data: any): Promise<any> {
    return this.request<any>('/finance/payments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updatePayment(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/payments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Receivables (AR customer accounts) create
  static async createReceivable(data: any): Promise<any> {
    return this.request<any>('/finance/receivables', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Receivables (AR customer accounts) detail pages
  static async getReceivable(id: string): Promise<any> {
    return this.request<any>(`/finance/receivables/${id}`);
  }

  static async updateReceivable(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/receivables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Payables (AP vendor accounts) create
  static async createPayable(data: any): Promise<any> {
    return this.request<any>('/finance/payables', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Payables (AP vendor accounts) detail pages
  static async getPayable(id: string): Promise<any> {
    return this.request<any>(`/finance/payables/${id}`);
  }

  static async updatePayable(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/payables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Advanced features (settings / feature toggles)
  static async getAdvancedFeatures(): Promise<any[]> {
    const res = await this.request<any>('/finance/advanced-features');
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  static async createAdvancedFeature(data: any): Promise<any> {
    return this.request<any>('/finance/advanced-features', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateAdvancedFeature(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/advanced-features/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // ==========================================================================
  // Reports (reuse existing finance/reports/* aggregation endpoints)
  // ==========================================================================
  private static toArray(res: any): any[] {
    return Array.isArray(res) ? res : (res?.data ?? []);
  }

  static async getFinancialRatios(params?: { periodId?: string; asOfDate?: string }): Promise<any> {
    const q = new URLSearchParams();
    if (params?.periodId) q.set('periodId', params.periodId);
    if (params?.asOfDate) q.set('asOfDate', params.asOfDate);
    return this.request<any>(`/finance/reports/financial-ratios?${q.toString()}`);
  }

  static async getGeneralLedgerReport(params?: {
    accountId?: string;
    startDate?: string;
    endDate?: string;
    periodId?: string;
  }): Promise<any> {
    const q = new URLSearchParams();
    if (params?.accountId) q.set('accountId', params.accountId);
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    if (params?.periodId) q.set('periodId', params.periodId);
    return this.request<any>(`/finance/reports/general-ledger-report?${q.toString()}`);
  }

  static async getProfitLoss(params?: { startDate?: string; endDate?: string; periodId?: string }): Promise<any> {
    const q = new URLSearchParams();
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    if (params?.periodId) q.set('periodId', params.periodId);
    return this.request<any>(`/finance/reports/profit-loss?${q.toString()}`);
  }

  static async getBalanceSheet(asOfDate: string): Promise<any> {
    return this.request<any>(`/finance/reports/balance-sheet?asOfDate=${encodeURIComponent(asOfDate)}`);
  }

  static async getAdvancedDashboard(): Promise<any> {
    return this.request<any>('/finance/advanced/dashboard');
  }

  // ==========================================================================
  // Costing operations (standard costs, variance, WIP, profit centers)
  // ==========================================================================
  static async getStandardCosts(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/standard-costs'));
  }
  static async getStandardCost(id: string): Promise<any> {
    return this.request<any>(`/finance/standard-costs/${id}`);
  }
  static async createStandardCost(data: any): Promise<any> {
    return this.request<any>('/finance/standard-costs', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateStandardCost(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/standard-costs/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteStandardCost(id: string): Promise<void> {
    await this.request<any>(`/finance/standard-costs/${id}`, { method: 'DELETE' });
  }

  static async getVarianceAnalysis(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/variance-analysis'));
  }
  static async getVariance(id: string): Promise<any> {
    return this.request<any>(`/finance/variance-analysis/${id}`);
  }
  static async createVariance(data: any): Promise<any> {
    return this.request<any>('/finance/variance-analysis', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateVariance(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/variance-analysis/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteVariance(id: string): Promise<void> {
    await this.request<any>(`/finance/variance-analysis/${id}`, { method: 'DELETE' });
  }

  static async getWipAccounting(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/wip-accounting'));
  }
  static async getWip(id: string): Promise<any> {
    return this.request<any>(`/finance/wip-accounting/${id}`);
  }
  static async createWip(data: any): Promise<any> {
    return this.request<any>('/finance/wip-accounting', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateWip(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/wip-accounting/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteWip(id: string): Promise<void> {
    await this.request<any>(`/finance/wip-accounting/${id}`, { method: 'DELETE' });
  }

  static async getProfitCenters(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/profit-centers'));
  }

  // ==========================================================================
  // Anticipated cash (receipts / payments)
  // ==========================================================================
  static async getAnticipatedReceipts(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/anticipated-receipts'));
  }
  static async createAnticipatedReceipt(data: any): Promise<any> {
    return this.request<any>('/finance/anticipated-receipts', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateAnticipatedReceipt(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/anticipated-receipts/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteAnticipatedReceipt(id: string): Promise<void> {
    await this.request<any>(`/finance/anticipated-receipts/${id}`, { method: 'DELETE' });
  }

  static async getAnticipatedPayments(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/anticipated-payments'));
  }
  static async createAnticipatedPayment(data: any): Promise<any> {
    return this.request<any>('/finance/anticipated-payments', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateAnticipatedPayment(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/anticipated-payments/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteAnticipatedPayment(id: string): Promise<void> {
    await this.request<any>(`/finance/anticipated-payments/${id}`, { method: 'DELETE' });
  }

  // ==========================================================================
  // Financial years / periods
  // ==========================================================================
  static async getFinancialYears(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/financial-years'));
  }
  static async createFinancialYear(data: any): Promise<any> {
    return this.request<any>('/finance/financial-years', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateFinancialYear(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/financial-years/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async getFinancialPeriods(financialYearId?: string): Promise<any[]> {
    const q = financialYearId ? `?financialYearId=${financialYearId}` : '';
    return this.toArray(await this.request<any>(`/finance/financial-periods${q}`));
  }
  static async createFinancialPeriod(data: any): Promise<any> {
    return this.request<any>('/finance/financial-periods', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateFinancialPeriod(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/financial-periods/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }

  // ==========================================================================
  // Consolidation / intercompany
  // ==========================================================================
  static async getConsolidation(): Promise<any> {
    return this.request<any>('/finance/consolidation');
  }
  static async getIntercompany(): Promise<any> {
    return this.request<any>('/finance/intercompany');
  }

  // ==========================================================================
  // Exchange rates / multi-currency
  // ==========================================================================
  static async getExchangeRates(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/exchange-rates'));
  }
  static async createExchangeRate(data: any): Promise<any> {
    return this.request<any>('/finance/exchange-rates', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateExchangeRate(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/exchange-rates/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteExchangeRate(id: string): Promise<void> {
    await this.request<any>(`/finance/exchange-rates/${id}`, { method: 'DELETE' });
  }

  // ==========================================================================
  // Automation: recurring transactions, workflows, alerts
  // ==========================================================================
  static async getRecurringTransactions(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/recurring-transactions'));
  }
  static async createRecurringTransaction(data: any): Promise<any> {
    return this.request<any>('/finance/recurring-transactions', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateRecurringTransaction(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/recurring-transactions/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteRecurringTransaction(id: string): Promise<void> {
    await this.request<any>(`/finance/recurring-transactions/${id}`, { method: 'DELETE' });
  }

  static async getApprovalWorkflows(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/approval-workflows'));
  }
  static async createApprovalWorkflow(data: any): Promise<any> {
    return this.request<any>('/finance/approval-workflows', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateApprovalWorkflow(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/approval-workflows/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteApprovalWorkflow(id: string): Promise<void> {
    await this.request<any>(`/finance/approval-workflows/${id}`, { method: 'DELETE' });
  }

  static async getAlerts(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/alerts'));
  }
  static async createAlert(data: any): Promise<any> {
    return this.request<any>('/finance/alerts', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateAlert(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/alerts/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteAlert(id: string): Promise<void> {
    await this.request<any>(`/finance/alerts/${id}`, { method: 'DELETE' });
  }

  // ==========================================================================
  // Controls: documents, audit-trail
  // ==========================================================================
  static async getDocuments(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/documents'));
  }
  static async createDocument(data: any): Promise<any> {
    return this.request<any>('/finance/documents', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateDocument(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/documents/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteDocument(id: string): Promise<void> {
    await this.request<any>(`/finance/documents/${id}`, { method: 'DELETE' });
  }

  static async getAuditTrail(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/audit-trail'));
  }

  // ==========================================================================
  // Receivables: credit management
  // ==========================================================================
  static async getCreditLimits(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/credit-limits'));
  }
  static async createCreditLimit(data: any): Promise<any> {
    return this.request<any>('/finance/credit-limits', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateCreditLimit(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/credit-limits/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteCreditLimit(id: string): Promise<void> {
    await this.request<any>(`/finance/credit-limits/${id}`, { method: 'DELETE' });
  }

  // ==========================================================================
  // Investments
  // ==========================================================================
  static async getInvestments(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/investments'));
  }
  static async createInvestment(data: any): Promise<any> {
    return this.request<any>('/finance/investments', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateInvestment(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/investments/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteInvestment(id: string): Promise<void> {
    await this.request<any>(`/finance/investments/${id}`, { method: 'DELETE' });
  }

  // ==========================================================================
  // Report builder templates
  // ==========================================================================
  static async getReportTemplates(): Promise<any[]> {
    return this.toArray(await this.request<any>('/finance/report-templates'));
  }
  static async createReportTemplate(data: any): Promise<any> {
    return this.request<any>('/finance/report-templates', { method: 'POST', body: JSON.stringify(data) });
  }
  static async updateReportTemplate(id: string, data: any): Promise<any> {
    return this.request<any>(`/finance/report-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }
  static async deleteReportTemplate(id: string): Promise<void> {
    await this.request<any>(`/finance/report-templates/${id}`, { method: 'DELETE' });
  }

  // ==========================================================================
  // Financial integrations (external system configs / status)
  // ==========================================================================
  static async getIntegrations(): Promise<FinanceIntegration[]> {
    return this.toArray(await this.request<any>('/finance/integrations'));
  }
  static async getIntegration(id: string): Promise<FinanceIntegration> {
    return this.request<FinanceIntegration>(`/finance/integrations/${id}`);
  }

  // ==========================================================================
  // Statutory: GST returns (record/import GSTR-2A, file GSTR-1/3B, download doc)
  // ==========================================================================
  private static async downloadBlob(
    endpoint: string,
    options?: RequestInit,
  ): Promise<Blob> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: { ...(options?.headers ?? {}) },
    });
    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }
    return response.blob();
  }

  static async getGstReturns(filters?: {
    returnType?: string;
    period?: string;
    status?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.returnType) q.set('returnType', filters.returnType);
    if (filters?.period) q.set('period', filters.period);
    if (filters?.status) q.set('status', filters.status);
    const qs = q.toString();
    return this.toArray(await this.request<any>(`/finance/gst/returns${qs ? `?${qs}` : ''}`));
  }

  static async importGstr2a(data: {
    period: string;
    rows: any[];
    notes?: string;
  }): Promise<any> {
    return this.request<any>('/finance/gst/gstr-2a/import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async fileGstReturn(data: {
    returnType: string;
    period: string;
    dueDate?: string;
    totalSales?: number;
    totalPurchases?: number;
    outputTax?: number;
    inputTax?: number;
    netTax?: number;
    rows?: any[];
    ackNo?: string;
    filedDate?: string;
  }): Promise<any> {
    return this.request<any>('/finance/gst/returns/file', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async downloadGstReturn(
    id: string,
    format: 'pdf' | 'excel' = 'pdf',
  ): Promise<Blob> {
    return this.downloadBlob(`/finance/gst/returns/${id}/download?format=${format}`);
  }

  // ==========================================================================
  // Statutory: TDS returns + challans + Form-16A
  // ==========================================================================
  static async getTdsReturns(filters?: {
    formType?: string;
    quarter?: string;
    status?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.formType) q.set('formType', filters.formType);
    if (filters?.quarter) q.set('quarter', filters.quarter);
    if (filters?.status) q.set('status', filters.status);
    const qs = q.toString();
    return this.toArray(await this.request<any>(`/finance/tds/returns${qs ? `?${qs}` : ''}`));
  }

  static async fileTdsReturn(data: {
    formType: string;
    quarter: string;
    dueDate?: string;
    totalDeductions?: number;
    totalDeposited?: number;
    deducteeCount?: number;
    rows?: any[];
    acknowledgementNumber?: string;
    filedDate?: string;
  }): Promise<any> {
    return this.request<any>('/finance/tds/returns/file', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async downloadTdsReturn(
    id: string,
    format: 'pdf' | 'excel' = 'pdf',
  ): Promise<Blob> {
    return this.downloadBlob(`/finance/tds/returns/${id}/download?format=${format}`);
  }

  static async getTdsChallans(filters?: {
    section?: string;
    quarter?: string;
    status?: string;
  }): Promise<any[]> {
    const q = new URLSearchParams();
    if (filters?.section) q.set('section', filters.section);
    if (filters?.quarter) q.set('quarter', filters.quarter);
    if (filters?.status) q.set('status', filters.status);
    const qs = q.toString();
    return this.toArray(await this.request<any>(`/finance/tds/challans${qs ? `?${qs}` : ''}`));
  }

  static async createTdsChallan(data: {
    challanNumber?: string;
    challanDate?: string;
    amount: number;
    section: string;
    bankName?: string;
    bsrCode?: string;
    quarter?: string;
  }): Promise<any> {
    return this.request<any>('/finance/tds/challans', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async downloadTdsChallan(
    id: string,
    format: 'pdf' | 'excel' = 'pdf',
  ): Promise<Blob> {
    return this.downloadBlob(`/finance/tds/challans/${id}/download?format=${format}`);
  }

  static async generateForm16a(data: {
    deducteeName: string;
    deducteePAN: string;
    deductorName?: string;
    deductorTAN?: string;
    section?: string;
    paymentDate?: string;
    grossAmount?: number;
    tdsRate?: number;
    tdsAmount?: number;
    challanNumber?: string;
    challanDate?: string;
    bsrCode?: string;
    quarter?: string;
  }): Promise<Blob> {
    return this.downloadBlob('/finance/tds/form-16a', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  }

  // ==========================================================================
  // Period-close checklist (per financial period)
  // ==========================================================================
  static async getPeriodCloseChecklist(periodId: string): Promise<any> {
    return this.request<any>(`/finance/period-close/${periodId}/checklist`);
  }

  static async getPeriodCloseEvidence(periodId: string): Promise<any> {
    return this.request<any>(`/finance/period-close/${periodId}/evidence`);
  }

  static async updatePeriodCloseStep(
    periodId: string,
    stepKey: string,
    body: { status?: string; completedBy?: string; notes?: string },
  ): Promise<any> {
    return this.request<any>(`/finance/period-close/${periodId}/checklist/${stepKey}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  // ==========================================================================
  // Chart of accounts: bulk import (parsed JSON rows)
  // ==========================================================================
  static async bulkImportAccounts(data: {
    accounts: any[];
    validateOnly?: boolean;
  }): Promise<any> {
    return this.request<any>('/finance/chart-of-accounts/bulk-import', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // ==========================================================================
  // Expense claims (reuses accounts module — GET /api/accounts/expense-claims/:id)
  // ==========================================================================
  static async getExpenseClaim(id: string): Promise<ExpenseClaimDetail> {
    const res = await this.request<any>(`/api/accounts/expense-claims/${id}`);
    // Controller wraps payload as { success, data }; unwrap defensively.
    return (res && typeof res === 'object' && 'data' in res ? res.data : res) as ExpenseClaimDetail;
  }

  // ==========================================================================
  // Petty cash (accounts module — /api/accounts/petty-cash). Envelope: { success, data }.
  // ==========================================================================
  static async getPettyCashTransactions(): Promise<any[]> {
    const res = await this.request<any>('/api/accounts/petty-cash');
    return this.toArray(res && typeof res === 'object' && 'data' in res ? res.data : res);
  }

  static async getPettyCashBalance(): Promise<number> {
    const res = await this.request<any>('/api/accounts/petty-cash/balance/total');
    const data = res && typeof res === 'object' && 'data' in res ? res.data : res;
    // Balance may arrive as { total } / { balance } / a bare number.
    const raw =
      data && typeof data === 'object'
        ? (data.total ?? data.balance ?? data.amount ?? 0)
        : data;
    return Number(raw) || 0;
  }

  static async createPettyCashTransaction(payload: any): Promise<any> {
    const res = await this.request<any>('/api/accounts/petty-cash', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async approvePettyCash(id: string): Promise<any> {
    const res = await this.request<any>(`/api/accounts/petty-cash/${id}/approve`, {
      method: 'POST',
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async rejectPettyCash(id: string): Promise<any> {
    const res = await this.request<any>(`/api/accounts/petty-cash/${id}/reject`, {
      method: 'POST',
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async replenishPettyCash(payload: any): Promise<any> {
    const res = await this.request<any>('/api/accounts/petty-cash/replenish', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  // ==========================================================================
  // Expense claims — list/create/submit/approve/reject (accounts module).
  // ==========================================================================
  static async getExpenseClaims(): Promise<any[]> {
    const res = await this.request<any>('/api/accounts/expense-claims');
    return this.toArray(res && typeof res === 'object' && 'data' in res ? res.data : res);
  }

  static async createExpenseClaim(payload: any): Promise<any> {
    const res = await this.request<any>('/api/accounts/expense-claims', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async submitExpenseClaim(id: string): Promise<any> {
    const res = await this.request<any>(`/api/accounts/expense-claims/${id}/submit`, {
      method: 'POST',
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async approveExpenseClaim(id: string): Promise<any> {
    const res = await this.request<any>(`/api/accounts/expense-claims/${id}/approve`, {
      method: 'POST',
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async rejectExpenseClaim(id: string, reason: string): Promise<any> {
    const res = await this.request<any>(`/api/accounts/expense-claims/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  // ==========================================================================
  // Payment lifecycle transitions (finance/payments). Envelope: { success, data }.
  // ==========================================================================
  static async reconcilePayment(id: string): Promise<any> {
    const res = await this.request<any>(`/finance/payments/${id}/reconcile`, {
      method: 'POST',
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  /** Approves a draft or submitted payment (someone other than its creator). */
  static async approvePayment(id: string): Promise<any> {
    return this.request<any>(`/finance/payments/${id}/approve`, { method: 'POST', body: JSON.stringify({}) });
  }

  /** Posts an approved payment to the ledger; this settles the invoices it is allocated to. */
  static async postPayment(id: string): Promise<any> {
    return this.request<any>(`/finance/payments/${id}/post`, { method: 'POST' });
  }

  static async cancelPayment(id: string): Promise<any> {
    const res = await this.request<any>(`/finance/payments/${id}/cancel`, {
      method: 'POST',
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async refundPayment(
    id: string,
    payload?: { amount?: number; reason?: string },
  ): Promise<any> {
    const res = await this.request<any>(`/finance/payments/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async markPaymentFailed(
    id: string,
    payload?: { reason?: string },
  ): Promise<any> {
    const res = await this.request<any>(`/finance/payments/${id}/mark-failed`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  static async getPaymentReceipt(id: string): Promise<any> {
    const res = await this.request<any>(`/finance/payments/${id}/receipt`);
    return res && typeof res === 'object' && 'data' in res ? res.data : res;
  }

  // ==========================================================================
  // Vendor accounts (Accounts Payable master) — @Controller('finance/payables')
  // (getVendorAccounts / getPayable already defined above)
  // ==========================================================================
  static async createVendorAccount(payload: any): Promise<any> {
    return this.request<any>('/finance/payables', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async updateVendorAccount(id: string, payload: any): Promise<any> {
    return this.request<any>(`/finance/payables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  static async deleteVendorAccount(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/finance/payables/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Intercompany transactions — @Controller('finance/intercompany-transactions')
  // ==========================================================================
  static async getIntercompanyTransactions(): Promise<any[]> {
    return this.request<any[]>('/finance/intercompany-transactions');
  }

  static async getIntercompanyTransaction(id: string): Promise<any> {
    return this.request<any>(`/finance/intercompany-transactions/${id}`);
  }

  static async createIntercompanyTransaction(payload: any): Promise<any> {
    return this.request<any>('/finance/intercompany-transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async updateIntercompanyTransaction(id: string, payload: any): Promise<any> {
    return this.request<any>(`/finance/intercompany-transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  static async deleteIntercompanyTransaction(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/finance/intercompany-transactions/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Cash transactions ledger — @Controller('finance/cash-transactions')
  // ==========================================================================
  static async getCashTransactions(): Promise<any[]> {
    return this.request<any[]>('/finance/cash-transactions');
  }

  static async createCashTransaction(payload: any): Promise<any> {
    return this.request<any>('/finance/cash-transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async updateCashTransaction(id: string, payload: any): Promise<any> {
    return this.request<any>(`/finance/cash-transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  static async deleteCashTransaction(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/finance/cash-transactions/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Currency master — @Controller('finance/currency-master')
  // ==========================================================================
  static async getCurrencies(): Promise<any[]> {
    return this.request<any[]>('/finance/currency-master');
  }

  static async createCurrency(payload: any): Promise<any> {
    return this.request<any>('/finance/currency-master', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async updateCurrency(id: string, payload: any): Promise<any> {
    return this.request<any>(`/finance/currency-master/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  static async deleteCurrency(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/finance/currency-master/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Collection activities — @Controller('finance/collection-activities')
  // ==========================================================================
  static async getCollectionActivities(receivableId?: string): Promise<any[]> {
    const qs = receivableId ? `?receivableId=${encodeURIComponent(receivableId)}` : '';
    return this.request<any[]>(`/finance/collection-activities${qs}`);
  }

  static async createCollectionActivity(payload: any): Promise<any> {
    return this.request<any>('/finance/collection-activities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async deleteCollectionActivity(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/finance/collection-activities/${id}`, {
      method: 'DELETE',
    });
  }

  // ==========================================================================
  // Payment reminders — @Controller('finance/reminders')
  // ==========================================================================
  static async getReminders(targetType?: string, targetId?: string): Promise<any[]> {
    const params = new URLSearchParams();
    if (targetType) params.set('targetType', targetType);
    if (targetId) params.set('targetId', targetId);
    const qs = params.toString();
    return this.request<any[]>(`/finance/reminders${qs ? `?${qs}` : ''}`);
  }

  static async sendReminder(payload: {
    targetType: string;
    targetId: string;
    channel?: string;
    message?: string;
    recipientEmail?: string;
    subject?: string;
  }): Promise<any> {
    return this.request<any>('/finance/reminders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // ==========================================================================
  // Forecast scenarios — @Controller('finance/forecast-scenarios')
  // ==========================================================================
  static async getForecastScenarios(): Promise<any[]> {
    return this.request<any[]>('/finance/forecast-scenarios');
  }

  static async createForecastScenario(payload: any): Promise<any> {
    return this.request<any>('/finance/forecast-scenarios', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static async updateForecastScenario(id: string, payload: any): Promise<any> {
    return this.request<any>(`/finance/forecast-scenarios/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  static async deleteForecastScenario(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/finance/forecast-scenarios/${id}`, {
      method: 'DELETE',
    });
  }
}

// Export singleton instance
export const financeService = FinanceService;
