/**
 * Journal Service
 * Handles journal entries and general ledger operations
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
// Placeholder actor for mutation endpoints that require a user id until auth wiring lands.
const CURRENT_USER = 'current-user';

// ============================================================================
// Type Definitions
// ============================================================================

export enum JournalEntryType {
  STANDARD = 'STANDARD',
  ADJUSTING = 'ADJUSTING',
  CLOSING = 'CLOSING',
  REVERSING = 'REVERSING',
  OPENING = 'OPENING',
  RECURRING = 'RECURRING',
}

export enum JournalEntryStatus {
  DRAFT = 'DRAFT',
  PENDING_APPROVAL = 'PENDING_APPROVAL',
  APPROVED = 'APPROVED',
  POSTED = 'POSTED',
  REVERSED = 'REVERSED',
  CANCELLED = 'CANCELLED',
}

export enum JournalEntrySource {
  MANUAL = 'MANUAL',
  INVOICE = 'INVOICE',
  PAYMENT = 'PAYMENT',
  PAYROLL = 'PAYROLL',
  DEPRECIATION = 'DEPRECIATION',
  INVENTORY = 'INVENTORY',
  ACCRUAL = 'ACCRUAL',
  SYSTEM = 'SYSTEM',
}

export interface JournalLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  description?: string;
  debit: number;
  credit: number;
  reference?: string;
  costCenterId?: string;
  costCenterName?: string;
  projectId?: string;
  projectName?: string;
}

export interface JournalEntry {
  id: string;
  entryNumber: string;
  type: JournalEntryType;
  status: JournalEntryStatus;
  source: JournalEntrySource;
  entryDate: Date;
  periodId?: string;
  periodName?: string;
  description: string;
  reference?: string;
  sourceDocumentId?: string;
  sourceDocumentType?: string;
  currency: string;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLine[];
  reversalOf?: string;
  reversedBy?: string;
  reversalDate?: Date;
  isRecurring: boolean;
  recurringSchedule?: string;
  submittedAt?: Date;
  submittedBy?: string;
  approvedAt?: Date;
  approvedBy?: string;
  postedAt?: Date;
  postedBy?: string;
  notes?: string;
  attachments?: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface JournalEntryFilters {
  type?: JournalEntryType;
  status?: JournalEntryStatus;
  source?: JournalEntrySource;
  accountId?: string;
  fromDate?: Date;
  toDate?: Date;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CreateJournalEntryDto {
  type: JournalEntryType;
  source?: JournalEntrySource;
  entryDate: Date;
  description: string;
  reference?: string;
  currency?: string;
  lines: Omit<JournalLine, 'id' | 'accountCode' | 'accountName'>[];
  notes?: string;
  isRecurring?: boolean;
  recurringSchedule?: string;
}

export interface UpdateJournalEntryDto {
  entryDate?: Date;
  description?: string;
  reference?: string;
  lines?: Omit<JournalLine, 'id' | 'accountCode' | 'accountName'>[];
  notes?: string;
}

// ============================================================================
// Journal Service
// ============================================================================

export class JournalService {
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

  // Get All Journal Entries with Filters
  static async getAllJournalEntries(filters?: JournalEntryFilters): Promise<{
    data: JournalEntry[];
    total: number;
    page: number;
    limit: number;
  }> {

    const queryParams = new URLSearchParams();
    if (filters?.type) queryParams.set('type', filters.type);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.source) queryParams.set('source', filters.source);
    if (filters?.accountId) queryParams.set('accountId', filters.accountId);
    if (filters?.fromDate) queryParams.set('fromDate', filters.fromDate.toISOString());
    if (filters?.toDate) queryParams.set('toDate', filters.toDate.toISOString());
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request(`/finance/journal-entries?${queryParams.toString()}`);
  }

  // Get Journal Entry by ID
  static async getJournalEntryById(id: string): Promise<JournalEntry> {
    return this.request<JournalEntry>(`/finance/journal-entries/${id}`);
  }

  // Create Journal Entry
  static async createJournalEntry(data: CreateJournalEntryDto): Promise<JournalEntry> {

    return this.request<JournalEntry>('/finance/journal-entries', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Update Journal Entry
  static async updateJournalEntry(id: string, data: UpdateJournalEntryDto): Promise<JournalEntry> {

    return this.request<JournalEntry>(`/finance/journal-entries/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // Submit Journal Entry for Approval
  static async submitJournalEntry(id: string): Promise<JournalEntry> {

    return this.request<JournalEntry>(`/finance/journal-entries/${id}/submit`, {
      method: 'POST',
    });
  }

  // Approve Journal Entry
  static async approveJournalEntry(id: string): Promise<JournalEntry> {

    return this.request<JournalEntry>(`/finance/journal-entries/${id}/approve`, {
      method: 'POST',
    });
  }

  // Post Journal Entry
  static async postJournalEntry(id: string): Promise<JournalEntry> {

    return this.request<JournalEntry>(`/finance/journal-entries/${id}/post`, {
      method: 'POST',
      body: JSON.stringify({ postedBy: CURRENT_USER }),
    });
  }

  // Reject Journal Entry (pending approval -> rejected)
  static async rejectJournalEntry(id: string, reason: string): Promise<JournalEntry> {
    return this.request<JournalEntry>(`/finance/journal-entries/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejectedBy: CURRENT_USER, reason }),
    });
  }

  // Reverse Journal Entry
  static async reverseJournalEntry(id: string, reversalDate?: Date, reason?: string): Promise<JournalEntry> {

    const reversal = (reversalDate ?? new Date()).toISOString().split('T')[0];
    return this.request<JournalEntry>(`/finance/journal-entries/${id}/reverse`, {
      method: 'POST',
      body: JSON.stringify({ reversedBy: CURRENT_USER, reversalDate: reversal, reason }),
    });
  }

  // Cancel Journal Entry
  static async cancelJournalEntry(id: string, reason?: string): Promise<JournalEntry> {

    return this.request<JournalEntry>(`/finance/journal-entries/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  // Delete Journal Entry (only drafts)
  static async deleteJournalEntry(id: string): Promise<void> {

    await this.request<void>(`/finance/journal-entries/${id}`, {
      method: 'DELETE',
    });
  }

  // Get Account Transactions (General Ledger)
  static async getAccountTransactions(
    accountId: string,
    filters?: { fromDate?: Date; toDate?: Date }
  ): Promise<{
    accountId: string;
    accountCode: string;
    accountName: string;
    openingBalance: number;
    closingBalance: number;
    transactions: {
      date: Date;
      entryNumber: string;
      description: string;
      debit: number;
      credit: number;
      balance: number;
    }[];
  }> {

    const queryParams = new URLSearchParams();
    if (filters?.fromDate) queryParams.set('fromDate', filters.fromDate.toISOString());
    if (filters?.toDate) queryParams.set('toDate', filters.toDate.toISOString());

    return this.request(`/finance/journal-entries/account/${accountId}?${queryParams.toString()}`);
  }

  // Get Journal Entry Statistics
  static async getJournalStatistics(): Promise<{
    totalEntries: number;
    postedEntries: number;
    draftEntries: number;
    pendingApproval: number;
    totalDebits: number;
    totalCredits: number;
    byType: Record<string, number>;
    bySource: Record<string, number>;
  }> {

    return this.request('/finance/journal-entries/statistics');
  }
}

// Export singleton instance
export const journalService = JournalService;
