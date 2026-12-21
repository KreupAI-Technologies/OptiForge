import { financialYearsAround } from '../../../src/modules/finance/services/financial-period-seeder.service';

describe('financialYearsAround', () => {
  it('gives the previous, current and next April-March year', () => {
    const years = financialYearsAround(new Date('2026-12-16T10:00:00Z'));
    expect(years.map((y) => y.yearCode)).toEqual(['FY2025-26', 'FY2026-27', 'FY2027-28']);
    const current = years.find((y) => y.isCurrent)!;
    expect(current.startDate.toISOString().slice(0, 10)).toBe('2026-04-01');
    expect(current.endDate.toISOString().slice(0, 10)).toBe('2027-03-31');
  });

  it('treats January to March as the year that started the April before', () => {
    const current = financialYearsAround(new Date('2027-02-10T00:00:00Z')).find(
      (y) => y.isCurrent,
    )!;
    expect(current.yearCode).toBe('FY2026-27');
  });

  it('follows a calendar-year company', () => {
    const years = financialYearsAround(new Date('2026-12-16T00:00:00Z'), 0);
    expect(years.map((y) => y.yearCode)).toEqual(['FY2025', 'FY2026', 'FY2027']);
    expect(years[1].endDate.toISOString().slice(0, 10)).toBe('2026-12-31');
  });
});
