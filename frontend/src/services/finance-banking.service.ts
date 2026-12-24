/**
 * Finance banking, period control and credit control (GAP-23):
 * - /finance/bank-accounts: the company's bank accounts, book balance from
 *   the linked ledger account, statement lines;
 * - /finance/bank-reconciliations: match statement lines to posted ledger
 *   lines, post bank charges / interest, complete and approve;
 * - /finance/financial-periods: close, lock, reopen;
 * - /finance/credit-control: credit limits against open receivables.
 */
import apiClient from '@/lib/api-client';
import { companyCurrency } from '@/lib/currency';

function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

// ---------------------------------------------------------------- bank accounts

export type BankAccountType = 'Savings' | 'Current' | 'Overdraft' | 'Fixed Deposit' | 'Cash Credit';
export type BankAccountStatus = 'Active' | 'Inactive' | 'Closed' | 'Frozen';
export const BANK_ACCOUNT_TYPES: BankAccountType[] = ['Current', 'Savings', 'Overdraft', 'Cash Credit', 'Fixed Deposit'];
export const BANK_ACCOUNT_STATUSES: BankAccountStatus[] = ['Active', 'Inactive', 'Frozen', 'Closed'];

export interface BankAccount {
  id: string;
  accountCode: string;
  accountName: string;
  bankName: string;
  branchName: string;
  branchCode?: string | null;
  accountNumber: string;
  ifscCode?: string | null;
  swiftCode?: string | null;
  accountType: BankAccountType;
  currency: string;
  status: BankAccountStatus;
  glAccountId?: string | null;
  glAccountCode: string | null;
  glAccountName: string | null;
  openingBalance: number | string;
  /** Balance of the linked ledger account; null when not linked. */
  bookBalance: number | null;
  /** Statement balance at the last approved reconciliation. */
  currentBalance: number | string;
  balanceAsOfDate?: string | null;
  overdraftLimit?: number | string | null;
  minimumBalance?: number | string | null;
  isReconciledUptoDate: boolean;
  lastReconciledDate?: string | null;
  lastReconciledBalance?: number | string | null;
  contactPerson?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  notes?: string | null;
  isDefault: boolean;
  unreconciledStatementLines: number;
  openReconciliationId: string | null;
}

export interface BankAccountInput {
  accountCode: string;
  accountName: string;
  bankName: string;
  branchName: string;
  branchCode?: string;
  accountNumber: string;
  ifscCode?: string;
  swiftCode?: string;
  accountType: BankAccountType;
  currency?: string;
  glAccountId?: string;
  openingBalance?: number;
  overdraftLimit?: number;
  minimumBalance?: number;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  notes?: string;
  isDefault?: boolean;
  status?: BankAccountStatus;
}

export interface StatementLine {
  id: string;
  bankAccountId: string;
  reconciliationId?: string | null;
  transactionDate: string;
  valueDate?: string | null;
  description: string;
  referenceNumber?: string | null;
  chequeNumber?: string | null;
  debitAmount: number | string;
  creditAmount: number | string;
  balance: number | string;
  status: string;
  isMatched: boolean;
}

export interface StatementLineInput {
  transactionDate: string;
  valueDate?: string;
  description: string;
  referenceNumber?: string;
  chequeNumber?: string;
  debitAmount?: number;
  creditAmount?: number;
  balance?: number;
}

// ---------------------------------------------------------------- reconciliations

export type ReconciliationStatus = 'In Progress' | 'Completed' | 'Reviewed' | 'Approved';

export interface BankReconciliation {
  id: string;
  reconciliationNumber: string;
  bankAccountId: string;
  bankAccount?: { accountName: string; bankName: string } | null;
  reconciliationDate: string;
  statementStartDate: string;
  statementEndDate: string;
  openingBalancePerBank: number | string;
  closingBalancePerBank: number | string;
  openingBalancePerBooks: number | string;
  closingBalancePerBooks: number | string;
  status: ReconciliationStatus;
  isBalanced: boolean;
  reconciledBy?: string | null;
  reconciledAt?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdBy?: string | null;
  notes?: string | null;
}

