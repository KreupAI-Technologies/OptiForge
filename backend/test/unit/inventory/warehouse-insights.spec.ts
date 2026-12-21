import { warehouseInsights } from '../../../src/modules/inventory/services/warehouse-insights';
import { ledgerMoves } from '../../../src/modules/inventory/services/stock-ledger';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const W = 'wh-1';
const line = (itemId: string, quantity: number, side: 'to' | 'from', loc = 'L1') => ({
  itemId,
  itemCode: itemId.toUpperCase(),
  itemName: itemId,
  quantity,
  rate: 10,
  [side === 'to' ? 'toLocationId' : 'fromLocationId']: `${W}:${loc}`,
});
const entry = (id: string, date: string, entryType: string, lines: any[]) => ({
  id,
  entryNumber: id.toUpperCase(),
  entryType,
  postingDate: date,
  postingTime: `${date}T10:00:00`,
  lines,
});

describe('warehouseInsights', () => {
  const today = new Date(2026, 11, 19, 12);
  const moves = ledgerMoves(
    [
      entry('r1', '2026-11-03', 'Material Receipt', [
        line('a', 100, 'to'),
        line('b', 40, 'to', 'L3'),
      ]),
      entry('i1', '2026-12-10', 'Material Issue', [line('a', 30, 'from')]),
    ] as any,
    { warehouseId: W },
  );

  const result = warehouseInsights({
    storageCapacity: 1000,
    locations: [
      {
        id: 'L1',
        locationCode: 'A-01-01',
        zone: 'A',
        aisle: '01',
        rack: 'R1',
        bin: '01',
        maxCapacity: 80,
      },
      {
        id: 'L2',
        locationCode: 'A-01-02',
        zone: 'A',
        aisle: '01',
        rack: 'R1',
        bin: '02',
        maxCapacity: 20,
      },
      {
        id: 'L3',
        locationCode: 'B-01-01',
        zone: 'B',
        aisle: '01',
        rack: 'R1',
        bin: '01',
        maxCapacity: 100,
      },
      { id: 'L4', locationCode: 'DOCK', zone: null, maxCapacity: 0 },
    ],
    binStock: [
      { locationId: 'L1', itemId: 'a', quantity: 70 },
      { locationId: 'L2', itemId: 'c', quantity: '20' },
      { locationId: 'L3', itemId: 'b', quantity: 40 },
      { locationId: 'L3', itemId: 'x', quantity: 0 },
    ],
    balances: [
      { itemId: 'a', itemCode: 'A', itemCategory: 'Raw', totalQuantity: 70, stockValue: 700 },
      {
        itemId: 'b',
        itemCode: 'B',
        itemCategory: 'Raw',
        totalQuantity: 40,
        stockValue: 400,
        belowReorderLevel: true,
      },
      { itemId: 'c', itemCode: 'C', itemCategory: null, totalQuantity: '20', stockValue: '900' },
      { itemId: 'z', itemCode: 'Z', itemCategory: 'Old', totalQuantity: 0, stockValue: 0 },
    ],
    moves,
    today,
    monthLabels: MONTHS,
  });

  it('measures zone occupancy from bin stock against location capacity', () => {
    expect(result.zones).toEqual([
      {
        zone: 'A',
        locations: 2,
        occupiedLocations: 2,
        aisles: 1,
        capacity: 100,
        utilized: 90,
        itemsStored: 2,
        utilizationPercentage: 90,
      },
      {
        zone: 'B',
        locations: 1,
        occupiedLocations: 1,
        aisles: 1,
        capacity: 100,
        utilized: 40,
        itemsStored: 1,
        utilizationPercentage: 40,
      },
      {
        zone: 'Unzoned',
        locations: 1,
        occupiedLocations: 0,
        aisles: 0,
        capacity: 0,
        utilized: 0,
        itemsStored: 0,
        utilizationPercentage: 0,
      },
    ]);
    expect(result.layout).toEqual({
      zones: 3,
      aisles: 2,
      racks: 2,
      bins: 3,
      locations: 4,
      occupiedLocations: 3,
    });
    expect(result.capacity.utilizationPercentage).toBe(65);
  });

  it('groups stock by category by value and skips empty balances', () => {
    expect(result.stock.items).toBe(3);
    expect(result.stock.value).toBe(2000);
    expect(
      result.stock.byCategory.map((c) => [c.category, c.itemCount, c.totalValue, c.percentage]),
    ).toEqual([
      ['Raw', 2, 1100, 55],
      ['Uncategorised', 1, 900, 45],
    ]);
  });

  it('reports movement and one activity row per entry, newest first', () => {
    expect(result.movement.receiptsLast30).toBe(0);
    expect(result.movement.issuesLast30).toBe(30);
    expect(result.movement.consumedLast365).toBe(30);
    expect(result.activity.map((a) => [a.entryNumber, a.inQty, a.outQty, a.lines])).toEqual([
      ['I1', 0, 30, 1],
      ['R1', 140, 0, 2],
    ]);
    expect(result.movement.monthly.slice(-2)).toEqual([
      { month: 'Nov', received: 140, issued: 0 },
      { month: 'Dec', received: 0, issued: 30 },
    ]);
  });

  it('flags full zones, low stock and unsized locations', () => {
    expect(result.attention.map((a) => [a.severity, a.title])).toEqual([
      ['critical', 'Zone A is 90% full'],
      ['warning', '1 item below reorder level'],
      ['info', '1 location has no capacity set'],
    ]);
  });

  it('flags stock on hand that is not yet in a bin', () => {
    const r = warehouseInsights({
      locations: [{ id: 'L1', locationCode: 'A', zone: 'A', maxCapacity: 10 }],
      binStock: [{ locationId: 'L1', itemId: 'a', quantity: 4 }],
      balances: [{ itemId: 'a', totalQuantity: 10, stockValue: 1 }],
      moves: [],
      today,
      monthLabels: MONTHS,
    });
    expect(r.attention.map((a) => a.title)).toEqual(['6 units on hand are not in a bin']);
  });

  it('falls back to on-hand stock against warehouse capacity without locations', () => {
    const r = warehouseInsights({
      storageCapacity: 400,
      locations: [],
      binStock: [],
      balances: [{ itemId: 'a', totalQuantity: 100, stockValue: 1 }],
      moves: [],
      today,
      monthLabels: MONTHS,
    });
    expect(r.capacity.utilizationPercentage).toBe(25);
    expect(r.attention[0].title).toBe('No storage locations defined');
    expect(r.movement.turnover).toBe(0);
  });
});
