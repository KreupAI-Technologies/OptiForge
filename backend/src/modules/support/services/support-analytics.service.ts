import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { SupportAgent } from '../entities/support-agent.entity';
import { SupportTicketCategory } from '../entities/support-ticket-category.entity';
import { SupportReportTemplate } from '../entities/support-report-template.entity';

export type GroupBy = 'day' | 'week' | 'month';

export interface AnalyticsQuery {
  from?: string;
  to?: string;
  groupBy?: GroupBy;
  priority?: string;
  channel?: string;
  categoryId?: string;
  agentId?: string;
}

/** The ticket fields the analytics read. */
export interface TicketFacts {
  id: string;
  ticketNumber: string;
  subject: string;
  status: string;
  priority: string;
  channel: string;
  categoryId: string | null;
  assignedAgentId: string | null;
  createdAt: Date;
  firstResponseAt: Date | null;
  firstResponseBreached: boolean;
  resolvedAt: Date | null;
  resolutionBreached: boolean;
  closedAt: Date | null;
  csatScore: number | null;
  csatFeedback: string | null;
  csatSubmittedAt: Date | null;
  customerName: string;
  reopenCount: number;
}

export { normalizeTicketStatus, isOpenTicketStatus } from './ticket-status';
import { normalizeTicketStatus, isOpenTicketStatus } from './ticket-status';
const mins = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 60_000;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const round = (x: number | null, d = 1) => (x == null ? null : Math.round(x * 10 ** d) / 10 ** d);
const pct = (n: number, d: number) => (d ? round((n / d) * 100) : null);
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Start of the bucket a date falls in (UTC). */
export function bucketOf(d: Date, groupBy: GroupBy): string {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  if (groupBy === 'month')
    return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
  if (groupBy === 'week') {
    const day = (x.getUTCDay() + 6) % 7; // Monday = 0
    x.setUTCDate(x.getUTCDate() - day);
  }
  return x.toISOString().slice(0, 10);
}

