import { isToday, localDay, monthRange } from './local-day';

describe('local-day', () => {
  it('formats the local calendar day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
    expect(localDay('not a date')).toBe('');
    expect(localDay('2026-03-01')).toBe('2026-03-01');
  });

  it('matches today only', () => {
    const now = new Date(2026, 11, 19, 10);
    expect(isToday(new Date(2026, 11, 19, 0, 1), now)).toBe(true);
    expect(isToday(new Date(2026, 11, 18, 23, 59), now)).toBe(false);
    expect(isToday(null, now)).toBe(false);
  });

  it('gives the month range', () => {
    expect(monthRange(new Date(2026, 1, 10))).toEqual({ from: '2026-02-01', to: '2026-02-28' });
  });
});
