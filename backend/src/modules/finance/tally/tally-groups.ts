import { VoucherType } from '../books/voucher-types';
import { AccountSubType, AccountType } from '../entities/chart-of-accounts.entity';

export interface GroupTarget {
  /** Ledgers in this group are customers or suppliers, not accounts. */
  party?: 'Customer' | 'Vendor';
  type: AccountType;
  subType: AccountSubType;
  /** Heading in the standard chart that new accounts go under, when the company has it. */
  parentCode: string;
}

const asset = (subType: AccountSubType, parentCode: string): GroupTarget => ({
  type: AccountType.ASSET,
  subType,
  parentCode,
});
const liability = (subType: AccountSubType, parentCode: string): GroupTarget => ({
  type: AccountType.LIABILITY,
  subType,
  parentCode,
});
const S = AccountSubType;
const income = (subType: AccountSubType, parentCode: string): GroupTarget => ({
  type: AccountType.INCOME,
  subType,
  parentCode,
});
const expense = (subType: AccountSubType, parentCode: string): GroupTarget => ({
  type: AccountType.EXPENSE,
  subType,
  parentCode,
});
const directExpense = expense(S.COST_OF_GOODS_SOLD, '5000');
const indirectExpense = expense(S.OPERATING_EXPENSE, '6000');
const directIncome = income(S.OPERATING_INCOME, '4000');
const indirectIncome = income(S.NON_OPERATING_INCOME, '7000');
const reserves: GroupTarget = {
  type: AccountType.EQUITY,
  subType: S.RESERVES,
  parentCode: '3100',
};

/** Tally's own groups. A group the user made belongs to the one of these above it. */
export const TALLY_GROUPS: Record<string, GroupTarget> = {
  'bank accounts': asset(S.CURRENT_ASSET, '1020'),
  'bank od a/c': liability(S.CURRENT_LIABILITY, '2300'),
  'bank occ a/c': liability(S.CURRENT_LIABILITY, '2300'),
  'branch / divisions': liability(S.CURRENT_LIABILITY, '2300'),
  'capital account': { type: AccountType.EQUITY, subType: S.SHARE_CAPITAL, parentCode: '3010' },
  'cash-in-hand': asset(S.CURRENT_ASSET, '1010'),
  'current assets': asset(S.CURRENT_ASSET, '1300'),
  'current liabilities': liability(S.CURRENT_LIABILITY, '2300'),
  'deposits (asset)': asset(S.CURRENT_ASSET, '1300'),
  'direct expenses': directExpense,
  'expenses (direct)': directExpense,
  'direct incomes': directIncome,
  'income (direct)': directIncome,
  'duties & taxes': liability(S.CURRENT_LIABILITY, '2100'),
  'fixed assets': asset(S.FIXED_ASSET, '1500'),
  'indirect expenses': indirectExpense,
  'expenses (indirect)': indirectExpense,
  'indirect incomes': indirectIncome,
  'income (indirect)': indirectIncome,
  investments: asset(S.OTHER_ASSET, '1800'),
  'loans & advances (asset)': asset(S.CURRENT_ASSET, '1300'),
  'loans (liability)': liability(S.LONG_TERM_LIABILITY, '2500'),
  'misc. expenses (asset)': asset(S.OTHER_ASSET, '1800'),
  provisions: liability(S.CURRENT_LIABILITY, '2300'),
  'purchase accounts': directExpense,
  'reserves & surplus': reserves,
  'retained earnings': reserves,
  'sales accounts': income(S.OPERATING_INCOME, '4010'),
  'secured loans': liability(S.LONG_TERM_LIABILITY, '2500'),
  'unsecured loans': liability(S.LONG_TERM_LIABILITY, '2500'),
  'stock-in-hand': asset(S.CURRENT_ASSET, '1200'),
  'sundry creditors': { ...liability(S.CURRENT_LIABILITY, '2010'), party: 'Vendor' },
  'sundry debtors': { ...asset(S.CURRENT_ASSET, '1100'), party: 'Customer' },
  'suspense a/c': liability(S.CURRENT_LIABILITY, '2300'),
};

/** Tally's built-in ledger for earlier years' profit; it sits outside every group. */
export const PROFIT_AND_LOSS = 'Profit & Loss A/c';

export const nameKey = (name: string): string => name.replace(/\s+/g, ' ').trim().toLowerCase();

