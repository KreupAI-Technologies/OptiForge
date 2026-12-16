/**
 * Saved project-analytics settings and the analytics email actions (GAP-23).
 */
import apiClient from '@/lib/api-client';

export interface AnalyticsConfig {
  id: string;
  kind: 'dashboard' | 'kpi' | 'alerts' | 'schedule';
  name: string;
  config?: Record<string, unknown> | null;
  recipients?: string[] | null;
  frequency?: string | null;
  nextRunAt?: string | null;
  lastRunAt?: string | null;
  isActive?: boolean;
  createdBy?: string;
  updatedAt?: string;
}

export interface AnalyticsPeriod {
  start?: string;
  end?: string;
  label: string;
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (e: any) {
    const msg = e?.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || fallback);
  }
}

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Turns the Time Period dialog's choice into a date range. */
export function periodRange(filter: { type: string; preset?: string; startDate?: string; endDate?: string }): AnalyticsPeriod {
  if (filter.type === 'custom') {
    return { start: filter.startDate || undefined, end: filter.endDate || undefined, label: `${filter.startDate || '…'} – ${filter.endDate || '…'}` };
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const q = Math.floor(m / 3) * 3;
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(y, m, now.getDate() - dow);
  const ranges: Record<string, [Date, Date, string]> = {
    today: [now, now, 'Today'],
    yesterday: [new Date(now.getTime() - 86400000), new Date(now.getTime() - 86400000), 'Yesterday'],
    thisWeek: [monday, new Date(monday.getTime() + 6 * 86400000), 'This week'],
    lastWeek: [new Date(monday.getTime() - 7 * 86400000), new Date(monday.getTime() - 86400000), 'Last week'],
    last6Months: [new Date(y, m - 6, now.getDate()), now, 'Last 6 months'],
    last12Months: [new Date(y - 1, m, now.getDate()), now, 'Last 12 months'],
    currentMonth: [new Date(y, m, 1), new Date(y, m + 1, 0), 'This month'],
    lastMonth: [new Date(y, m - 1, 1), new Date(y, m, 0), 'Last month'],
    currentQuarter: [new Date(y, q, 1), new Date(y, q + 3, 0), 'This quarter'],
    lastQuarter: [new Date(y, q - 3, 1), new Date(y, q, 0), 'Last quarter'],
    currentYear: [new Date(y, 0, 1), new Date(y, 11, 31), 'This year'],
    lastYear: [new Date(y - 1, 0, 1), new Date(y - 1, 11, 31), 'Last year'],
    last30Days: [new Date(now.getTime() - 30 * 86400000), now, 'Last 30 days'],
    last90Days: [new Date(now.getTime() - 90 * 86400000), now, 'Last 90 days'],
  };
  const r = ranges[filter.preset ?? 'currentMonth'] ?? ranges.currentMonth;
  return { start: iso(r[0]), end: iso(r[1]), label: r[2] };
}

const base = '/project-management/analytics';

export const projectAnalyticsService = {
  list(kind?: string) {
    return call<AnalyticsConfig[]>(() => apiClient.get(`${base}/configs`, { params: kind ? { kind } : {} }), 'Failed to load saved settings');
  },
  save(data: { kind: string; name: string; config?: Record<string, unknown>; recipients?: string[]; frequency?: string; isActive?: boolean }, id?: string) {
    return call<AnalyticsConfig>(
      () => (id ? apiClient.put(`${base}/configs/${id}`, data) : apiClient.post(`${base}/configs`, data)),
      'Failed to save',
    );
  },
  /** KPI targets and alert thresholds: one setting of each kind, updated in place. */
  async saveSingleton(kind: 'kpi' | 'alerts', name: string, config: Record<string, unknown>) {
    const existing = (await this.list(kind))[0];
    return this.save({ kind, name, config }, existing?.id);
  },
  remove(id: string) {
    return call<void>(() => apiClient.delete(`${base}/configs/${id}`), 'Failed to delete');
  },
  runNow(id: string) {
    return call<{ sent: string[]; failed: string[] }>(() => apiClient.post(`${base}/configs/${id}/run`), 'Failed to send the report');
  },
  share(recipients: string[], message?: string) {
    return call<{ sent: string[]; failed: string[] }>(() => apiClient.post(`${base}/share`, { recipients, message }), 'Failed to share');
  },
};
