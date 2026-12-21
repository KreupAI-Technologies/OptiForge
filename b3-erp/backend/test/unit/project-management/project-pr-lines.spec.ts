import { buildRequisitionItems } from '../../../src/modules/project-management/services/project-pr-lines';

const details = [
  {
    id: 'd1',
    itemId: 'i1',
    quantity: 10,
    uom: 'NOS',
    item: { itemCode: 'SS-01', itemName: 'Sheet', lastPurchasePrice: '12.5' },
  },
  {
    id: 'd2',
    itemId: 'i2',
    quantity: 4,
    uom: null,
    item: {
      itemCode: 'HG-02',
      itemName: null,
      itemDescription: 'Hinge',
      baseUOM: 'PCS',
      standardCost: 3,
    },
  },
];

describe('buildRequisitionItems', () => {
  it('uses the planner quantities and item prices', () => {
    const items = buildRequisitionItems(
      details,
      [
        { bomDetailId: 'd2', quantity: 6, preferredVendor: 'Acme' },
        { bomDetailId: 'd1', quantity: 3, preferredVendor: 'Generic' },
      ],
      '2026-12-31',
    );
    expect(items).toEqual([
      expect.objectContaining({
        lineNumber: 1,
        itemId: 'i2',
        itemName: 'Hinge',
        uom: 'PCS',
        quantity: 6,
        estimatedUnitPrice: 3,
        estimatedTotal: 18,
        notes: 'Preferred vendor: Acme',
      }),
      expect.objectContaining({
        lineNumber: 2,
        itemId: 'i1',
        itemCode: 'SS-01',
        uom: 'NOS',
        quantity: 3,
        estimatedTotal: 37.5,
      }),
    ]);
    expect(items[1].notes).toBeUndefined();
  });

  it('refuses empty, unknown, duplicate and non-positive lines', () => {
    expect(() => buildRequisitionItems(details, [], '2026-12-31')).toThrow('at least one');
    expect(() =>
      buildRequisitionItems(details, [{ bomDetailId: 'x', quantity: 1 }], '2026-12-31'),
    ).toThrow('not on');
    expect(() =>
      buildRequisitionItems(
        details,
        [
          { bomDetailId: 'd1', quantity: 1 },
          { bomDetailId: 'd1', quantity: 2 },
        ],
        '2026-12-31',
      ),
    ).toThrow('twice');
    expect(() =>
      buildRequisitionItems(details, [{ bomDetailId: 'd1', quantity: 0 }], '2026-12-31'),
    ).toThrow('more than 0');
  });
});