/** Every bucket between from and to, so empty periods show as zero. */
export function bucketsBetween(from: Date, to: Date, groupBy: GroupBy): string[] {
  const out: string[] = [];
  const cur = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  for (let guard = 0; guard < 1000 && cur <= to; guard++) {
    const b = bucketOf(cur, groupBy);
    if (out[out.length - 1] !== b) out.push(b);
    if (groupBy === 'month') cur.setUTCMonth(cur.getUTCMonth() + 1, 1);
    else cur.setUTCDate(cur.getUTCDate() + (groupBy === 'week' ? 7 : 1));
  }
  const last = bucketOf(to, groupBy);
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

const FRT_BANDS: Array<[string, number]> = [
  ['< 15 min', 15],
  ['15-60 min', 60],
  ['1-4 h', 240],
  ['4-24 h', 1440],
  ['> 24 h', Infinity],
];
const RES_BANDS: Array<[string, number]> = [
  ['< 1 h', 60],
  ['1-4 h', 240],
  ['4-24 h', 1440],
  ['1-3 days', 4320],
  ['> 3 days', Infinity],
];
const band = (bands: Array<[string, number]>, values: number[]) =>
  bands.map(([label, max], i) => {
    const min = i ? bands[i - 1][1] : -Infinity;
    const count = values.filter((v) => v >= min && v < max).length;
    return { label, count, percentage: pct(count, values.length) ?? 0 };
  });

/**
 * Support analytics computed from tickets created in [from, to]: volume,
 * first response, resolution, SLA and CSAT, overall and by period,
 * category, priority, channel and agent.
 */
export function computeAnalytics(
  tickets: TicketFacts[],
  range: { from: Date; to: Date; groupBy: GroupBy },
  names: { categories: Map<string, string>; agents: Map<string, string> },
) {
  const frt = (t: TicketFacts) => (t.firstResponseAt ? mins(t.createdAt, t.firstResponseAt) : null);
  const res = (t: TicketFacts) => (t.resolvedAt ? mins(t.createdAt, t.resolvedAt) : null);
  const nums = (xs: Array<number | null>) => xs.filter((x): x is number => x != null && x >= 0);

  const metrics = (ts: TicketFacts[]) => {
    const responded = ts.filter((t) => t.firstResponseAt);
    const resolved = ts.filter((t) => t.resolvedAt);
    const rated = ts.filter((t) => t.csatScore != null);
    const frts = nums(ts.map(frt));
    const ress = nums(ts.map(res));
    return {
      total: ts.length,
      open: ts.filter((t) => isOpenTicketStatus(t.status)).length,
      resolved: resolved.length,
      closed: ts.filter((t) => normalizeTicketStatus(t.status) === 'closed').length,
      resolutionRate: pct(resolved.length, ts.length),
      avgFirstResponseMinutes: round(avg(frts)),
      medianFirstResponseMinutes: round(median(frts)),
      firstResponseSla: pct(
        responded.filter((t) => !t.firstResponseBreached).length,
        responded.length,
      ),
      avgResolutionMinutes: round(avg(ress)),
      medianResolutionMinutes: round(median(ress)),
      resolutionSla: pct(resolved.filter((t) => !t.resolutionBreached).length, resolved.length),
      csatAverage: round(avg(rated.map((t) => t.csatScore!)), 2),
      csatResponses: rated.length,
      csatSatisfied: pct(rated.filter((t) => t.csatScore! >= 4).length, rated.length),
      reopened: ts.filter((t) => t.reopenCount > 0).length,
    };
  };

  const groupBy = <K extends string>(key: (t: TicketFacts) => K) => {
    const m = new Map<K, TicketFacts[]>();
    for (const t of tickets) {
      const k = key(t);
      m.set(k, [...(m.get(k) ?? []), t]);
    }
    return m;
  };
  const breakdown = (key: (t: TicketFacts) => string, label: (k: string) => string) =>
    Array.from(groupBy(key).entries())
      .map(([k, ts]) => ({
        key: k,
        label: label(k),
        share: pct(ts.length, tickets.length) ?? 0,
        ...metrics(ts),
      }))
      .sort((a, b) => b.total - a.total);

  const byPeriod = groupBy((t) => bucketOf(t.createdAt, range.groupBy));
  const trend = bucketsBetween(range.from, range.to, range.groupBy).map((period) => ({
    period,
    ...metrics(byPeriod.get(period) ?? []),
  }));

  const rated = tickets.filter((t) => t.csatScore != null);
  return {
    range: { from: range.from.toISOString(), to: range.to.toISOString(), groupBy: range.groupBy },
    summary: metrics(tickets),
    trend,
    byCategory: breakdown(
      (t) => t.categoryId ?? '',
      (k) => (k ? (names.categories.get(k) ?? 'Unknown category') : 'Uncategorised'),
    ),
    byPriority: breakdown(
      (t) => t.priority,
      (k) => k,
    ),
    byChannel: breakdown(
      (t) => t.channel || 'web',
      (k) => k,
    ),
    byAgent: breakdown(
      (t) => t.assignedAgentId ?? '',
      (k) => (k ? (names.agents.get(k) ?? 'Unknown agent') : 'Unassigned'),
    ),
    firstResponseBands: band(FRT_BANDS, nums(tickets.map(frt))),
    resolutionBands: band(RES_BANDS, nums(tickets.map(res))),
    csatDistribution: [5, 4, 3, 2, 1].map((score) => {
      const count = rated.filter((t) => t.csatScore === score).length;
      return { score, count, percentage: pct(count, rated.length) ?? 0 };
    }),
    recentFeedback: rated
      .filter((t) => t.csatFeedback)
      .sort((a, b) => (b.csatSubmittedAt?.getTime() ?? 0) - (a.csatSubmittedAt?.getTime() ?? 0))
      .slice(0, 20)
      .map((t) => ({
        ticketId: t.id,
        ticketNumber: t.ticketNumber,
        customerName: t.customerName,
        score: t.csatScore,
        feedback: t.csatFeedback,
        agent: t.assignedAgentId ? (names.agents.get(t.assignedAgentId) ?? null) : null,
        submittedAt: t.csatSubmittedAt?.toISOString() ?? null,
      })),
  };
}

export const REPORT_DATASETS = [
  'summary',
  'trend',
  'by_category',
  'by_priority',
  'by_channel',
  'by_agent',
  'csat_feedback',
] as const;
export type ReportDataset = (typeof REPORT_DATASETS)[number];

/** The dataset a template produces: meta.dataset, else one that fits its category. */
export function datasetFor(t: {
  category?: string | null;
  meta?: Record<string, unknown> | null;
}): ReportDataset {
  const chosen = t.meta?.dataset as ReportDataset | undefined;
  if (chosen && (REPORT_DATASETS as readonly string[]).includes(chosen)) return chosen;
  switch (t.category) {
    case 'Performance':
      return 'by_agent';
    case 'Compliance':
      return 'by_priority';
    case 'Customer':
      return 'csat_feedback';
    case 'Executive':
      return 'trend';
    default:
      return 'by_category';
  }
}

export interface ReportTable {
  title: string;
  dataset: ReportDataset;
  from: string;
  to: string;
  columns: Array<{ key: string; header: string }>;
  rows: Array<Record<string, string | number | null>>;
}

/** Turns computed analytics into the rows of a report. */
export function reportTable(
  a: ReturnType<typeof computeAnalytics>,
  dataset: ReportDataset,
  title: string,
): ReportTable {
  const metricCols = [
    { key: 'total', header: 'Tickets' },
    { key: 'open', header: 'Open' },
    { key: 'resolved', header: 'Resolved' },
    { key: 'avgFirstResponseMinutes', header: 'Avg first response (min)' },
    { key: 'firstResponseSla', header: 'First response SLA %' },
    { key: 'avgResolutionMinutes', header: 'Avg resolution (min)' },
    { key: 'resolutionSla', header: 'Resolution SLA %' },
    { key: 'csatAverage', header: 'CSAT' },
  ];
  const pick = (r: Record<string, unknown>, cols: Array<{ key: string }>) =>
    Object.fromEntries(cols.map((c) => [c.key, (r[c.key] as string | number | null) ?? null]));
  const base = { title, dataset, from: a.range.from, to: a.range.to };
  if (dataset === 'summary') {
    return {
      ...base,
      columns: [
        { key: 'metric', header: 'Metric' },
        { key: 'value', header: 'Value' },
      ],
      rows: Object.entries(a.summary).map(([metric, value]) => ({
        metric,
        value: value as number | null,
      })),
    };
  }
  if (dataset === 'trend') {
    const cols = [{ key: 'period', header: 'Period' }, ...metricCols];
    return {
      ...base,
      columns: cols,
      rows: a.trend.map((p) => pick(p as unknown as Record<string, unknown>, cols)),
    };
  }
  if (dataset === 'csat_feedback') {
    const cols = [
      { key: 'ticketNumber', header: 'Ticket' },
      { key: 'customerName', header: 'Customer' },
      { key: 'score', header: 'Score' },
      { key: 'feedback', header: 'Feedback' },
      { key: 'agent', header: 'Agent' },
      { key: 'submittedAt', header: 'Submitted' },
    ];
    return {
      ...base,
      columns: cols,
      rows: a.recentFeedback.map((f) => pick(f as unknown as Record<string, unknown>, cols)),
    };
  }
  const source = {
    by_category: a.byCategory,
    by_priority: a.byPriority,
    by_channel: a.byChannel,
    by_agent: a.byAgent,
  }[dataset];
  const cols = [
    { key: 'label', header: dataset.replace('by_', '').replace(/^./, (c) => c.toUpperCase()) },
    { key: 'share', header: 'Share %' },
    ...metricCols,
  ];
  return {
    ...base,
    columns: cols,
    rows: source.map((r) => pick(r as unknown as Record<string, unknown>, cols)),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const csvCell = (v: unknown) => {
  const s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  // Neutralise spreadsheet formulas and quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

@Injectable()
export class SupportAnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectRepository(SupportTicketCategory)
    private readonly categories: Repository<SupportTicketCategory>,
    @InjectRepository(SupportAgent) private readonly agents: Repository<SupportAgent>,
    @InjectRepository(SupportReportTemplate)
    private readonly templates: Repository<SupportReportTemplate>,
  ) {}

  private async template(id: string) {
    const t = await this.templates.findOne({ where: { id } });
    if (!t) throw new NotFoundException('The report template was not found');
    return t;
  }

  /** A template's report for the range, without recording a run. */
  async previewReport(id: string, q: AnalyticsQuery): Promise<ReportTable> {
    const t = await this.template(id);
    return reportTable(await this.analytics(q), datasetFor(t), t.name);
  }

  /**
   * The report a schedule names for a period: reportType is a dataset key, or
   * the id of one of the company's report templates (its dataset and name).
   * Anything else (free text saved before reports were sent) is the summary.
   */
  async reportFor(reportType: string, title: string, from: Date, to: Date): Promise<ReportTable> {
    let dataset: ReportDataset = 'summary';
    let name = title;
    if ((REPORT_DATASETS as readonly string[]).includes(reportType)) {
      dataset = reportType as ReportDataset;
    } else if (UUID.test(reportType)) {
      const t = await this.templates.findOne({ where: { id: reportType } });
      if (!t) throw new NotFoundException('The report template of this schedule no longer exists');
      dataset = datasetFor(t);
      name = title || t.name;
    }
    return reportTable(
      await this.analytics({ from: from.toISOString(), to: to.toISOString() }),
      dataset,
      name,
    );
  }

  /** Runs a template: the report as CSV, and the template's last-generated date. */
  async generateReport(id: string, q: AnalyticsQuery): Promise<string> {
    const t = await this.template(id);
    const table = reportTable(await this.analytics(q), datasetFor(t), t.name);
    t.lastGenerated = new Date().toISOString().slice(0, 16).replace('T', ' ');
    await this.templates.save(t);
    return (
      [
        table.columns.map((c) => c.header),
        ...table.rows.map((r) => table.columns.map((c) => r[c.key])),
      ]
        .map((r) => r.map(csvCell).join(','))
        .join('\r\n') + '\r\n'
    );
  }

  private range(q: AnalyticsQuery) {
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(to.getTime() - 30 * 86_400_000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()))
      throw new BadRequestException('Invalid date range');
    if (from > to) throw new BadRequestException('The start of the range is after its end');
    if (q.to && /^\d{4}-\d{2}-\d{2}$/.test(q.to)) to.setUTCHours(23, 59, 59, 999);
    const groupBy: GroupBy =
      q.groupBy ??
      ((to.getTime() - from.getTime()) / 86_400_000 > 120
        ? 'month'
        : (to.getTime() - from.getTime()) / 86_400_000 > 31
          ? 'week'
          : 'day');
    return { from, to, groupBy };
  }

  private async tickets(q: AnalyticsQuery, range: { from: Date; to: Date }) {
    const where: any = { isActive: true, createdAt: { gte: range.from, lte: range.to } };
    if (q.priority) where.priority = { in: q.priority.split(',') };
    if (q.channel) where.channel = { in: q.channel.split(',') };
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.agentId) where.assignedAgentId = q.agentId;
    return (await this.prisma.supportTicket.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      take: 20_000,
    })) as unknown as TicketFacts[];
  }

  private async names() {
    const [cats, agents] = await Promise.all([this.categories.find(), this.agents.find()]);
    return {
      categories: new Map(cats.map((c) => [c.id, c.name])),
      agents: new Map(agents.map((a) => [a.id, a.name])),
    };
  }

  async analytics(q: AnalyticsQuery) {
    const range = this.range(q);
    const [tickets, names] = await Promise.all([this.tickets(q, range), this.names()]);
    return computeAnalytics(tickets, range, names);
  }

  /** The tickets behind the analytics as CSV, one row per ticket with its timings. */
  async exportCsv(q: AnalyticsQuery): Promise<string> {
    const range = this.range(q);
    const [tickets, names] = await Promise.all([this.tickets(q, range), this.names()]);
    const header = [
      'Ticket',
      'Subject',
      'Customer',
      'Status',
      'Priority',
      'Channel',
      'Category',
      'Agent',
      'Created',
      'First response',
      'First response (min)',
      'First response SLA met',
      'Resolved',
      'Resolution (min)',
      'Resolution SLA met',
      'Closed',
      'CSAT',
      'CSAT feedback',
      'Reopened',
    ];
    const rows = tickets.map((t) => [
      t.ticketNumber,
      t.subject,
      t.customerName,
      t.status,
      t.priority,
      t.channel,
      t.categoryId ? (names.categories.get(t.categoryId) ?? '') : '',
      t.assignedAgentId ? (names.agents.get(t.assignedAgentId) ?? '') : '',
      t.createdAt,
      t.firstResponseAt,
      t.firstResponseAt ? Math.round(mins(t.createdAt, t.firstResponseAt)) : '',
      t.firstResponseAt ? (t.firstResponseBreached ? 'no' : 'yes') : '',
      t.resolvedAt,
      t.resolvedAt ? Math.round(mins(t.createdAt, t.resolvedAt)) : '',
      t.resolvedAt ? (t.resolutionBreached ? 'no' : 'yes') : '',
      t.closedAt,
      t.csatScore ?? '',
      t.csatFeedback ?? '',
      t.reopenCount,
    ]);
    return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
}
