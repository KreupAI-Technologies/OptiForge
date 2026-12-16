import { retryDelayMs } from '../../../src/modules/finance/posting/ledger-outbox.service';
import { PostingKey } from '../../../src/modules/finance/posting/posting-keys';
import {
  STOCK_CONTRA_ACCOUNT,
  stockPostingDocument,
} from '../../../src/modules/finance/posting/stock-posting-rules';

const base = {
  entryId: 'e1',
  entryNumber: 'SI-2026-000001',
  postingDate: new Date('2026-06-15'),
};

describe('stock posting rules (GAP-14)', () => {
  it('an issue credits inventory and debits the movement account', () => {
    const doc = stockPostingDocument({
      ...base,
      entryType: 'SALES_ISSUE',
      valueIn: 0,
      valueOut: 400,
    });
    expect(doc!.lines).toEqual([
      expect.objectContaining({ key: PostingKey.INVENTORY, debit: 0, credit: 400 }),
      expect.objectContaining({ key: PostingKey.COGS, debit: 400, credit: 0 }),
    ]);
    expect(doc).toMatchObject({
      sourceType: 'Stock Entry',
      sourceId: 'e1',
      reference: 'SI-2026-000001',
    });
  });

  it('a receipt debits inventory', () => {
    const doc = stockPostingDocument({
      ...base,
      entryType: 'PURCHASE_RECEIPT',
      valueIn: 250.005,
      valueOut: 0,
    });
    expect(doc!.lines).toEqual([
      expect.objectContaining({ key: PostingKey.INVENTORY, debit: 250.01, credit: 0 }),
      expect.objectContaining({ key: PostingKey.GRNI, debit: 0, credit: 250.01 }),
    ]);
  });

  it('a count posts only the difference, and an even transfer posts nothing', () => {
    const count = stockPostingDocument({
      ...base,
      entryType: 'STOCK_RECONCILIATION',
      valueIn: 90,
      valueOut: 100,
    });
    expect(count!.lines.map((l) => [l.key, l.debit, l.credit])).toEqual([
      [PostingKey.INVENTORY, 0, 10],
      [PostingKey.INVENTORY_ADJUSTMENT, 10, 0],
    ]);
    expect(
      stockPostingDocument({ ...base, entryType: 'MATERIAL_TRANSFER', valueIn: 50, valueOut: 50 }),
    ).toBeNull();
  });

  it('every stock entry type has a contra account', () => {
    expect(Object.keys(STOCK_CONTRA_ACCOUNT).sort()).toEqual(
      [
        'MATERIAL_ISSUE',
        'MATERIAL_RECEIPT',
        'MATERIAL_TRANSFER',
        'OPENING_STOCK',
        'PRODUCTION_ISSUE',
        'PRODUCTION_RECEIPT',
        'PURCHASE_RECEIPT',
        'PURCHASE_RETURN',
        'REPACK',
        'SALES_ISSUE',
        'SALES_RETURN',
        'SCRAP',
        'STOCK_RECONCILIATION',
      ].sort(),
    );
  });

  it('retries back off from a minute to at most six hours', () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(3)).toBe(240_000);
    expect(retryDelayMs(20)).toBe(6 * 3_600_000);
  });
});
