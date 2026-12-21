import { TransactionType } from '../entities/general-ledger.entity';
import type { PostingDocument } from './ledger-posting.service';
import { PostingKey } from './posting-keys';

/**
 * The account a stock movement is booked against, opposite INVENTORY
 * (perpetual inventory, GAP-14). Keyed by the Prisma StockEntryType name.
 */
export const STOCK_CONTRA_ACCOUNT: Record<string, PostingKey> = {
  PURCHASE_RECEIPT: PostingKey.GRNI,
  PURCHASE_RETURN: PostingKey.PURCHASE_RETURNS,
  SALES_ISSUE: PostingKey.COGS,
  SALES_RETURN: PostingKey.COGS,
  PRODUCTION_ISSUE: PostingKey.WORK_IN_PROGRESS,
  PRODUCTION_RECEIPT: PostingKey.WORK_IN_PROGRESS,
  MATERIAL_ISSUE: PostingKey.STOCK_CONSUMPTION,
  OPENING_STOCK: PostingKey.OPENING_BALANCE,
  MATERIAL_RECEIPT: PostingKey.INVENTORY_ADJUSTMENT,
  SCRAP: PostingKey.INVENTORY_ADJUSTMENT,
  STOCK_RECONCILIATION: PostingKey.INVENTORY_ADJUSTMENT,
  REPACK: PostingKey.INVENTORY_ADJUSTMENT,
  MATERIAL_TRANSFER: PostingKey.INVENTORY_ADJUSTMENT,
};

export interface StockMovementValue {
  entryId: string;
  entryNumber: string;
  entryType: string;
  postingDate: Date;
  /** Value of the stock that came in (quantity x valuation rate). */
  valueIn: number;
  /** Value of the stock that went out, at the rate it was issued at. */
  valueOut: number;
  postedBy?: string;
  projectId?: string | null;
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * The journal for a posted stock entry: inventory goes up by what came in
 * and down by what went out, and the difference goes to the movement's
 * contra account. A transfer at the same rate moves no value and posts
 * nothing (null).
 */
export function stockPostingDocument(m: StockMovementValue): PostingDocument | null {
  const valueIn = round2(m.valueIn);
  const valueOut = round2(m.valueOut);
  const net = round2(valueIn - valueOut);
  if (net === 0) return null;
  const contra = STOCK_CONTRA_ACCOUNT[m.entryType] ?? PostingKey.INVENTORY_ADJUSTMENT;
  const project = m.projectId ?? undefined;
  return {
    sourceType: 'Stock Entry',
    sourceId: m.entryId,
    reference: m.entryNumber,
    date: m.postingDate,
    description: `Stock entry ${m.entryNumber} (${m.entryType.toLowerCase().replace(/_/g, ' ')})`,
    transactionType: TransactionType.INVENTORY,
    postedBy: m.postedBy,
    lines: [
      { key: PostingKey.INVENTORY, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0, project },
      { key: contra, debit: net < 0 ? -net : 0, credit: net > 0 ? net : 0, project },
    ],
  };
}
