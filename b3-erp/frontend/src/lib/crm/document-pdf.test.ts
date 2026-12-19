jest.mock('jspdf', () => jest.fn());
jest.mock('jspdf-autotable', () => jest.fn());

import { quoteLines } from './document-pdf';

describe('quoteLines', () => {
  it('reads the item shapes the screens save', () => {
    expect(quoteLines([
      { name: 'Oven', quantity: 2, unitPrice: 100, total: 200 },
      { productName: 'Hood', quantity: 1, price: 50, discount: 5 },
    ])).toEqual([
      ['Oven', '2', '100.00', '', '200.00'],
      ['Hood', '1', '50.00', '5', '50.00'],
    ]);
    expect(quoteLines(null)).toEqual([]);
  });
});
