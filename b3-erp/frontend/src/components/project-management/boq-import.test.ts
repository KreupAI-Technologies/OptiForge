import { boqLineIssues, boqName, boqRowToLine, isSpreadsheet } from './boq-import';

describe('boq-import', () => {
  it('maps common header spellings', () => {
    expect(boqRowToLine({ 'Item Description': 'Sink', Qty: '2', 'Unit Price': '1,250.50', UOM: 'NOS', SKU: 'SNK-1' })).toEqual({
      description: 'Sink', quantity: 2, rate: 1250.5, unit: 'NOS', category: undefined, specifications: undefined, itemCode: 'SNK-1',
    });
  });

  it('skips rows without a description', () => {
    expect(boqRowToLine({ Qty: '2' })).toBeNull();
  });

  it('flags lines the API would refuse', () => {
    expect(boqLineIssues({ description: 'Sink', quantity: 2, rate: 10 })).toEqual([]);
    expect(boqLineIssues({ description: 'Sink', quantity: 0, rate: -1 })).toEqual(['Quantity must be above 0', 'Rate cannot be negative']);
    expect(boqLineIssues({ description: 'Sink', quantity: NaN, rate: 1 })).toEqual(['Quantity is not a number']);
  });

  it('names the BOQ from version and description', () => {
    expect(boqName('1.1', '')).toBe('BOQ v1.1');
    expect(boqName(' 2 ', 'Revised kitchen')).toBe('BOQ v2 - Revised kitchen');
  });

  it('recognises spreadsheets', () => {
    expect(isSpreadsheet('boq.XLSX')).toBe(true);
    expect(isSpreadsheet('boq.csv')).toBe(true);
    expect(isSpreadsheet('boq.pdf')).toBe(false);
  });
});
