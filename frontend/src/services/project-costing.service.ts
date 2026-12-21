/**
 * Project cost sheets: cost entries, the approval request and decision, and the
 * over-budget alert threshold (GAP-23).
 */
import apiClient from '@/lib/api-client';
import { projectAnalyticsService } from '@/services/project-analytics.service';

const base = '/project-management/project-costing';

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (e: any) {
    const msg = e?.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || fallback);
  }
}

export interface CostEntryInput {
  category: string;
  description?: string;
  amount: number | string;
  date?: string;
  vendor?: string;
  invoiceNumber?: string;
  notes?: string;
}

const str = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : String(v));

export const projectCostingService = {
  addEntry(id: string, entry: CostEntryInput) {
    const body = {
      category: String(entry.category || 'Other'),
      description: str(entry.description),
      amount: Number(entry.amount) || 0,
      date: str(entry.date),
      vendor: str(entry.vendor),
      invoiceNumber: str(entry.invoiceNumber),
      notes: str(entry.notes),
    };
    return call(() => apiClient.post(`${base}/${id}/entries`, body), 'Failed to post the cost entry');
  },
  requestApproval(id: string, approver: string, comments?: string) {
    return call(() => apiClient.post(`${base}/${id}/approval`, { approver: String(approver || ''), comments: str(comments) }), 'Failed to request approval');
  },
  decide(id: string, decision: 'approved' | 'rejected', comments?: string) {
    return call(() => apiClient.post(`${base}/${id}/approval/decision`, { decision, comments: str(comments) }), 'Failed to record the decision');
  },
  async alertThreshold(): Promise<number | null> {
    const cfg = (await projectAnalyticsService.list('cost-alerts'))[0];
    const t = Number((cfg?.config as { threshold?: unknown } | null | undefined)?.threshold);
    return Number.isFinite(t) ? t : null;
  },
  async saveAlertThreshold(threshold: number) {
    const existing = (await projectAnalyticsService.list('cost-alerts'))[0];
    return projectAnalyticsService.save({ kind: 'cost-alerts', name: 'Cost overrun alert', config: { threshold } }, existing?.id);
  },
};
