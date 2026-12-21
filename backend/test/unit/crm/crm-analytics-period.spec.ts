import {
  idsToResolve,
  inPeriod,
  periodDays,
  periodStart,
  sourceBreakdown,
} from '../../../src/modules/crm/engines/crm-analytics-period';

describe('CRM analytics period helpers', () => {
  it('maps the screen periods and numbers to days; anything else is all time', () => {
    expect(periodDays('week')).toBe(7);
    expect(periodDays('quarter')).toBe(91);
    expect(periodDays('45')).toBe(45);
    expect(periodDays(undefined)).toBe(0);
    expect(periodDays('decade')).toBe(0);
    expect(periodDays('-3')).toBe(0);
  });

  it('filters by creation date inside the window', () => {
    const now = new Date('2026-12-19T00:00:00Z');
    const since = periodStart(7, now);
    expect(inPeriod('2026-12-15T00:00:00Z', since)).toBe(true);
    expect(inPeriod('2026-12-01T00:00:00Z', since)).toBe(false);
    expect(inPeriod(null, since)).toBe(false);
    expect(inPeriod(null, periodStart(0, now))).toBe(true);
  });

  it('groups leads by source with share and wins', () => {
    const out = sourceBreakdown(
      [
        { leadSource: 'Website', status: 'won' },
        { leadSource: 'Website', status: 'new' },
        { leadSource: 'Referral', status: 'won' },
        { leadSource: '', status: 'new' },
      ],
      'won',
    );
    expect(out[0]).toEqual({ source: 'Website', count: 2, won: 1, share: 50 });
    expect(out.find((b) => b.source === 'Not recorded')?.count).toBe(1);
  });

  it('only resolves owner keys that are user ids', () => {
    expect(idsToResolve(['Asha', '0b0e0b8c-1c2d-4e5f-8a9b-0c1d2e3f4a5b', 'Asha'])).toEqual([
      '0b0e0b8c-1c2d-4e5f-8a9b-0c1d2e3f4a5b',
    ]);
  });
});
