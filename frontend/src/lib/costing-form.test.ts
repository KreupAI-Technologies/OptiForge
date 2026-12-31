import { costFigures, fromLines, toLines } from './costing-form';

const line = (over: object) => ({ id: 'a', costEstimateId: 'e', itemNumber: '1', description: 'Ovens', category: 'Equipment package', costType: 'Material', unit: 'lot', quantity: '2.0000', unitCost: '50', totalCost: '100', ...over }) as any;

describe('costing form', () => {
  it('lists the lines in number order under their cost type', () => {
    const items = fromLines([line({ itemNumber: '10', costType: 'Subcontractor' }), line({ itemNumber: '2' })]);
    expect(items.map((i) => [i.category, i.quantity, i.totalCost])).toEqual([['materials', 2, 100], ['subcontractor', 2, 100]]);
  });

  it('keeps what the screen does not show', () => {
    const [item] = fromLines([line({ notes: 'quoted' })]);
    expect(toLines([item])[0]).toMatchObject({ category: 'Equipment package', costType: 'Material', notes: 'quoted' });
    expect(toLines([{ ...item, category: 'labor' }])[0]).toMatchObject({ category: 'labor', costType: 'Labor' });
  });

  it('adds the overheads on all lines and the margin on the sum', () => {
    const items = fromLines([line({}), line({ costType: 'Labor' })]);
    expect(costFigures(items, { manufacturing: 15, administrative: 5, margin: 10 })).toMatchObject({ subtotal: 200, total: 240, margin: 24, price: 264 });
  });
});
