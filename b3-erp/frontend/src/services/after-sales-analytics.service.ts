/**
 * After-sales analytics dashboard and reports centre: the dashboard computed
 * from live service requests / field jobs / contracts / feedback, report
 * templates rendered by the backend as PDF / Excel / CSV, and saved reports
 * that run on a schedule and email their recipients.
 */
import apiClient from '@/lib/api-client';

const BASE = '/after-sales/analytics';

export interface SlaMonth {
  month: string;
  requests: number;
  responseTimeSLA: number | null;
  resolutionTimeSLA: number | null;
  avgResponseTime: number | null;
  avgResolutionTime: number | null;
}

export interface SatisfactionMonth {
  month: string;
  npsResponses: number;
  npsScore: number | null;
  csatResponses: number;
  csatScore: number | null;
  responseRate: number | null;
}

export interface AnalyticsDashboard {
  months: number;
  from: string;
  to: string;
  slaPerformance: SlaMonth[];
  contractRenewals: Array<{ status: string; count: number; value: number }>;
  serviceTypes: Array<{ type: string; count: number; percentage: number; revenue: number }>;
  satisfaction: SatisfactionMonth[];
  engineers: Array<{
    engineerId: string;
    engineerName: string;
    completedJobs: number;
    avgResolutionTime: number;
    customerRating: number;
    slaCompliance: number | null;
  }>;
}

export type ReportTemplateKey =
  | 'sla'
  | 'revenue'
  | 'engineers'
  | 'contracts'
  | 'satisfaction'
  | 'trends'
  | 'billing'
  | 'warranty'
  | 'installations';

export interface ReportTemplate {
  key: ReportTemplateKey;
  name: string;
  description: string;
  category: string;
  dataPoints: string[];
}

export type ReportFrequency = 'on_demand' | 'daily' | 'weekly' | 'monthly' | 'quarterly';
export type ReportFileFormat = 'pdf' | 'excel' | 'csv';

export interface SavedReport {
  id: string;
  name: string;
  template: ReportTemplateKey;
  description: string | null;
  frequency: ReportFrequency;
  format: ReportFileFormat;
  periodDays: number;
  recipients: string[];
  isActive: boolean;
  lastGeneratedAt: string | null;
  lastRowCount: number | null;
  lastError: string | null;
  nextRunAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface SavedReportInput {
  name: string;
  template: ReportTemplateKey;
  description?: string;
  frequency?: ReportFrequency;
  format?: ReportFileFormat;
  periodDays?: number;
  recipients?: string[];
  isActive?: boolean;
}

export interface ReportDataset {
  title: string;
  subtitle?: string;
  columns: Array<{ key: string; header: string; numeric?: boolean }>;
  rows: Array<Record<string, unknown>>;
  summary?: Record<string, unknown>;
}

const get = async <T>(url: string, params?: Record<string, unknown>) =>
  (await apiClient.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: unknown) => (await apiClient.post<T>(url, body ?? {})).data;
const put = async <T>(url: string, body: unknown) => (await apiClient.put<T>(url, body)).data;
const del = async <T>(url: string) => (await apiClient.delete<T>(url)).data;

/** Save a blob response under the filename the server sent. */
async function saveFile(url: string, params: Record<string, unknown> | undefined, fallback: string) {
  const res = await apiClient.get<Blob>(url, { params, responseType: 'blob' });
  const disposition = String(res.headers?.['content-disposition'] ?? '');
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? fallback;
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}

export const AfterSalesAnalyticsService = {
  dashboard: (months: number) => get<AnalyticsDashboard>(`${BASE}/dashboard`, { months }),

  templates: () => get<ReportTemplate[]>(`${BASE}/report-templates`),
  preview: (template: ReportTemplateKey, from: string, to: string) =>
    get<ReportDataset>(`${BASE}/reports/data`, { template, from, to }),
  downloadTemplate: (template: ReportTemplateKey, from: string, to: string, format: ReportFileFormat) =>
    saveFile(`${BASE}/reports/download`, { template, from, to, format }, `${template}-report`),

  listReports: () => get<SavedReport[]>(`${BASE}/reports`),
  createReport: (body: SavedReportInput) => post<SavedReport>(`${BASE}/reports`, body),
  updateReport: (id: string, body: Partial<SavedReportInput>) => put<SavedReport>(`${BASE}/reports/${id}`, body),
  deleteReport: (id: string) => del<{ id: string }>(`${BASE}/reports/${id}`),
  duplicateReport: (id: string) => post<SavedReport>(`${BASE}/reports/${id}/duplicate`),
  runReport: (id: string) => post<SavedReport & { emailed: number }>(`${BASE}/reports/${id}/run`),
  downloadReport: (id: string, name: string) => saveFile(`${BASE}/reports/${id}/download`, undefined, name),
};
