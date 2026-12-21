import { versionRows } from '../../src/modules/cpq/services/quote-version-rows';

const q = (
  id: string,
  n: string,
  version: number,
  total: number,
  parent?: string,
  status = 'draft',
) => ({
  id,
  quoteNumber: n,
  version,
  parentQuoteId: parent ?? null,
  customerName: 'Acme',
  totalAmount: total,
  status,
  createdBy: 'u',
  createdAt: '2026-12-01',
});

describe('quote version rows', () => {
  it('lists only quotes in a version chain, grouped under the first number', () => {
    const rows = versionRows(
      [
        q('a', 'QT-1', 1, 1000, undefined, 'sent'),
        q('b', 'QT-2', 2, 1200, 'a'),
        q('c', 'QT-3', 3, 900, 'b'),
        q('x', 'QT-9', 1, 50),
      ],
      [{ quoteId: 'a', changeDescription: 'Added hood' }],
    );
    expect(rows.map((r) => [r.quoteNumber, r.version, r.status, r.changeType])).toEqual([
      ['QT-1', 'v1', 'superseded', 'terms-updated'],
      ['QT-1', 'v2', 'superseded', 'price-increase'],
      ['QT-1', 'v3', 'draft', 'price-decrease'],
    ]);
    expect(rows[1].changes).toEqual(['Added hood']);
    expect(rows[2].changes).toEqual(['Revised from QT-2']);
  });
});
