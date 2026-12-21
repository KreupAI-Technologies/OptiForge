/**
 * Support analytics computed by the backend from ticket data, and the CSV
 * export of the tickets behind them.
 */
import { apiClient, call } from './crm-api';

export interface AnalyticsFilters {
  from: string;
  to: string;
  groupBy?: 'day' | 'week' | 'month';
  priority?: string;
  channel?: string;
  categoryId?: string;
  agentId?: string;
}

export interface AnalyticsMetrics {
  total: number;
  open: number;
  resolved: number;
  closed: number;
  resolutionRate: number | null;
  avgFirstResponseMinutes: number | null;
  medianFirstResponseMinutes: number | null;
  firstResponseSla: number | null;
  avgResolutionMinutes: number | null;
  medianResolutionMinutes: number | null;
  resolutionSla: number | null;
  csatAverage: number | null;
  csatResponses: number;
  csatSatisfied: number | null;
  reopened: number;
}

export interface Breakdown extends AnalyticsMetrics {
  key: string;
  label: string;
  share: number;
}

export interface Band {
  label: string;
  count: number;
  percentage: number;
}

export interface SupportAnalytics {
  range: { from: string; to: string; groupBy: 'day' | 'week' | 'month' };
  summary: AnalyticsMetrics;
  trend: Array<AnalyticsMetrics & { period: string }>;
  byCategory: Breakdown[];
  byPriority: Breakdown[];
  byChannel: Breakdown[];
  byAgent: Breakdown[];
  firstResponseBands: Band[];
  resolutionBands: Band[];
  csatDistribution: Array<{ score: number; count: number; percentage: number }>;
  recentFeedback: Array<{
    ticketId: string;
    ticketNumber: string;
    customerName: string;
    score: number;
    feedback: string;
    agent: string | null;
    submittedAt: string | null;
  }>;
}

export interface ReportTemplateRecord {
  id: string;
  name: string;
  category: string;
  description: string | null;
  frequency: string;
  format: string[] | null;
  recipients: number;
  scheduled: boolean;
  popularity: number;
  lastGenerated: string | null;
  meta: { dataset?: string } | null;
}

export interface ReportTable {
  title: string;
  dataset: string;
  from: string;
  to: string;
  columns: Array<{ key: string; header: string }>;
  rows: Array<Record<string, string | number | null>>;
}

export const REPORT_DATASETS: Array<[string, string]> = [
  ['summary', 'Summary metrics'],
  ['trend', 'Trend over time'],
  ['by_category', 'By category'],
  ['by_priority', 'By priority (SLA)'],
  ['by_channel', 'By channel'],
  ['by_agent', 'By agent'],
  ['csat_feedback', 'CSAT feedback'],
];

const download = (blob: unknown, name: string) => {
  const href = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([String(blob)], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
};

const clean = (f: AnalyticsFilters) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== '')) as Record<string, string>;

export const supportAnalytics = {
  get: (f: AnalyticsFilters) =>
    call<SupportAnalytics>(() => apiClient.get('/support/analytics', { params: clean(f) }), 'Could not load analytics'),
  /** Downloads the tickets in the filter as CSV. */
  exportCsv: async (f: AnalyticsFilters, name = 'support-tickets') => {
    const res = await call<Blob>(
      () => apiClient.get('/support/analytics/export', { params: clean(f), responseType: 'blob' }),
      'Could not export the data',
    );
    download(res, `${name}-${f.from}-to-${f.to}.csv`);
  },
  templates: {
    list: () => call<ReportTemplateRecord[]>(() => apiClient.get('/support/report-templates'), 'Could not load report templates'),
    create: (body: Partial<ReportTemplateRecord>) =>
      call<ReportTemplateRecord>(() => apiClient.post('/support/report-templates', body), 'Could not save the template'),
    update: (id: string, body: Partial<ReportTemplateRecord>) =>
      call<ReportTemplateRecord>(() => apiClient.put(`/support/report-templates/${id}`, body), 'Could not save the template'),
    preview: (id: string, f: AnalyticsFilters) =>
      call<ReportTable>(() => apiClient.get(`/support/analytics/reports/${id}`, { params: clean(f) }), 'Could not build the report'),
    generate: async (t: ReportTemplateRecord, f: AnalyticsFilters) => {
      const res = await call<Blob>(
        () => apiClient.post(`/support/analytics/reports/${t.id}/generate`, {}, { params: clean(f), responseType: 'blob' }),
        'Could not generate the report',
      );
      download(res, `${t.name.replace(/[^\w-]+/g, '-').toLowerCase()}-${f.from}-to-${f.to}.csv`);
    },
  },
};

export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const daysAgo = (n: number) => isoDay(new Date(Date.now() - n * 86_400_000));

/** 95 → "1.6 h", 30 → "30 min", 3000 → "2.1 d". */
export const fmtMins = (m: number | null | undefined) => {
  if (m == null) return '—';
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 1440) return `${(m / 60).toFixed(1)} h`;
  return `${(m / 1440).toFixed(1)} d`;
};

export const fmtPct = (p: number | null | undefined) => (p == null ? '—' : `${p}%`);