export interface LedgerLine {
  id: string;
  postingDate: string;
  transactionNumber: string;
  referenceType?: string | null;
  referenceId?: string | null;
  referenceNumber?: string | null;
  description?: string | null;
  partyName?: string | null;
  debitAmount: number;
  creditAmount: number;
  isReconciled: boolean;
}

export interface ReconciliationMatch {
  id: string;
  matchGroup: string | null;
  bankStatementId: string | null;
  generalLedgerId: string | null;
  paymentId?: string | null;
  matchType: string;
  amount: number | string;
  matchedBy?: string | null;
  confidenceScore?: number | null;
  notes?: string | null;
}

export interface ReconciliationSummary {
  bookBalance: number;
  bankBalance: number;
  statementComputedClosing: number;
  statementAddsUp: boolean;
  depositsInTransit: number;
  outstandingPayments: number;
  unrecordedCredits: number;
  unrecordedDebits: number;
  adjustedBankBalance: number;
  adjustedBookBalance: number;
  difference: number;
  statementLines: number;
  matchedStatementLines: number;
  unmatchedStatementLines: number;
  unmatchedBookLines: number;
}

export interface ReconciliationWorkspace {
  reconciliation: BankReconciliation;
  bankAccount: { id: string; accountName: string; bankName: string; accountNumber: string; currency: string; glAccountId: string | null };
  statementLines: StatementLine[];
  ledgerLines: LedgerLine[];
  matches: ReconciliationMatch[];
  summary: ReconciliationSummary;
}

// ---------------------------------------------------------------- periods

export type PeriodStatus = 'Open' | 'Closed' | 'Locked';

export interface FinancialPeriod {
  id: string;
  financialYearId: string;
  periodCode: string;
  periodName: string;
  periodType: string;
  periodNumber: number;
  startDate: string;
  endDate: string;
  status: PeriodStatus;
  isCurrent: boolean;
  description?: string | null;
  closedBy?: string | null;
  closedAt?: string | null;
  openedBy?: string | null;
  openedAt?: string | null;
}

export interface FinancialYear {
  id: string;
  yearCode: string;
  yearName: string;
  startDate: string;
  endDate: string;
  status: PeriodStatus;
  isCurrent: boolean;
  closedBy?: string | null;
  closedAt?: string | null;
}

// ---------------------------------------------------------------- credit control

export interface CreditLimitRequest {
  id: string;
  requestNumber: string;
  creditLimitId: string;
  customerId?: string | null;
  customerName: string;
  currentLimit: number | string;
  requestedLimit: number | string;
  justification: string;
  urgency: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  requestedBy?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  approvedLimit?: number | string | null;
  effectiveDate?: string | null;
  decisionNotes?: string | null;
  createdAt: string;
}

export interface CreditPosition {
  id: string;
  customerId?: string | null;
  customerName: string;
  creditLimit: number | string;
  paymentTerms?: string | null;
  creditRating?: string | null;
  riskCategory?: string | null;
  status: string;
  onHold: boolean;
  reviewDate?: string | null;
  notes?: string | null;
  outstanding: number;
  overdue: number;
  openInvoices: number;
  oldestOverdueDays: number;
  available: number;
  utilizationPercent: number;
  position: 'good' | 'warning' | 'critical' | 'blocked';
  pendingRequest: CreditLimitRequest | null;
}

export interface CreditLimitInput {
  customerId: string;
  customerName: string;
  creditLimit: number;
  paymentTerms?: string;
  creditRating?: string;
  riskCategory?: string;
  reviewDate?: string;
  notes?: string;
}

export interface LedgerAccount {
  id: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  isActive: boolean;
  allowPosting: boolean;
}

