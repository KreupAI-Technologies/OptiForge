import {
  abcAnalysis,
  agingBuckets,
  belowReorder,
  valuationByCategory,
} from '../../../src/modules/inventory/services/stock-analytics';

const row = (itemId: string, value: number, extra: Record<string, unknown> = {}) => ({
  itemId,
  itemCode: itemId.toUpperCase(),
  itemName: `Item ${itemId}`,
  availableQuantity: 10,
  totalQuantity: 10,
  stockValue: value,
  ...extra,
});

describe('stock analytics', () => {
  it('classifies items by cumulative value (80/15/5)', () => {
    const r = abcAnalysis([
      row('a', 700),
      row('b', 150),
      row('c', 100),
      row('d', 50),
      row('a', 100),
    ]);
    expect(r.totalValue).toBe(1100);
    expect(r.items.map((i) => [i.itemId, i.class])).toEqual([
      ['a', 'A'],
      ['b', 'B'],
      ['c', 'C'],
      ['d', 'C'],
    ]);
    expect(r.aClass).toEqual({ count: 1, value: 800, percentage: 72.73 });
    expect(r.cClass.count).toBe(2);
  });

  it('buckets stock by days since it last moved', () => {
    const today = new Date('2026-12-19T00:00:00Z');
    const b = agingBuckets(
      [
        row('a', 10, { lastIssueDate: '2026-12-01' }),
        row('b', 20, { lastReceiptDate: '2026-08-01' }),
        row('c', 30, { lastReceiptDate: '2025-01-01' }),
        row('d', 40, { totalQuantity: 0 }),
      ],
      today,
    );
    expect(b.map((x) => x.count)).toEqual([1, 0, 0, 1, 1]);
    expect(b[4].value).toBe(30);
  });

  it('groups value by category and lists items at or under reorder level', () => {
    expect(
      valuationByCategory([
        row('a', 10, { itemCategory: 'Steel' }),
        row('b', 5, { itemCategory: null }),
      ]),
    ).toEqual([
      { category: 'Steel', itemCount: 1, quantity: 10, value: 10 },
      { category: 'Uncategorised', itemCount: 1, quantity: 10, value: 5 },
    ]);
    expect(
      belowReorder([
        row('a', 1, { reorderLevel: 10 }),
        row('b', 1, { reorderLevel: 5 }),
        row('c', 1),
      ]).map((r) => r.itemId),
    ).toEqual(['a']);
  });
});
