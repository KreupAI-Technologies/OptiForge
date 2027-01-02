import { inNamedPeriod } from './periods';

describe('inNamedPeriod', () => {
  // A Saturday.
  const today = new Date(2027, 0, 2);
  const at = (value: string, period: string) => inNamedPeriod(value, period, today);

  it('counts weeks from Monday, also across the year end', () => {
    expect(at('2026-12-28T10:00:00', 'week')).toBe(true);
    expect(at('2026-12-27T10:00:00', 'week')).toBe(false);
  });

  it('keeps months, quarters and years apart', () => {
    expect(at('2026-12-31T10:00:00', 'month')).toBe(false);
    expect(at('2026-12-31T10:00:00', 'last-month')).toBe(true);
    expect(at('2027-03-31T10:00:00', 'quarter')).toBe(true);
    expect(at('2026-12-31T10:00:00', 'year')).toBe(false);
  });

  it('keeps everything for "all" and leaves out rows without a date', () => {
    expect(at('', 'all')).toBe(true);
    expect(at('', 'today')).toBe(false);
  });
});
