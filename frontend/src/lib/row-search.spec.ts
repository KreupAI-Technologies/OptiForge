import { rowMatches } from './row-search';

const row = {
  id: 'abc-123',
  vendorId: 'zz-9',
  name: 'Lakeside Resort',
  amount: 4500,
  contact: { city: 'Miami' },
  services: ['Welding', 'Polishing'],
};

describe('rowMatches', () => {
  it('keeps every row while nothing is typed', () => {
    expect(rowMatches(row, '  ')).toBe(true);
  });

  it('finds words in any order, in nested values and lists', () => {
    expect(rowMatches(row, 'miami lakeside')).toBe(true);
    expect(rowMatches(row, 'WELD')).toBe(true);
    expect(rowMatches(row, '4500')).toBe(true);
  });

  it('needs every word, and ignores internal ids', () => {
    expect(rowMatches(row, 'lakeside boston')).toBe(false);
    expect(rowMatches(row, 'abc-123')).toBe(false);
    expect(rowMatches(row, 'zz-9')).toBe(false);
  });
});
