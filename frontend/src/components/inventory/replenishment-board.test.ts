import { replenishmentCounts, replenishmentRows } from './replenishment-board';

const s = (id: string, priority: any, extra: any = {}) => ({
  id,
  itemCode: id.toUpperCase(),
  itemName: `Item ${id}`,
  currentStock: '2',
  reorderPoint: 5,
  suggestedQuantity: 10,
  priority,
  ...extra,
});

describe('replenishment board', () => {
  it('marks items already on an open requisition and lists the rest first by priority', () => {
    const rows = replenishmentRows(
      [s('a', 'low'), s('b', 'critical', { uom: 'KG', minimumStock: 1, maximumStock: 20 }), s('c', 'high')],
      [{ itemId: 'c', prId: 'p1', prNumber: 'PR-1', status: 'Draft', quantity: 8 }],
    );
    expect(rows.map((r) => [r.itemId, r.status])).toEqual([
      ['b', 'needs-requisition'],
      ['a', 'needs-requisition'],
      ['c', 'requisitioned'],
    ]);
    expect(rows[0]).toMatchObject({ uom: 'KG', minLevel: 1, maxLevel: 20, currentStock: 2 });
    expect(rows[2]).toMatchObject({ prNumber: 'PR-1', onOrderQty: 8, prStatus: 'Draft' });
    expect(replenishmentCounts(rows)).toEqual({ critical: 1, needsRequisition: 2, requisitioned: 1, total: 3 });
  });
});
