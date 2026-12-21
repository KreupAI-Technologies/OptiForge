import { bomStage, stockCheck } from '../../../src/modules/project-management/services/stock-check';

describe('stockCheck', () => {
  const lines = [
    { id: 'd1', itemId: 'A', quantity: 10 },
    { id: 'd2', itemId: 'A', quantity: 5 },
    { id: 'd3', itemId: 'B', quantity: 4 },
    { id: 'd4', itemId: 'C', quantity: 2 },
  ];

  it('takes free stock in BOM order and reports the shortfall', () => {
    const out = stockCheck(
      'p1',
      lines,
      new Map([
        ['A', 12],
        ['B', 10],
      ]),
      [{ projectId: 'p2', bomDetailId: 'x', itemId: 'B', quantity: 8 }],
    );
    expect(out.map((r) => [r.bomDetailId, r.status, r.shortfallQty, r.freeQty])).toEqual([
      ['d1', 'Available', 0, 12],
      ['d2', 'Shortfall', 3, 2],
      ['d3', 'Shortfall', 2, 2],
      ['d4', 'Shortfall', 2, 0],
    ]);
  });

  it('marks lines this project reserved', () => {
    const out = stockCheck('p1', lines.slice(0, 1), new Map([['A', 10]]), [
      { projectId: 'p1', bomDetailId: 'd1', itemId: 'A', quantity: 10 },
    ]);
    expect(out[0]).toMatchObject({
      status: 'Reserved',
      reservedQty: 10,
      shortfallQty: 0,
      freeQty: 0,
    });
  });

  it('stages a BOM', () => {
    expect(bomStage([])).toBe('Pending');
    expect(bomStage([{ status: 'Available' }, { status: 'Shortfall' }])).toBe('Pending');
    expect(bomStage([{ status: 'Reserved' }, { status: 'Shortfall' }])).toBe('Processing');
    expect(bomStage([{ status: 'Reserved' }])).toBe('Completed');
  });
});
