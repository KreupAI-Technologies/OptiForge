/**
 * Project issues and risks (GAP-23): log, assign, comment, link, escalate,
 * root cause, resolve and close, each recorded in the issue's activity.
 */
import apiClient from '@/lib/api-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
export const ISSUE_ATTACHMENT_TYPE = 'pm-project-issue';

export interface IssueActivity {
  at: string;
  by: string;
  kind: 'comment' | 'change';
  text: string;
  isPrivate?: boolean;
}

export interface IssueLink {
  itemType: string;
  itemId: string;
  relationshipType: string;
  at: string;
  by: string;
}

export interface IssueAttachment {
  id: string;
  fileName: string;
  size?: number;
  uploadedBy?: string;
  createdAt?: string;
}

export interface IssueRecord {
  id: string;
  number: string;
  title: string;
  type: string;
  category: string;
  projectNumber: string;
  projectName: string;
  description: string;
  impact: string;
  probability: string;
  status: string;
  priority: string;
  raisedBy: string;
  assignedTo: string;
  raisedDate: string;
  targetDate: string;
  resolvedDate?: string;
  mitigationPlan: string;
  costImpact: number;
  scheduleImpact: number;
  rootCause?: string;
  preventiveMeasures?: string;
  resolution?: string;
  escalatedTo?: string;
  escalationLevel?: number;
  links?: IssueLink[];
  activity?: IssueActivity[];
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (e: any) {
    const msg = e?.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || fallback);
  }
}

const normalise = (r: any): IssueRecord => ({
  ...r,
  number: r.number ?? '',
  title: r.title ?? '',
  projectNumber: r.projectNumber ?? '',
  projectName: r.projectName ?? '',
  description: r.description ?? '',
  raisedBy: r.raisedBy ?? '',
  assignedTo: r.assignedTo ?? '',
  raisedDate: r.raisedDate ?? '',
  targetDate: r.targetDate ?? '',
  mitigationPlan: r.mitigationPlan ?? '',
  costImpact: Number(r.costImpact ?? 0),
  scheduleImpact: Number(r.scheduleImpact ?? 0),
});

const base = '/project-management/issues';
const one = async (p: Promise<any>) => normalise(await p);

/** Only the editable fields of an issue, as the backend accepts them. */
const fields = (d: Partial<IssueRecord>) => {
  const keys = ['title', 'type', 'category', 'projectNumber', 'projectName', 'description', 'impact', 'probability',
    'priority', 'assignedTo', 'targetDate', 'mitigationPlan', 'costImpact', 'scheduleImpact'] as const;
  const out: Record<string, unknown> = {};
  for (const k of keys) {
    const v = d[k];
    if (v !== undefined && v !== '') out[k] = k === 'costImpact' || k === 'scheduleImpact' ? Number(v) || 0 : v;
  }
  return out;
};

export const projectIssuesService = {
  async list() {
    const rows = await call<any[]>(() => apiClient.get(base), 'Failed to load issues');
    return (Array.isArray(rows) ? rows : []).map(normalise);
  },
  create: (d: Partial<IssueRecord>) => one(call(() => apiClient.post(base, fields(d)), 'Failed to log the issue')),
  update: (id: string, d: Partial<IssueRecord>) => one(call(() => apiClient.put(`${base}/${id}`, fields(d)), 'Failed to save the issue')),
  comment: (id: string, comment: string, isPrivate?: boolean) =>
    one(call(() => apiClient.post(`${base}/${id}/comments`, { comment, isPrivate }), 'Failed to add the comment')),
  assign: (id: string, assignedTo: string, comment?: string) =>
    one(call(() => apiClient.post(`${base}/${id}/assign`, { assignedTo, comment: comment || undefined }), 'Failed to assign')),
  setStatus: (id: string, status: string, comment?: string) =>
    one(call(() => apiClient.post(`${base}/${id}/status`, { status, comment: comment || undefined }), 'Failed to change the status')),
  link: (id: string, d: { itemType: string; itemId: string; relationshipType: string }) =>
    one(call(() => apiClient.post(`${base}/${id}/links`, d), 'Failed to link the item')),
  unlink: (id: string, itemType: string, itemId: string) =>
    one(call(() => apiClient.delete(`${base}/${id}/links`, { params: { itemType, itemId } }), 'Failed to remove the link')),
  escalate: (id: string, d: { escalateTo: string; reason: string; urgency: string }) =>
    one(call(() => apiClient.post(`${base}/${id}/escalate`, d), 'Failed to escalate')),
  rootCause: (id: string, d: { rootCause: string; analysis?: string; preventiveMeasures?: string }) =>
    one(call(() => apiClient.post(`${base}/${id}/root-cause`, d), 'Failed to save the root cause')),
  resolve: (id: string, d: { resolution: string; actualCost?: number; actualDays?: number; lessonsLearned?: string }) =>
    one(call(() => apiClient.post(`${base}/${id}/resolve`, d), 'Failed to resolve')),
  close: (id: string, d: { closureNotes?: string; verified: boolean }) =>
    one(call(() => apiClient.post(`${base}/${id}/close`, d), 'Failed to close')),
  bulk: (ids: string[], action: 'status' | 'priority' | 'assign', value: string) =>
    call<{ done: string[]; failed: Array<{ id: string; error: string }> }>(
      () => apiClient.post(`${base}/bulk`, { ids, action, value }),
      'Bulk update failed',
    ),
  remove: (id: string) => call<void>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete the issue'),

  attachments: (id: string) =>
    call<IssueAttachment[]>(
      () => apiClient.get('/attachments', { params: { entityType: ISSUE_ATTACHMENT_TYPE, entityId: id } }),
      'Failed to load attachments',
    ),
  async upload(id: string, files: File[]) {
    for (const file of files) {
      const form = new FormData();
      form.append('file', file);
      form.append('entityType', ISSUE_ATTACHMENT_TYPE);
      form.append('entityId', id);
      await call(() => apiClient.post('/attachments', form, { headers: { 'Content-Type': 'multipart/form-data' } }), `Failed to upload ${file.name}`);
    }
  },
  fileUrl: (attachmentId: string) => `${API_URL}/attachments/${attachmentId}/download`,
};
