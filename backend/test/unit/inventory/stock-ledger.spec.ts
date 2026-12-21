import {
  entryImpact,
  itemStockAnalytics,
  ledgerMoves,
  movedAt,
  movementSummary,
  stockLedger,
} from '../../../src/modules/inventory/services/stock-ledger';

const LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const today = new Date(2026, 11, 19);
const at = (y: number, m: number, d: number) => new Date(y, m, d, 10);

const line = (over: Record<string, unknown>) => ({
  itemId: 'i1',
  itemCode: 'I-1',
  itemName: 'Bolt',
  quantity: 10,
  rate: 5,
  ...over,
});
const entries = [
  {
    id: 'e1',
    entryNumber: 'SE-1',
    entryType: 'Purchase Receipt',
    postingTime: at(2026, 9, 1),
    supplierName: 'Steel Co',
    referenceNumber: 'GRN-1',
    lines: [line({ quantity: 100, rate: 5, toLocationId: 'W1:A1', toLocationName: 'A1' })],
  },
  {
    id: 'e2',
    entryNumber: 'SE-2',
    entryType: 'Material Issue',
    postingTime: at(2026, 10, 1),
    lines: [line({ quantity: 30, fromLocationId: 'W1:A1' })],
  },
  {
    id: 'e3',
    entryNumber: 'SE-3',
    entryType: 'Material Transfer',
    postingTime: at(2026, 10, 15),
    lines: [line({ quantity: 20, fromLocationId: 'W1:A1', toLocationId: 'W2:B1' })],
  },
  {
    id: 'e4',
    entryNumber: 'SE-4',
    entryType: 'Purchase Receipt',
    postingTime: at(2026, 11, 10),
    supplierName: 'Steel Co',
    lines: [
      line({ quantity: 50, rate: 6, toLocationId: 'W1:A1' }),
      line({ itemId: 'i2', quantity: 7, toLocationId: 'W1:A1' }),
    ],
  },
  {
    id: 'e5',
    entryNumber: 'SE-5',
    entryType: 'Material Issue',
    postingTime: at(2026, 11, 12),
    lines: [line({ quantity: 15, fromLocationId: 'W1:A1' })],
  },
];

describe('stock ledger', () => {
  it('moves stock like posting does, per warehouse', () => {
    const moves = ledgerMoves(entries, { itemId: 'i1', warehouseId: 'W1' });
    expect(moves.map((m) => `${m.entryNumber}:${m.direction}:${m.quantity}`)).toEqual([
      'SE-1:in:100',
      'SE-2:out:30',
      'SE-3:out:20',
      'SE-4:in:50',
      'SE-5:out:15',
    ]);
    expect(moves[0]).toMatchObject({
      party: 'Steel Co',
      reference: 'GRN-1',
      value: 500,
      transfer: false,
    });
    expect(moves[2].transfer).toBe(true);
  });

  it('report: opening, totals, running balance; transfers net out without a warehouse filter', () => {
    const r = stockLedger(entries, { itemId: 'i1', startDate: '2026-11-01' });
    expect(r.summary).toEqual({
      openingBalance: 100,
      totalIn: 70,
      totalOut: 65,
      closingBalance: 105,
    });
    expect(r.entries.map((e) => e.balanceAfter)).toEqual([70, 50, 70, 120, 105]);
    const w2 = stockLedger(entries, { itemId: 'i1', warehouseId: 'W2' });
    expect(w2.summary.closingBalance).toBe(20);
  });

  it('item analytics: consumption excludes transfers, cover, rates', () => {
    const moves = ledgerMoves(entries, { itemId: 'i1', warehouseId: 'W1' });
    const a = itemStockAnalytics(
      moves,
      { quantity: 85, reorderLevel: 40, valuationRate: 5.5 },
      today,
      LABELS,
    );
    expect(a).toMatchObject({
      consumedLast90: 45,
      consumedLast365: 45,
      averageDailyUsage: 0.5,
      daysOfCover: 170,
      daysToReorder: 90,
      stockValue: 467.5,
    });
    expect(a.receiptRates).toEqual({ receipts: 2, min: 5, max: 6, latest: 6, average: 5.33 });
    expect(a.monthly.find((m) => m.month === 'Nov')).toEqual({
      month: 'Nov',
      received: 0,
      issued: 50,
    });
    expect(a.recentReceipts.map((m) => m.entryNumber)).toEqual(['SE-4', 'SE-1']);
    expect(a.turnover).not.toBeNull();
  });
});

describe('movedAt', () => {
  it('uses the (back-dated) posting date with the posting time of day', () => {
    expect(
      movedAt({
        postingDate: new Date('2026-12-01T00:00:00Z'),
        postingTime: new Date('2026-12-19T09:30:00Z'),
      })?.toISOString(),
    ).toBe('2026-12-01T09:30:00.000Z');
    expect(movedAt({ postingDate: '2026-11-05' })?.toISOString()).toBe('2026-11-05T00:00:00.000Z');
    expect(movedAt({ postingTime: new Date('2026-12-19T09:30:00Z') })?.toISOString()).toBe(
      '2026-12-19T09:30:00.000Z',
    );
    expect(movedAt({})).toBeNull();
  });
});

describe('movement summary and entry impact', () => {
  const moves = ledgerMoves(
    entries.map((e) => ({ ...e, toWarehouseName: 'Main', fromWarehouseName: 'Main' })),
  );
  it('per warehouse in a range, transfers kept apart from receipts/issues', () => {
    const r = movementSummary(moves, { from: new Date(2026, 10, 1), to: new Date(2027, 0, 1) });
    const w1 = r.warehouses.find((w) => w.warehouseId === 'W1')!;
    expect(w1).toMatchObject({
      opening: 100,
      receipts: 57,
      issues: 45,
      transfersIn: 0,
      transfersOut: 20,
      net: -8,
      closing: 92,
    });
    const w2 = r.warehouses.find((w) => w.warehouseId === 'W2')!;
    expect(w2).toMatchObject({ opening: 0, transfersIn: 20, closing: 20 });
    expect(r.totals).toMatchObject({ receipts: 57, issues: 45, transfers: 20, closing: 112 });
    expect(r.receiptsByType).toEqual([{ entryType: 'Purchase Receipt', quantity: 57 }]);
    expect(r.issuesByType).toEqual([{ entryType: 'Material Issue', quantity: 45 }]);
    expect(r.topItems[0]).toMatchObject({ itemId: 'i1', movements: 5, quantity: 135 });
  });
  it('quantity before and after one entry', () => {
    expect(entryImpact(moves, 'e3')).toEqual([
      expect.objectContaining({
        itemId: 'i1',
        warehouseId: 'W1',
        direction: 'out',
        quantity: 20,
        before: 70,
        after: 50,
      }),
      expect.objectContaining({
        itemId: 'i1',
        warehouseId: 'W2',
        direction: 'in',
        quantity: 20,
        before: 0,
        after: 20,
      }),
    ]);
  });
});
