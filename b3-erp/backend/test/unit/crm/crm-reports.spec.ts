import {
  dateWindow,
  normalizeDefinition,
  runReport,
} from '../../../src/modules/crm/engines/report-runner.engine';
import { conversionReport, stampWonAt } from '../../../src/modules/crm/engines/conversion-report';
import {
  nextScheduledRun,
  resultToCsv,
} from '../../../src/modules/crm/services/crm-saved-report.service';

const now = new Date('2026-12-17T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000);

describe('CRM saved report runner', () => {
  const records = [
    { stage: 'won', amount: 100, ownerName: 'A', createdAt: daysAgo(2) },
    { stage: 'won', amount: 300, ownerName: 'B', createdAt: daysAgo(5) },
    { stage: 'lost', amount: 50, ownerName: 'A', createdAt: daysAgo(10) },
    { stage: 'won', amount: 1000, ownerName: 'A', createdAt: daysAgo(400) },
  ];

  it('groups by dimensions and computes metrics within the date range', () => {
    const r = runReport(
      {
        dataSource: 'opportunities',
        metrics: ['count', 'sum:amount', 'avg:amount'],
        dimensions: ['stage'],
        filters: [],
        dateRange: 'last_30_days',
      },
      records,
      now,
    );
    expect(r.totalRecords).toBe(3);
    expect(r.columns).toEqual(['stage', 'count', 'sum:amount', 'avg:amount']);
    expect(r.rows).toEqual([
      { stage: 'won', count: 2, 'sum:amount': 400, 'avg:amount': 200 },
      { stage: 'lost', count: 1, 'sum:amount': 50, 'avg:amount': 50 },
    ]);
  });

  it('applies filters and month grouping', () => {
    const r = runReport(
      {
        dataSource: 'opportunities',
        metrics: ['count'],
        dimensions: ['createdAt:month'],
        filters: [{ field: 'ownerName', operator: 'equals', value: 'a' }],
        dateRange: 'all_time',
      },
      records,
      now,
    );
    expect(r.totalRecords).toBe(3);
    expect(r.rows.map((x) => x['createdAt:month']).sort()).toEqual(['2025-11', '2026-12']);
  });

  it('returns a single total row with no dimensions, even with no data', () => {
    const r = runReport(
      {
        dataSource: 'leads',
        metrics: ['count', 'sum:x'],
        dimensions: [],
        filters: [],
        dateRange: 'all_time',
      },
      [],
      now,
    );
    expect(r.rows).toEqual([{ count: 0, 'sum:x': 0 }]);
  });

  it('validates definitions', () => {
    expect(() => normalizeDefinition({ dataSource: 'nope' })).toThrow(/data source/);
    expect(() => normalizeDefinition({ dataSource: 'leads', metrics: ['median:x'] })).toThrow(
      /metric/,
    );
    const d = normalizeDefinition(JSON.stringify({ metrics: [], dateRange: 'bogus' }), 'contacts');
    expect(d).toMatchObject({ dataSource: 'contacts', metrics: ['count'], dateRange: 'all_time' });
  });

  it('custom ranges include the whole end day', () => {
    const w = dateWindow({ dateRange: 'custom', dateFrom: '2026-12-01', dateTo: '2026-12-10' });
    expect(w.to!.toISOString()).toBe('2026-12-10T23:59:59.999Z');
  });

  it('writes CSV with formula cells neutralised', () => {
    const csv = resultToCsv({
      dataSource: 'leads',
      columns: ['name', 'count'],
      rows: [{ name: '=cmd()', count: 2 }],
      totalRecords: 2,
      generatedAt: '',
      from: null,
      to: null,
    });
    expect(csv).toBe("name,count\r\n'=cmd(),2");
  });

  it('schedules the next run', () => {
    expect(nextScheduledRun('weekly', now)!.toISOString()).toBe('2026-12-24T12:00:00.000Z');
    expect(nextScheduledRun(null, now)).toBeNull();
    expect(nextScheduledRun('hourly', now)).toBeNull();
  });
});

describe('lead conversion report', () => {
  it('stamps and clears wonAt as the status changes', () => {
    const lead: any = { status: 'won' };
    stampWonAt(lead, 'proposal', now);
    expect(lead.wonAt).toBe(now);
    stampWonAt(lead, 'won', daysAgo(-1));
    expect(lead.wonAt).toBe(now);
    lead.status = 'negotiation';
    stampWonAt(lead, 'won');
    expect(lead.wonAt).toBeNull();
  });

  it('compares the period with the one before', () => {
    const leads = [
      { status: 'won', leadSource: 'Web', createdAt: daysAgo(20), wonAt: daysAgo(10) },
      { status: 'new', leadSource: 'Web', createdAt: daysAgo(5) },
      { status: 'lost', leadSource: 'Referral', createdAt: daysAgo(3) },
      { status: 'qualified', leadSource: 'Referral', createdAt: daysAgo(1) },
      { status: 'won', leadSource: 'Web', createdAt: daysAgo(40), wonAt: daysAgo(36) },
      { status: 'new', leadSource: 'Web', createdAt: daysAgo(45) },
    ];
    const r = conversionReport(leads, 30, now);
    expect(r.totalLeads).toBe(4);
    expect(r.conversionRate).toBe(25);
    expect(r.winRate).toBe(50);
    expect(r.avgDaysToWon).toBe(10);
    expect(r.previous.conversionRate).toBe(50);
    expect(r.change).toEqual({ conversionRate: -25, totalLeads: 2, avgDaysToWon: 6 });
    expect(r.byStatus.map((s) => s.status)).toEqual(['new', 'qualified', 'won', 'lost']);
    expect(r.bySource[0]).toMatchObject({ source: 'Web', totalLeads: 2, wonLeads: 1 });
    expect(r.weekly).toHaveLength(8);
    expect(r.weekly[0].totalLeads).toBe(3);
  });
});
