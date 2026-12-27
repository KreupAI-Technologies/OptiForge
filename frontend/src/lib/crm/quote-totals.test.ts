import { quoteExtras, quoteTotals } from './quote-totals';

const lines = [{ quantity: 2, unitPrice: 500, discount: 100 }];

describe('totals of an edited quote', () => {
  it('returns the saved totals when nothing was changed', () => {
    const extras = quoteExtras({ subtotal: 1000, discountAmount: 200, taxAmount: 144 }, lines);
    expect(quoteTotals(lines, extras)).toEqual({ subtotal: 1000, totalDiscount: 200, tax: 144, total: 944 });
  });

  it('applies the same tax rate to a changed quantity', () => {
    const extras = quoteExtras({ subtotal: 1000, discountAmount: 100, taxAmount: 162 }, lines);
    expect(quoteTotals([{ ...lines[0], quantity: 4 }], extras)).toMatchObject({ tax: 342, total: 2242 });
  });

  it('keeps the rate of each line', () => {
    const taxed = [
      { quantity: 1, unitPrice: 100, discount: 0, tax: 0 },
      { quantity: 1, unitPrice: 100, discount: 0, tax: 20 },
    ];
    const extras = quoteExtras({ subtotal: 200, taxAmount: 20 }, taxed);
    expect(quoteTotals([{ ...taxed[0], quantity: 2 }, taxed[1]], extras)).toMatchObject({ tax: 20, total: 320 });
  });

  it('has no tax for a quote without lines', () => {
    expect(quoteTotals([], quoteExtras({}, []))).toEqual({ subtotal: 0, totalDiscount: 0, tax: 0, total: 0 });
  });
});