/** Walks up from a group to the one Tally ships with; null when the file doesn't say. */
export function rootGroup(name: string, parents: Map<string, string>): string | null {
  let key = nameKey(name);
  for (let i = 0; i < 50 && key; i++) {
    if (TALLY_GROUPS[key]) return key;
    key = nameKey(parents.get(key) ?? '');
  }
  return null;
}

type Entering = Extract<
  VoucherType,
  | 'Contra'
  | 'Payment'
  | 'Receipt'
  | 'Journal'
  | 'Sales'
  | 'Purchase'
  | 'Credit Note'
  | 'Debit Note'
  | 'Payroll'
>;
const ENTERING: Record<string, Entering> = {
  contra: 'Contra',
  payment: 'Payment',
  receipt: 'Receipt',
  journal: 'Journal',
  sales: 'Sales',
  purchase: 'Purchase',
  'credit note': 'Credit Note',
  'debit note': 'Debit Note',
  payroll: 'Payroll',
};
/** Kinds Tally itself keeps out of the accounts, even when their XML carries amounts. */
const OUTSIDE = new Set([
  'memorandum',
  'reversing journal',
  'sales order',
  'purchase order',
  'job work in order',
  'job work out order',
  'delivery note',
  'receipt note',
  'rejections in',
  'rejections out',
  'material in',
  'material out',
  'stock journal',
  'physical stock',
  'attendance',
]);

/**
 * The voucher type behind a name. Types the user made follow their parent when
 * the file has it, else the words in the name. Null = not an accounting voucher.
 */
export function voucherTypeNamed(name: string, parents: Map<string, string>): Entering | null {
  let key = nameKey(name);
  for (let i = 0; i < 20 && key; i++) {
    if (ENTERING[key]) return ENTERING[key];
    if (OUTSIDE.has(key)) return null;
    key = nameKey(parents.get(key) ?? '');
  }
  const word = nameKey(name);
  if (/\border\b|\bmemo|delivery|receipt note|\bgrn\b|stock|attendance|rejection/.test(word)) {
    return null;
  }
  for (const [pattern, type] of [
    [/credit note/, 'Credit Note'],
    [/debit note/, 'Debit Note'],
    [/\bsales?\b/, 'Sales'],
    [/purchase/, 'Purchase'],
    [/receipt/, 'Receipt'],
    [/payment/, 'Payment'],
    [/contra/, 'Contra'],
    [/payroll|salary/, 'Payroll'],
  ] as [RegExp, Entering][]) {
    if (pattern.test(word)) return type;
  }
  return 'Journal';
}

/** The Tally group an account belongs in when it is sent to Tally. */
export function groupForAccount(a: {
  name: string;
  subType: string | null;
  isCash: boolean;
  control?: 'Customer' | 'Vendor';
}): string {
  if (a.control) return a.control === 'Customer' ? 'Sundry Debtors' : 'Sundry Creditors';
  if (a.isCash) {
    return /\bcash\b/i.test(a.name) && !/\bbank\b/i.test(a.name) ? 'Cash-in-hand' : 'Bank Accounts';
  }
  switch (a.subType) {
    case S.CURRENT_ASSET:
      // Not Stock-in-hand: Tally refuses vouchers on those when it keeps stock itself.
      return 'Current Assets';
    case S.FIXED_ASSET:
    case S.INTANGIBLE_ASSET:
      return 'Fixed Assets';
    case S.OTHER_ASSET:
      return /invest/i.test(a.name) ? 'Investments' : 'Loans & Advances (Asset)';
    case S.CURRENT_LIABILITY:
      return /\b(gst|tds|tcs|tax)\b/i.test(a.name) ? 'Duties & Taxes' : 'Current Liabilities';
    case S.LONG_TERM_LIABILITY:
      return 'Loans (Liability)';
    case S.SHARE_CAPITAL:
      return 'Capital Account';
    case S.RESERVES:
    case S.RETAINED_EARNINGS:
      return 'Reserves & Surplus';
    case S.OPERATING_INCOME:
      return 'Sales Accounts';
    case S.NON_OPERATING_INCOME:
      return 'Indirect Incomes';
    case S.COST_OF_GOODS_SOLD:
      return /purchase/i.test(a.name) ? 'Purchase Accounts' : 'Direct Expenses';
    default:
      return 'Indirect Expenses';
  }
}
