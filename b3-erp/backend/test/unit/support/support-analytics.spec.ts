import {
  bucketOf,
  bucketsBetween,
  computeAnalytics,
  isOpenTicketStatus,
  normalizeTicketStatus,
  reportTable,
  TicketFacts,
} from '../../../src/modules/support/services/support-analytics.service';

const t = (over: Partial<TicketFacts>): TicketFacts => ({
  id: Math.random().toString(36).slice(2),
  ticketNumber: 'T',
  subject: 's',
  status: 'new',
  priority: 'high',
  channel: 'email',
  categoryId: null,
  assignedAgentId: null,
  createdAt: new Date('2026-03-02T08:00:00Z'),
  firstResponseAt: null,
  firstResponseBreached: false,
  resolvedAt: null,
  resolutionBreached: false,
  closedAt: null,
  csatScore: null,
  csatFeedback: null,
  csatSubmittedAt: null,
  customerName: 'C',
  reopenCount: 0,
  ...over,
});

describe('support analytics', () => {
  it('normalises ticket statuses and treats open/new/in-progress variants as open', () => {
    expect(normalizeTicketStatus(' In Progress ')).toBe('in_progress');
    expect(normalizeTicketStatus('in-progress')).toBe('in_progress');
    expect(normalizeTicketStatus('ON_HOLD')).toBe('on_hold');
    for (const s of [
      'open',
      'Open',
      'new',
      'NEW',
      'assigned',
      'in_progress',
      'In Progress',
      'pending',
      'on_hold',
      'reopened',
    ]) {
      expect(isOpenTicketStatus(s)).toBe(true);
    }
    for (const s of ['resolved', 'Closed', 'cancelled', '', null, undefined]) {
      expect(isOpenTicketStatus(s)).toBe(false);
    }
  });

  it('counts `open` (the column default) and mixed-case statuses in the Open column', () => {
    const tickets = [
      t({ status: 'open' }),
      t({ status: 'Open' }),
      t({ status: 'In Progress' }),
      t({ status: 'new' }),
      t({ status: 'Closed', resolvedAt: new Date('2026-03-02T10:00:00Z') }),
      t({ status: 'resolved', resolvedAt: new Date('2026-03-02T10:00:00Z') }),
    ];
    const a = computeAnalytics(
      tickets,
      {
        from: new Date('2026-03-01T00:00:00Z'),
        to: new Date('2026-03-03T23:59:59Z'),
        groupBy: 'day',
      },
      { categories: new Map(), agents: new Map() },
    );
    expect(a.summary.open).toBe(4);
    expect(a.summary.closed).toBe(1);
    expect(a.byPriority[0].open).toBe(4);
    // The scheduled / template report reads the same numbers.
    const trend = reportTable(a, 'trend', 'Trend');
    expect(trend.rows.reduce((s, r) => s + Number(r.open ?? 0), 0)).toBe(4);
    const byPriority = reportTable(a, 'by_priority', 'By priority');
    expect(byPriority.rows[0].open).toBe(4);
  });

  it('buckets by week starting Monday and by month', () => {
    expect(bucketOf(new Date('2026-03-04T10:00:00Z'), 'week')).toBe('2026-03-02');
    expect(bucketOf(new Date('2026-03-04T10:00:00Z'), 'month')).toBe('2026-03');
    expect(
      bucketsBetween(new Date('2026-03-01T00:00:00Z'), new Date('2026-03-03T00:00:00Z'), 'day'),
    ).toEqual(['2026-03-01', '2026-03-02', '2026-03-03']);
  });

  it('computes response, resolution, SLA and CSAT from tickets', () => {
    const tickets = [
      t({
        status: 'resolved',
        firstResponseAt: new Date('2026-03-02T08:10:00Z'),
        resolvedAt: new Date('2026-03-02T10:00:00Z'),
        csatScore: 5,
        csatFeedback: 'great',
        csatSubmittedAt: new Date('2026-03-03T00:00:00Z'),
        assignedAgentId: 'a1',
      }),
      t({
        status: 'closed',
        firstResponseAt: new Date('2026-03-02T09:00:00Z'),
        firstResponseBreached: true,
        resolvedAt: new Date('2026-03-03T08:00:00Z'),
        resolutionBreached: true,
        csatScore: 2,
        assignedAgentId: 'a1',
      }),
      t({ status: 'new', priority: 'low', channel: 'chat' }),
    ];
    const r = computeAnalytics(
      tickets,
      {
        from: new Date('2026-03-01T00:00:00Z'),
        to: new Date('2026-03-03T23:59:59Z'),
        groupBy: 'day',
      },
      { categories: new Map(), agents: new Map([['a1', 'Asha']]) },
    );
    expect(r.summary.total).toBe(3);
    expect(r.summary.open).toBe(1);
    expect(r.summary.resolved).toBe(2);
    expect(r.summary.avgFirstResponseMinutes).toBe(35);
    expect(r.summary.firstResponseSla).toBe(50);
    expect(r.summary.avgResolutionMinutes).toBe(780);
    expect(r.summary.csatAverage).toBe(3.5);
    expect(r.summary.csatSatisfied).toBe(50);
    expect(r.trend.map((p) => p.total)).toEqual([0, 3, 0]);
    expect(r.byAgent.find((a) => a.key === 'a1')?.label).toBe('Asha');
    expect(r.byChannel[0]).toMatchObject({ key: 'email', total: 2 });
    expect(r.firstResponseBands.find((b) => b.label === '< 15 min')?.count).toBe(1);
    expect(r.recentFeedback).toHaveLength(1);
  });
});

describe('support report templates', () => {
  const { datasetFor, reportTable } = jest.requireActual(
    '../../../src/modules/support/services/support-analytics.service',
  );
  it('picks the dataset from meta, else the category', () => {
    expect(datasetFor({ category: 'Performance' })).toBe('by_agent');
    expect(datasetFor({ category: 'Customer', meta: { dataset: 'trend' } })).toBe('trend');
    expect(datasetFor({ category: 'Operations', meta: { dataset: 'nope' } })).toBe('by_category');
  });

  it('builds rows from the analytics', () => {
    const a = computeAnalytics(
      [t({ priority: 'high' }), t({ priority: 'low' })],
      {
        from: new Date('2026-03-01T00:00:00Z'),
        to: new Date('2026-03-03T00:00:00Z'),
        groupBy: 'day',
      },
      { categories: new Map(), agents: new Map() },
    );
    const table = reportTable(a, 'by_priority', 'SLA');
    expect(table.columns[0].header).toBe('Priority');
    expect(table.rows.map((r: any) => r.label).sort()).toEqual(['high', 'low']);
  });
});
