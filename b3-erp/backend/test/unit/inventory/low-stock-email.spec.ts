import {
  buildLowStockEmail,
  sortLowStock,
} from '../../../src/modules/inventory/services/low-stock-email';

describe('low-stock email', () => {
  const rows = [
    {
      itemCode: 'B',
      itemName: 'Bolt',
      currentQuantity: 5,
      reorderLevel: 10,
      reorderQuantity: 50,
      uom: 'NOS',
    },
    { itemCode: 'S', itemName: 'Sheet <SS304>', currentQuantity: 0, reorderLevel: 4, uom: 'SHT' },
    { itemCode: 'A', itemName: 'Angle', currentQuantity: 1, reorderLevel: 20 },
  ];

  it('lists out-of-stock items first, then the largest shortfall', () => {
    expect(sortLowStock(rows).map((r) => r.itemCode)).toEqual(['S', 'A', 'B']);
  });

  it('builds subject, escaped HTML and text', () => {
    const mail = buildLowStockEmail('Acme & Co', rows, new Date('2026-12-20T10:00:00Z'));
    expect(mail.subject).toBe(
      'Low stock: 3 items at or below reorder level (Acme & Co, 2026-12-20)',
    );
    expect(mail.html).toContain('Acme &amp; Co');
    expect(mail.html).toContain('Sheet &lt;SS304&gt;');
    expect(mail.html).toContain('1 out of stock');
    expect(mail.text).toContain('B Bolt: 5 NOS (reorder at 10 NOS, order 50 NOS)');
  });
});
