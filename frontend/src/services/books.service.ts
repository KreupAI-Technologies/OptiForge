/** Day book, ledgers, bills outstanding, tally check and voucher entry (finance/books, finance/vouchers). */
import apiClient from '@/lib/api-client';

export const VOUCHER_TYPES = ['Contra', 'Payment', 'Receipt', 'Journal'] as const;
export type VoucherType = (typeof VOUCHER_TYPES)[number];
export type PartySide = 'Customer' | 'Vendor';

export interface Voucher {
  id: string;
  kind: 'journal' | 'payment';
  date: string;
  voucherType: string;
  voucherNumber: string;
  particulars: string;
  narration: string;
  reference: string | null;
  amount: number;
  status: string;
  nature: string;
}

export interface DayBook {
  startDate: string;
  endDate: string;
  currency: string;
  byType: { voucherType: string; count: number; amount: number }[];
  total: number;
  count: number;
  truncated: boolean;
  vouchers: Voucher[];
}

export interface GroupRow {
  id: string;
  code: string;
  name: string;
  type: string;
  isGroup: boolean;
  /** Net debit; negative is a credit balance. */
  opening: number;
  debit: number;
  credit: number;
  closing: number;
}

export interface PathStep {
  id: string;
  name: string;
}

export interface GroupSummary {
  startDate: string;
  endDate: string;
  currency: string;
  path: PathStep[];
  rows: GroupRow[];
  totals: { opening: number; debit: number; credit: number; closing: number };
}

export interface LedgerEntry {
  id: string;
  journalEntryId: string | null;
  date: string;
  particulars: string;
  narration: string;
  voucherType: string;
  voucherNumber: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface LedgerBook {
  account: { id: string; code: string; name: string; type: string };
  path: PathStep[];
  startDate: string;
  endDate: string;
  currency: string;
  opening: number;
  closing: number;
  truncated: boolean;
  months: { month: string; debit: number; credit: number; closing: number }[];
  entries: LedgerEntry[];
}

export interface OpenBill {
  id: string;
  number: string;
  source: 'invoice' | 'supplier-invoice';
  date: string;
  dueDate: string;
  amount: number;
  pending: number;
  overdueDays: number;
}

export interface PartyBills {
  partyId: string;
  partyName: string;
  bills: OpenBill[];
  pending: number;
  onAccount: number;
  ledgerBalance: number;
  overdue: number;
}

export interface Outstandings {
  side: PartySide;
  asOf: string;
  currency: string;
  parties: PartyBills[];
  totals: { pending: number; overdue: number; onAccount: number; ledgerBalance: number };
  noParty: number;
}

export interface TallyCheck {
  key: string;
  title: string;
  help: string;
  ok: boolean;
  left: { label: string; amount: number };
  right: { label: string; amount: number };
  difference: number;
  items: { label: string; amount?: number; href?: string }[];
  fixable?: boolean;
}

export interface TallyCheckResult {
  checkedAt: string;
  currency: string;
  ok: boolean;
  failing: number;
  checks: TallyCheck[];
}

export interface Exceptions {
  startDate: string;
  endDate: string;
  currency: string;
  negativeCash: { accountId: string; accountName: string; date: string; balance: number }[];
  wrongSide: { accountId: string; accountCode: string; accountName: string; expected: string; balance: number }[];
}

export interface VoucherLedger {
  id: string;
  kind: 'account' | PartySide;
  code: string;
  name: string;
  balance: number;
  isCash: boolean;
}

export interface VoucherLine {
  accountId?: string;
  partyType?: PartySide;
  partyId?: string;
  debit: number;
  credit: number;
  costCenter?: string;
  bills?: { invoiceId: string; invoiceNumber: string; invoiceAmount: number; amount: number }[];
}

export interface NewVoucher {
  voucherType: VoucherType;
  nature: string;
  date: string;
  narration: string;
  reference?: string;
  chequeNumber?: string;
  chequeDate?: string;
  lines: VoucherLine[];
}

export interface SavedVoucher {
  id: string;
  voucherNumber: string;
  inBooks: boolean;
  message: string;
}

interface Range {
  startDate?: string;
  endDate?: string;
}

const get = async <T>(url: string, params?: object): Promise<T> => (await apiClient.get<T>(url, { params })).data;

export const BooksService = {
  dayBook: (q: Range & { voucherType?: string }) => get<DayBook>('/finance/books/day-book', q),
  waiting: () => get<{ currency: string; vouchers: Voucher[] }>('/finance/books/waiting'),
  groupSummary: (q: Range & { accountId?: string; scope?: string }) =>
    get<GroupSummary>('/finance/books/group-summary', q),
  ledger: (accountId: string, q: Range) => get<LedgerBook>(`/finance/books/ledger/${accountId}`, q),
  outstandings: (side: PartySide) => get<Outstandings>('/finance/books/outstandings', { side }),
  exceptions: (q: Range = {}) => get<Exceptions>('/finance/books/exceptions', q),
  tallyCheck: () => get<TallyCheckResult>('/finance/books/tally-check'),
  postMissing: async () =>
    (
      await apiClient.post<{ posted: number; failed: { document: string; reason: string }[]; check: TallyCheckResult }>(
        '/finance/books/approval/post-missing',
      )
    ).data,
  voucherLedgers: () =>
    get<{ currency: string; approval: boolean; ledgers: VoucherLedger[] }>('/finance/vouchers/ledgers'),
  createVoucher: async (v: NewVoucher) => (await apiClient.post<SavedVoucher>('/finance/vouchers', v)).data,
  approveVoucher: async (id: string) => (await apiClient.post<SavedVoucher>(`/finance/vouchers/${id}/approve`)).data,
  makeRegular: async (id: string) => (await apiClient.post<SavedVoucher>(`/finance/vouchers/${id}/regular`)).data,
};
