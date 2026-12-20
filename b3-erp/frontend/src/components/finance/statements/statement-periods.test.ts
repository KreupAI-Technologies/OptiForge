import { formatPercent, resolvePeriod } from './statement-periods';

const now = new Date(2026, 4, 17); // 17 May 2026, local time

describe('resolvePeriod', () => {
  it('leaves the start to the server for the financial year to date', () => {
    expect(resolvePeriod('fy-to-date', now)).toEqual({ to: '2026-05-17' });
  });

  it('gives whole months and quarters as local days', () => {
    expect(resolvePeriod('this-month', now)).toEqual({ from: '2026-05-01', to: '2026-05-31' });
    expect(resolvePeriod('last-month', now)).toEqual({ from: '2026-04-01', to: '2026-04-30' });
    expect(resolvePeriod('this-quarter', now)).toEqual({ from: '2026-04-01', to: '2026-06-30' });
    expect(resolvePeriod('last-quarter', now)).toEqual({ from: '2026-01-01', to: '2026-03-31' });
    expect(resolvePeriod('last-year', now)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
  });

  it('rolls the last quarter back over the year end', () => {
    expect(resolvePeriod('last-quarter', new Date(2026, 1, 3))).toEqual({ from: '2025-10-01', to: '2025-12-31' });
  });

  it('uses custom dates as typed', () => {
    expect(resolvePeriod('custom', now, { from: '2026-02-01', to: '2026-02-15' })).toEqual({ from: '2026-02-01', to: '2026-02-15' });
    expect(resolvePeriod('custom', now, {})).toEqual({ from: undefined, to: '2026-05-17' });
  });
});

it('shows missing percentages as a dash', () => {
  expect(formatPercent(null)).toBe('—');
  expect(formatPercent(12.345)).toBe('12.3%');
});
