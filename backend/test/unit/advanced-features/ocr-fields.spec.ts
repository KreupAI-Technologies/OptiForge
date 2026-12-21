import {
  extractOcrFields,
  parseOcrAmount,
} from '../../../src/modules/advanced-features/services/ocr-fields';

const byName = (text: string) =>
  Object.fromEntries(extractOcrFields(text).map((f) => [f.name, f.value]));

describe('extractOcrFields', () => {
  it('reads the header of a typical GST invoice', () => {
    const text = [
      'TAX INVOICE',
      'Acme Steel Pvt Ltd  GSTIN: 27AABCU9603R1ZM',
      'Invoice No: INV-2026-0042',
      'Invoice Date: 12/11/2026',
      'PO No.: PO/2026/118',
      'Bill to: B3 Macbis  GSTIN 29AAGCB1286Q1Z5',
      'Sub Total 1,00,000.00',
      'IGST 18% 18,000.00',
      'Grand Total: Rs. 1,18,000.00',
      'Due Date: 12/12/2026',
      'accounts@acmesteel.in',
    ].join('\n');
    expect(byName(text)).toEqual({
      invoiceNumber: 'INV-2026-0042',
      poNumber: 'PO/2026/118',
      documentDate: '12/11/2026',
      dueDate: '12/12/2026',
      totalAmount: '1,18,000.00',
      taxAmount: '18,000.00',
      gstin1: '27AABCU9603R1ZM',
      gstin2: '29AAGCB1286Q1Z5',
      email: 'accounts@acmesteel.in',
    });
  });

  it('takes a value from the next line when the label stands alone', () => {
    expect(byName('Invoice Number\nAB-77\nTotal\n2500')).toMatchObject({
      invoiceNumber: 'AB-77',
      totalAmount: '2500',
    });
  });

  it('prefers grand total over a plain total line and ignores sub total', () => {
    const f = byName('Sub-total 900\nTotal 950\nGrand Total 1,121.00');
    expect(f.totalAmount).toBe('1,121.00');
  });

  it('reports nothing it cannot find', () => {
    expect(extractOcrFields('Hello world\nno numbers here')).toEqual([]);
    expect(extractOcrFields('')).toEqual([]);
  });

  it('does not read a word as a document number', () => {
    expect(byName('Invoice No: pending')).not.toHaveProperty('invoiceNumber');
  });

  it('falls back to PAN when no GSTIN is printed', () => {
    expect(byName('PAN: AABCU9603R')).toMatchObject({ pan: 'AABCU9603R' });
  });

  it('keeps the source line for checking', () => {
    const [f] = extractOcrFields('Receipt No: R-19');
    expect(f).toEqual({
      name: 'receiptNumber',
      label: 'Receipt number',
      value: 'R-19',
      source: 'Receipt No: R-19',
    });
  });
});

describe('parseOcrAmount', () => {
  it('parses Indian grouping', () => {
    expect(parseOcrAmount('1,18,000.00')).toBe(118000);
    expect(parseOcrAmount('abc')).toBeNull();
    expect(parseOcrAmount(undefined)).toBeNull();
  });
});
