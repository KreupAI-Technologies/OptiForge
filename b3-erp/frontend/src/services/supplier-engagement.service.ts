// Supplier relationship engagements (QBRs, meetings, reviews, audits, events ...).
// Endpoint source of truth: procurement/controllers/supplier-engagement.controller.ts
//   @Controller('procurement/supplier-engagements')
import apiClient from '@/lib/api-client';

export type EngagementType = 'qbr' | 'meeting' | 'review' | 'audit' | 'training' | 'development' | 'survey' | 'event';

export const ENGAGEMENT_TYPE_LABEL: Record<EngagementType, string> = {
  qbr: 'Quarterly business review',
  meeting: 'Meeting',
  review: 'Performance review',
  audit: 'Audit',
  training: 'Training',
  development: 'Development plan',
  survey: 'Satisfaction survey',
  event: 'Supplier event',
};

/** Completing these needs a 0-100 score. */
export const SCORED_ENGAGEMENTS: EngagementType[] = ['review', 'survey'];

export interface EngagementActionItem {
  id: string;
  text: string;
  owner?: string | null;
  dueDate?: string | null;
  done: boolean;
  doneAt?: string | null;
}

export interface SupplierEngagement {
  id: string;
  type: EngagementType;
  supplierId?: string | null;
  supplierName?: string | null;
  subject: string;
  scheduledDate: string;
  status: 'scheduled' | 'completed' | 'cancelled';
  attendees: string[];
  agenda?: string | null;
  outcome?: string | null;
  score?: number | null;
  actionItems: EngagementActionItem[];
  cancelReason?: string | null;
  createdBy?: string | null;
  completedAt?: string | null;
  completedBy?: string | null;
  createdAt: string;
}

export function engagementError(err: unknown, fallback: string): string {
  const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  if (Array.isArray(m)) return m.join('; ');
  if (typeof m === 'string' && m) return m;
  return err instanceof Error && err.message ? err.message : fallback;
}

const BASE = '/procurement/supplier-engagements';

export const supplierEngagementService = {
  async list(filters?: { type?: string; status?: string; supplierId?: string }): Promise<SupplierEngagement[]> {
    const { data } = await apiClient.get<SupplierEngagement[]>(BASE, { params: filters });
    return Array.isArray(data) ? data : [];
  },
  async create(payload: {
    type: EngagementType;
    subject: string;
    scheduledDate: string;
    supplierId?: string;
    supplierName?: string;
    attendees?: string[];
    agenda?: string;
  }): Promise<SupplierEngagement> {
    return (await apiClient.post<SupplierEngagement>(BASE, payload)).data;
  },
  async complete(id: string, payload: { outcome: string; score?: number }): Promise<SupplierEngagement> {
    return (await apiClient.post<SupplierEngagement>(`${BASE}/${id}/complete`, payload)).data;
  },
  async cancel(id: string, reason: string): Promise<SupplierEngagement> {
    return (await apiClient.post<SupplierEngagement>(`${BASE}/${id}/cancel`, { reason })).data;
  },
  async addActionItem(id: string, payload: { text: string; owner?: string; dueDate?: string }): Promise<SupplierEngagement> {
    return (await apiClient.post<SupplierEngagement>(`${BASE}/${id}/action-items`, payload)).data;
  },
  async setActionItem(id: string, itemId: string, done: boolean): Promise<SupplierEngagement> {
    return (await apiClient.patch<SupplierEngagement>(`${BASE}/${id}/action-items/${itemId}`, { done })).data;
  },
};
