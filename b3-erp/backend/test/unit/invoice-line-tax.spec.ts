import { lineTax } from '../../src/modules/finance/services/invoice.service';

describe('invoice lineTax', () => {
  it('taxes a line sent with only a rate, net of discount', () => {
    expect(lineTax({ quantity: 2, unitPrice: 500, discountAmount: 100, taxRate: 18 })).toBe(162);
  });
  it('keeps an amount the caller sent, including an explicit zero', () => {
    expect(lineTax({ quantity: 1, unitPrice: 100, taxRate: 18, taxAmount: 17.99 })).toBe(17.99);
    expect(lineTax({ quantity: 1, unitPrice: 100, taxRate: 18, taxAmount: 0 })).toBe(0);
  });
  it('is zero with no rate', () => {
    expect(lineTax({ quantity: 3, unitPrice: 10 })).toBe(0);
  });
});
