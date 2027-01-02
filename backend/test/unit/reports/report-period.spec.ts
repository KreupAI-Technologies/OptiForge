import { inPeriod } from '../../../src/modules/reports/services/report-period';

describe('inPeriod', () => {
  it('counts today as one of the last N days', () => {
    expect(inPeriod('d', 'last-7-days')).toBe('(d >= CURRENT_DATE - 6 AND d < CURRENT_DATE + 1)');
    expect(inPeriod('d', 'last-30-days')).toBe('(d >= CURRENT_DATE - 29 AND d < CURRENT_DATE + 1)');
  });
});
