import { InvoiceType } from '../entities/invoice.entity';

/** What the day book calls a posting. The first four are typed in on the voucher screen. */
export const ENTRY_VOUCHER_TYPES = ['Contra', 'Payment', 'Receipt', 'Journal'] as const;
export const VOUCHER_TYPES = [
  ...ENTRY_VOUCHER_TYPES,
  'Sales',
  'Purchase',
  'Credit Note',
  'Debit Note',
  'Receipt Note',
  'Stock Journal',
  'Payroll',
  'Depreciation',
] as const;
export type EntryVoucherType = (typeof ENTRY_VOUCHER_TYPES)[number];
export type VoucherType = (typeof VOUCHER_TYPES)[number];

/**
 * Regular counts in the books. Optional and Memorandum are kept beside the
 * books until someone makes them regular. Post-dated enters on its date.
 */
export const VOUCHER_NATURES = ['Regular', 'Optional', 'Memorandum', 'Post-dated'] as const;
export type VoucherNature = (typeof VOUCHER_NATURES)[number];

export const VOUCHER_PREFIX: Record<EntryVoucherType, string> = {
  Contra: 'CTR',
  Payment: 'PMT',
  Receipt: 'RCV',
  Journal: 'JV',
};

export const INVOICE_VOUCHER: Record<InvoiceType, VoucherType> = {
  [InvoiceType.SALES_INVOICE]: 'Sales',
  [InvoiceType.PROFORMA]: 'Sales',
  [InvoiceType.PURCHASE_INVOICE]: 'Purchase',
  [InvoiceType.CREDIT_NOTE]: 'Credit Note',
  [InvoiceType.DEBIT_NOTE]: 'Debit Note',
};

const BY_SOURCE: Record<string, VoucherType> = {
  'Purchase Invoice': 'Purchase',
  'Goods Receipt': 'Receipt Note',
  'Purchase Return': 'Debit Note',
  'Stock Entry': 'Stock Journal',
  Payroll: 'Payroll',
  PayrollPayment: 'Payment',
  AssetDepreciation: 'Depreciation',
};

/**
 * The voucher type of a journal entry. Entries posted before vouchers had a
 * type fall back to the document they came from, and otherwise read as Journal.
 */
export function voucherTypeOf(entry: {
  voucherType?: string | null;
  sourceType?: string | null;
}): VoucherType {
  if (entry.voucherType) return entry.voucherType as VoucherType;
  return BY_SOURCE[entry.sourceType ?? ''] ?? 'Journal';
}
