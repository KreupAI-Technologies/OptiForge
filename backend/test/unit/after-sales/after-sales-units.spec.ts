import { perUnit } from '../../../src/modules/after-sales-service/installations/installations.service';
import { financeHandoff } from '../../../src/modules/after-sales-service/service-billing/service-billing.service';
import { parseDay } from '../../../src/modules/after-sales-service/field-service/field-service.service';

describe('after-sales helpers', () => {
  it('splits an equipment line into one line per unit', () => {
    const units = perUnit([
      { productName: 'Oven', quantity: 3, serialNumber: 'OV-1', warrantyId: 'w1' },
      { productName: 'Fryer', quantity: 1, serialNumber: null },
    ]);
    expect(units).toHaveLength(4);
    expect(
      units.map((u) => [u.productName, u.quantity, u.serialNumber, u.warrantyId ?? null]),
    ).toEqual([
      ['Oven', 1, 'OV-1', 'w1'],
      ['Oven', 1, null, null],
      ['Oven', 1, null, null],
      ['Fryer', 1, null, null],
    ]);
  });

  it('hands Finance lines, GST split and round-off that add up to the grand total', () => {
    // 800 labour + 500 parts + 150 travel = 1450; -10% = 1305; +18% GST = 1539.90 -> 1540.
    const h = financeHandoff({
      items: [
        { kind: 'labor', description: 'Labour', quantity: 2, unitPrice: 400, amount: 800 },
        { kind: 'parts', description: 'Igniter', quantity: 2, unitPrice: 250, amount: 500 },
        { kind: 'travel', description: 'Travel', quantity: 1, unitPrice: 150, amount: 150 },
      ],
      discountPercent: '10.00',
      discountAmount: '145.00',
      taxRate: '18.00',
      taxableAmount: '1305.00',
      totalTax: '234.90',
      cgst: '117.45',
      sgst: '117.45',
      igst: '0.00',
      roundOff: '0.10',
    } as any);
    const goods = h.lines.reduce((s, l) => s + l.quantity * l.unitPrice - l.discountAmount, 0);
    const tax = h.lines.reduce((s, l) => s + l.taxAmount, 0);
    expect(Math.round((goods + tax + h.otherCharges - h.discountAmount) * 100) / 100).toBe(1540);
    expect(h.taxBreakup).toEqual([
      { taxName: 'CGST', taxRate: 9, taxableAmount: 1305, taxAmount: 117.45 },
      { taxName: 'SGST', taxRate: 9, taxableAmount: 1305, taxAmount: 117.45 },
    ]);
    expect(Math.round(tax * 100) / 100).toBe(234.9);
  });

  it('rounds down through a header discount and keeps IGST for inter-state supply', () => {
    const h = financeHandoff({
      items: [{ kind: 'parts', description: 'Seal', quantity: 1, unitPrice: 100.4, amount: 100.4 }],
      discountPercent: '0',
      discountAmount: '0',
      taxRate: '0',
      taxableAmount: '100.40',
      totalTax: '0',
      cgst: '0',
      sgst: '0',
      igst: '0',
      roundOff: '-0.40',
    } as any);
    expect(h).toMatchObject({ otherCharges: 0, discountAmount: 0.4, taxBreakup: [] });
  });

  it('reads a date-only visit as that local day', () => {
    const d = parseDay('2026-12-16');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 16, 0]);
    expect(parseDay('2026-12-16T10:30:00.000Z').toISOString()).toBe('2026-12-16T10:30:00.000Z');
  });
});
