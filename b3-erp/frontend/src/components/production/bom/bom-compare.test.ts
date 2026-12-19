import { compareBoms } from './bom-compare';
import type { BOM, BOMComponent } from '@/services/bom.service';

const line = (itemCode: string, quantity: number, unitCost: number): BOMComponent =>
  ({ id: itemCode, lineNumber: 1, itemId: `id-${itemCode}`, itemCode, itemName: itemCode, quantity, uom: 'NOS', scrapPercentage: 0, effectiveDate: '', isPhantom: false, unitCost, totalCost: quantity * unitCost }) as BOMComponent;
const bom = (components: BOMComponent[]) => ({ id: 'b', components } as unknown as BOM);

describe('compareBoms', () => {
  it('classifies added, removed and changed lines', () => {
    const rows = compareBoms(
      bom([line('A', 2, 10), line('B', 3, 5), line('C', 1, 7), line('E', 1, 1)]),
      bom([line('A', 2, 10), line('B', 2, 5), line('C', 1, 9), line('D', 4, 2)]),
    );
    const by = Object.fromEntries(rows.map((r) => [r.itemCode, r]));
    expect(by.A.changeType).toBe('unchanged');
    expect(by.B).toMatchObject({ changeType: 'quantity-changed', quantityChange: 1, quantityChangePercent: 50, costChange: 5 });
    expect(by.C).toMatchObject({ changeType: 'cost-changed', costChange: -2 });
    expect(by.D).toMatchObject({ changeType: 'removed', version1Quantity: null, version2Quantity: 4 });
    expect(by.E).toMatchObject({ changeType: 'added', version2Quantity: null });
  });

  it('adds up repeated lines of the same item', () => {
    const [row] = compareBoms(bom([line('A', 1, 10), line('A', 2, 10)]), bom([line('A', 3, 10)]));
    expect(row).toMatchObject({ changeType: 'unchanged', version1Quantity: 3, version1TotalCost: 30 });
  });
});
