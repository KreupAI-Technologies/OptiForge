/**
 * The accounts automatic postings use (GAP-14). Each company can point a key
 * at any postable account of its own (finance_posting_accounts); without
 * that, the account with the default code from the standard chart is used.
 *
 * Perpetual inventory, the usual rules:
 * - Goods receipt:      Dr INVENTORY            Cr GRNI
 * - Supplier invoice:   Dr GRNI (+ PPV), GST_INPUT   Cr ACCOUNTS_PAYABLE
 *   (no receipt behind it: Dr PURCHASE_EXPENSE or the line's own account)
 * - Supplier debit note: the reverse, through PURCHASE_RETURNS
 * - Sales invoice:      Dr ACCOUNTS_RECEIVABLE (+ SALES_DISCOUNT)
 *                       Cr SALES_REVENUE, GST_OUTPUT_*
 * - Sales credit note:  Dr SALES_RETURNS, GST_OUTPUT_*   Cr ACCOUNTS_RECEIVABLE
 * - Stock movements (inventory module, see stock-posting-rules.ts):
 *   sales issue / return       Cr / Dr INVENTORY against COGS
 *   production issue / receipt Cr / Dr INVENTORY against WORK_IN_PROGRESS
 *   material issue             Dr STOCK_CONSUMPTION   Cr INVENTORY
 *   purchase receipt           Dr INVENTORY           Cr GRNI
 *   purchase return            Dr PURCHASE_RETURNS    Cr INVENTORY
 *   opening stock              Dr INVENTORY           Cr OPENING_BALANCE
 *   other receipts, scrap, counts, repacks: INVENTORY against INVENTORY_ADJUSTMENT
 * - Depreciation:       Dr DEPRECIATION_EXPENSE  Cr accumulated depreciation of
 *   the asset's category (else ACCUMULATED_DEPRECIATION)
 * - Asset disposal:     Dr accumulated depreciation + BANK (net proceeds)
 *   (+ LOSS_ON_ASSET_DISPOSAL)  Cr the category's asset cost account (else
 *   FIXED_ASSET) (+ GAIN_ON_ASSET_DISPOSAL)
 * - Customer receipt:   Dr BANK (+ TDS_RECEIVABLE)  Cr ACCOUNTS_RECEIVABLE
 * - Supplier payment:   Dr ACCOUNTS_PAYABLE     Cr BANK (+ TDS_PAYABLE)
 *   (BANK is the bank account's own ledger account when it has one; money
 *   paid or received in cash goes through CASH)
 */
export enum PostingKey {
  INVENTORY = 'INVENTORY',
  GRNI = 'GRNI',
  ACCOUNTS_PAYABLE = 'ACCOUNTS_PAYABLE',
  ACCOUNTS_RECEIVABLE = 'ACCOUNTS_RECEIVABLE',
  SALES_REVENUE = 'SALES_REVENUE',
  SALES_DISCOUNT = 'SALES_DISCOUNT',
  SALES_RETURNS = 'SALES_RETURNS',
  PURCHASE_EXPENSE = 'PURCHASE_EXPENSE',
  PURCHASE_RETURNS = 'PURCHASE_RETURNS',
  PURCHASE_PRICE_VARIANCE = 'PURCHASE_PRICE_VARIANCE',
  GST_INPUT = 'GST_INPUT',
  GST_OUTPUT_CGST = 'GST_OUTPUT_CGST',
  GST_OUTPUT_SGST = 'GST_OUTPUT_SGST',
  GST_OUTPUT_IGST = 'GST_OUTPUT_IGST',
  COGS = 'COGS',
  INVENTORY_ADJUSTMENT = 'INVENTORY_ADJUSTMENT',
  BANK = 'BANK',
  CASH = 'CASH',
  TDS_RECEIVABLE = 'TDS_RECEIVABLE',
  TDS_PAYABLE = 'TDS_PAYABLE',
  WORK_IN_PROGRESS = 'WORK_IN_PROGRESS',
  STOCK_CONSUMPTION = 'STOCK_CONSUMPTION',
  OPENING_BALANCE = 'OPENING_BALANCE',
  DEPRECIATION_EXPENSE = 'DEPRECIATION_EXPENSE',
  ACCUMULATED_DEPRECIATION = 'ACCUMULATED_DEPRECIATION',
  FIXED_ASSET = 'FIXED_ASSET',
  GAIN_ON_ASSET_DISPOSAL = 'GAIN_ON_ASSET_DISPOSAL',
  LOSS_ON_ASSET_DISPOSAL = 'LOSS_ON_ASSET_DISPOSAL',
}

/** Account code in the standard chart (data/default-chart-of-accounts.data.ts). */
export const DEFAULT_POSTING_ACCOUNT_CODES: Record<PostingKey, string> = {
  [PostingKey.INVENTORY]: '1210',
  [PostingKey.GRNI]: '2016',
  [PostingKey.ACCOUNTS_PAYABLE]: '2011',
  [PostingKey.ACCOUNTS_RECEIVABLE]: '1110',
  [PostingKey.SALES_REVENUE]: '4011',
  [PostingKey.SALES_DISCOUNT]: '4120',
  [PostingKey.SALES_RETURNS]: '4110',
  [PostingKey.PURCHASE_EXPENSE]: '5011',
  [PostingKey.PURCHASE_RETURNS]: '5020',
  [PostingKey.PURCHASE_PRICE_VARIANCE]: '5040',
  [PostingKey.GST_INPUT]: '1340',
  [PostingKey.GST_OUTPUT_CGST]: '2110',
  [PostingKey.GST_OUTPUT_SGST]: '2111',
  [PostingKey.GST_OUTPUT_IGST]: '2112',
  [PostingKey.COGS]: '5012',
  [PostingKey.INVENTORY_ADJUSTMENT]: '5050',
  [PostingKey.BANK]: '1021',
  [PostingKey.CASH]: '1011',
  [PostingKey.TDS_RECEIVABLE]: '1350',
  [PostingKey.TDS_PAYABLE]: '2120',
  [PostingKey.WORK_IN_PROGRESS]: '1220',
  [PostingKey.STOCK_CONSUMPTION]: '5240',
  [PostingKey.OPENING_BALANCE]: '3230',
  [PostingKey.DEPRECIATION_EXPENSE]: '6710',
  [PostingKey.ACCUMULATED_DEPRECIATION]: '1531',
  [PostingKey.FIXED_ASSET]: '1530',
  [PostingKey.GAIN_ON_ASSET_DISPOSAL]: '7040',
  [PostingKey.LOSS_ON_ASSET_DISPOSAL]: '7530',
};