export const FinanceBankingService = {
  /** Active ledger accounts that take postings, optionally of one type (Asset, Expense, Income...). */
  async ledgerAccounts(accountType?: string) {
    const rows = await call<LedgerAccount[]>(
      () => apiClient.get('/finance/chart-of-accounts', { params: accountType ? { accountType } : {} }),
      'Could not load ledger accounts',
    );
    return (Array.isArray(rows) ? rows : []).filter((a) => a.isActive !== false && a.allowPosting !== false);
  },

  // bank accounts
  listBankAccounts(status?: BankAccountStatus) {
    return call<BankAccount[]>(
      () => apiClient.get('/finance/bank-accounts', { params: status ? { status } : {} }),
      'Could not load bank accounts',
    );
  },
  getBankAccount(id: string) {
    return call<BankAccount>(() => apiClient.get(`/finance/bank-accounts/${id}`), 'Could not load the bank account');
  },
  createBankAccount(input: BankAccountInput) {
    return call<BankAccount>(() => apiClient.post('/finance/bank-accounts', input), 'Could not create the bank account');
  },
  updateBankAccount(id: string, input: Partial<BankAccountInput>) {
    return call<BankAccount>(() => apiClient.put(`/finance/bank-accounts/${id}`, input), 'Could not save the bank account');
  },
  deleteBankAccount(id: string) {
    return call<void>(() => apiClient.delete(`/finance/bank-accounts/${id}`), 'Could not delete the bank account');
  },
  statementLines(bankAccountId: string, filters: { from?: string; to?: string; unmatched?: boolean } = {}) {
    const params: Record<string, string> = {};
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;
    if (filters.unmatched) params.unmatched = 'true';
    return call<StatementLine[]>(
      () => apiClient.get(`/finance/bank-accounts/${bankAccountId}/statement-lines`, { params }),
      'Could not load statement lines',
    );
  },
  importStatement(bankAccountId: string, lines: StatementLineInput[]) {
    return call<{ imported: number; skipped: number }>(
      () => apiClient.post(`/finance/bank-accounts/${bankAccountId}/statement-lines`, { lines }),
      'Could not import the statement',
    );
  },
  deleteStatementLine(bankAccountId: string, lineId: string) {
    return call<void>(
      () => apiClient.delete(`/finance/bank-accounts/${bankAccountId}/statement-lines/${lineId}`),
      'Could not delete the statement line',
    );
  },

  // reconciliations
  listReconciliations(bankAccountId?: string) {
    return call<BankReconciliation[]>(
      () => apiClient.get('/finance/bank-reconciliations', { params: bankAccountId ? { bankAccountId } : {} }),
      'Could not load reconciliations',
    );
  },
  startReconciliation(input: {
    bankAccountId: string;
    statementStartDate: string;
    statementEndDate: string;
    openingBalancePerBank: number;
    closingBalancePerBank: number;
    notes?: string;
  }) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post('/finance/bank-reconciliations', input),
      'Could not start the reconciliation',
    );
  },
  workspace(id: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.get(`/finance/bank-reconciliations/${id}`),
      'Could not load the reconciliation',
    );
  },
  autoMatch(id: string) {
    return call<{ matched: number }>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/auto-match`),
      'Auto-match failed',
    );
  },
  match(id: string, statementLineIds: string[], generalLedgerIds: string[], notes?: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/match`, { statementLineIds, generalLedgerIds, notes }),
      'Could not match',
    );
  },
  unmatch(id: string, matchGroup: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/unmatch`, { matchGroup }),
      'Could not unmatch',
    );
  },
  postAdjustment(id: string, statementLineId: string, accountId: string, description?: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/adjustments`, { statementLineId, accountId, description }),
      'Could not post the adjusting entry',
    );
  },
  complete(id: string, notes?: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/complete`, { notes }),
      'Could not complete the reconciliation',
    );
  },
  approve(id: string, notes?: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/approve`, { notes }),
      'Could not approve the reconciliation',
    );
  },
  reopen(id: string) {
    return call<ReconciliationWorkspace>(
      () => apiClient.post(`/finance/bank-reconciliations/${id}/reopen`),
      'Could not reopen the reconciliation',
    );
  },
  cancelReconciliation(id: string) {
    return call<void>(() => apiClient.delete(`/finance/bank-reconciliations/${id}`), 'Could not cancel the reconciliation');
  },

  // periods
  listYears() {
    return call<FinancialYear[]>(() => apiClient.get('/finance/financial-years'), 'Could not load financial years');
  },
  createYear(input: { yearCode: string; yearName: string; startDate: string; endDate: string }) {
    return call<FinancialYear>(() => apiClient.post('/finance/financial-years', input), 'Could not create the financial year');
  },
  generatePeriods(yearId: string) {
    return call<FinancialPeriod[]>(
      () => apiClient.post(`/finance/financial-years/${yearId}/generate-periods`),
      'Could not create the periods',
    );
  },
  closeYear(yearId: string) {
    return call<FinancialYear>(() => apiClient.post(`/finance/financial-years/${yearId}/close`), 'Could not close the year');
  },
  listPeriods(financialYearId?: string) {
    return call<FinancialPeriod[]>(
      () => apiClient.get('/finance/financial-periods', { params: financialYearId ? { financialYearId } : {} }),
      'Could not load periods',
    );
  },
  closePeriod(id: string, notes?: string) {
    return call<FinancialPeriod>(() => apiClient.post(`/finance/financial-periods/${id}/close`, { notes }), 'Could not close the period');
  },
  setChecklistTask(id: string, index: number, completed: boolean) {
    return call<FinancialPeriod>(
      () => apiClient.post(`/finance/financial-periods/${id}/checklist/${index}`, { completed }),
      'Could not update the checklist',
    );
  },
  lockPeriod(id: string) {
    return call<FinancialPeriod>(() => apiClient.post(`/finance/financial-periods/${id}/lock`), 'Could not lock the period');
  },
  reopenPeriod(id: string, reason: string) {
    return call<FinancialPeriod>(
      () => apiClient.post(`/finance/financial-periods/${id}/reopen`, { reason }),
      'Could not reopen the period',
    );
  },

  // credit control
  creditPositions() {
    return call<CreditPosition[]>(() => apiClient.get('/finance/credit-control'), 'Could not load credit positions');
  },
  creditPosition(id: string) {
    return call<CreditPosition>(() => apiClient.get(`/finance/credit-control/${id}`), 'Could not load the credit position');
  },
  creditCheck(customerId: string, amount: number) {
    return call<{ hasLimit: boolean; allowed: boolean; reason: string | null; creditLimit?: number; outstanding?: number; available?: number }>(
      () => apiClient.post('/finance/credit-control/check', { customerId, amount }),
      'Credit check failed',
    );
  },
  createCreditLimit(input: CreditLimitInput) {
    return call<CreditPosition>(() => apiClient.post('/finance/credit-limits', input), 'Could not create the credit limit');
  },
  updateCreditTerms(id: string, input: Partial<Omit<CreditLimitInput, 'creditLimit'>>) {
    return call<CreditPosition>(() => apiClient.put(`/finance/credit-limits/${id}`, input), 'Could not save the credit terms');
  },
  deleteCreditLimit(id: string) {
    return call<void>(() => apiClient.delete(`/finance/credit-limits/${id}`), 'Could not delete the credit limit');
  },
  hold(id: string, reason: string) {
    return call<CreditPosition>(() => apiClient.post(`/finance/credit-control/${id}/hold`, { reason }), 'Could not place the hold');
  },
  release(id: string, reason: string) {
    return call<CreditPosition>(() => apiClient.post(`/finance/credit-control/${id}/release`, { reason }), 'Could not release the hold');
  },
  requestLimitChange(id: string, input: { requestedLimit: number; justification: string; urgency?: string }) {
    return call<CreditLimitRequest>(
      () => apiClient.post(`/finance/credit-control/${id}/requests`, input),
      'Could not submit the request',
    );
  },
  limitRequests(status?: CreditLimitRequest['status']) {
    return call<CreditLimitRequest[]>(
      () => apiClient.get('/finance/credit-control/requests', { params: status ? { status } : {} }),
      'Could not load credit limit requests',
    );
  },
  decideLimitRequest(requestId: string, input: { approve: boolean; approvedLimit?: number; notes?: string; effectiveDate?: string }) {
    return call<CreditLimitRequest>(
      () => apiClient.post(`/finance/credit-control/requests/${requestId}/decide`, input),
      'Could not record the decision',
    );
  },
  cancelLimitRequest(requestId: string) {
    return call<CreditLimitRequest>(
      () => apiClient.post(`/finance/credit-control/requests/${requestId}/cancel`),
      'Could not cancel the request',
    );
  },
};

export const money = (n: number | string | null | undefined, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 2 }).format(Number(n) || 0);

export const isoDay = (d?: string | null) => (d ? String(d).slice(0, 10) : '');
