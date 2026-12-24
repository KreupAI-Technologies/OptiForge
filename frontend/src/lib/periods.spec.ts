import { comingPeriods, fiscalYearOf, recentFiscalQuarters, recentFiscalYears, recentMonths } from './periods';

describe('periods', () => {
  const dec = new Date(2026, 11, 24);

  it('puts January to March in the financial year that began the April before', () => {
    expect(fiscalYearOf(new Date(2027, 2, 31))).toBe('2026-27');
    expect(fiscalYearOf(new Date(2027, 3, 1))).toBe('2027-28');
    expect(recentFiscalYears(2, dec)).toEqual(['2026-27', '2025-26']);
  });

  it('lists months and quarters newest first', () => {
    expect(recentMonths(2, dec)).toEqual([
      { value: '2026-12', label: 'December 2026' },
      { value: '2026-11', label: 'November 2026' },
    ]);
    expect(recentFiscalQuarters(5, dec).map((q) => q.value)).toEqual([
      'Q3-2026-27', 'Q2-2026-27', 'Q1-2026-27', 'Q4-2025-26', 'Q3-2025-26',
    ]);
  });

  it('offers forecast periods that lie ahead', () => {
    expect(comingPeriods(dec).map((p) => p.value)).toEqual(['Q1-2027', 'Q2-2027', 'H1-2027', '2027']);
  });
});
