import {
  UNSCHEDULED,
  forecastReport,
  targetMonths,
} from '../../src/modules/crm/engines/forecast-report';

const lead = (over: Record<string, unknown>) => ({
  status: 'qualified',
  estimatedValue: '1000',
  probability: 50,
  estimatedCloseDate: '2026-12-20',
  assignedTo: 'Sarah',
  ...over,
});

describe('forecastReport', () => {
  const now = new Date(2026, 11, 10);

  it('splits the open value into committed, best case and pipeline', () => {
    const r = forecastReport(
      [
        lead({ probability: 80 }),
        lead({ probability: 50 }),
        lead({ probability: 10 }),
        lead({ probability: 90, estimatedCloseDate: null }),
      ],
      [],
      now,
    );
    expect(r.byMonth).toEqual([
      expect.objectContaining({
        month: '2026-12',
        count: 3,
        value: 3000,
        committed: 1000,
        bestCase: 2000,
      }),
      expect.objectContaining({ month: UNSCHEDULED, count: 1, committed: 1000 }),
    ]);
    expect(r.byOwner[0]).toMatchObject({ owner: 'Sarah', count: 4, value: 4000, winRate: null });
  });

  it('counts won leads as closed in the month they were won, and the win rate per person', () => {
    const r = forecastReport(
      [
        lead({ status: 'won', wonAt: '2026-11-05T10:00:00' }),
        lead({ status: 'won', wonAt: '2026-11-15T10:00:00' }),
        lead({ status: 'lost' }),
      ],
      [],
      now,
    );
    expect(r.byMonth).toEqual([
      expect.objectContaining({ month: '2026-11', closed: 2000, count: 0 }),
    ]);
    expect(r.byOwner[0]).toMatchObject({ closed: 2000, won: 2, lost: 1, winRate: 67 });
  });

  it('spreads a target over its months and prefers personal targets to team ones', () => {
    const quarter = { startDate: '2026-10-01', endDate: '2026-12-31' };
    expect(targetMonths(quarter)).toEqual(['2026-10', '2026-11', '2026-12']);
    const r = forecastReport(
      [],
      [
        { ...quarter, type: 'individual', target: '300', assignedTo: 'Sarah' },
        { ...quarter, type: 'team', target: 900, assignedTo: 'West' },
      ],
      now,
    );
    expect(r.byMonth.map((m) => [m.month, m.target])).toEqual([
      ['2026-10', 100],
      ['2026-11', 100],
      ['2026-12', 100],
    ]);
    expect(r.byOwner).toEqual([expect.objectContaining({ owner: 'Sarah', target: 300 })]);
  });
});
