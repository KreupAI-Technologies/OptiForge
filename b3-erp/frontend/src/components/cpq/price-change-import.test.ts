import { priceChangesFromRows } from './price-change-import';

describe('priceChangesFromRows', () => {
  it('maps rows and computes the change', () => {
    const { changes, skipped } = priceChangesFromRows([
      { 'Product Code': 'P-1', 'Product Name': 'Sink', 'Old Price': '1,000', 'New Price': '1050', Reason: 'Steel' },
      { SKU: 'P-2', Name: 'Hood', 'New Price': '200' },
      { 'Product Name': 'No code', 'New Price': '5' },
      { SKU: 'P-3', Name: 'Bad', 'New Price': 'x' },
    ]);
    expect(changes).toEqual([
      { productId: 'P-1', productName: 'Sink', oldPrice: 1000, newPrice: 1050, changePercent: 5, reason: 'Steel' },
      { productId: 'P-2', productName: 'Hood', oldPrice: 0, newPrice: 200, changePercent: 0, reason: undefined },
    ]);
    expect(skipped).toBe(2);
  });
});
