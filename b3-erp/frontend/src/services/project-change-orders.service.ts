/**
 * Project change orders (GAP-23): draft -> submitted -> approved / rejected ->
 * in progress -> completed. Approval moves the project budget and end date.
 */
import apiClient from '@/lib/api-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
export const CHANGE_ORDER_ATTACHMENT_TYPE = 'pm-change-order';

export type ChangeOrderStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'In Progress' | 'Completed';

export interface ChangeOrderHistoryEntry {
  at: string;
  by: string;
  action: string;
  details?: string;
  status?: string;
}

export interface ChangeOrderRecord {
  id: string;
  changeOrderNumber: string;
  projectId: string;
  projectName: string;
  requestDate: string;
  requestedBy: string;
  requestedByRole: string;
  changeType: string;
  priority: string;
  title: string;
  description: string;
  reason: string;
  impactOnCost: number;
  impactOnSchedule: number;
  originalBudget: number;
  revisedBudget: number;
  originalEndDate: string;
  revisedEndDate: string;
  status: string;
  approvedBy: string;
  approvalDate: string;
  implementationDate: string;
  completionDate: string;
  attachments: number;
  remarks: string;
  createdBy?: string;
  submittedBy?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  implementationProgress?: number;
  implementationNotes?: string;
  appliedToProject?: boolean;
  history?: ChangeOrderHistoryEntry[];
}

export interface ChangeOrderInput {
  projectId?: string;
  title?: string;
  description?: string;
  reason?: string;
  changeType?: string;
  priority?: string;
  impactOnCost?: number;
  impactOnSchedule?: number;
  requestedBy?: string;
  requestedByRole?: string;
  remarks?: string;
  submit?: boolean;
}

export interface ChangeOrderAttachment {
  id: string;
  fileName: string;
  mimeType?: string;
  size?: number;
  uploadedBy?: string;
  createdAt?: string;
}

export interface ProjectOption {
  id: string;
  name: string;
  projectCode?: string;
  budgetAllocated?: number;
  endDate?: string;
}

/** Runs a request and turns the backend's error message into an Error. */
async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (e: any) {
    const msg = e?.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || fallback);
  }
}

const normalise = (r: any): ChangeOrderRecord => ({
  ...r,
  impactOnCost: Number(r.impactOnCost ?? 0),
  impactOnSchedule: Number(r.impactOnSchedule ?? 0),
  originalBudget: Number(r.originalBudget ?? 0),
  revisedBudget: Number(r.revisedBudget ?? 0),
  attachments: Number(r.attachments ?? 0),
  implementationProgress: Number(r.implementationProgress ?? 0),
  // Rows from before the workflow: waiting for a decision means Submitted.
  status: r.status === 'Pending' || r.status === 'Under Review' ? 'Submitted' : r.status,
});

const base = '/project-management/change-orders';

export const changeOrdersService = {
  async list(filter: { status?: string; projectId?: string } = {}) {
    const rows = await call<any[]>(() => apiClient.get(base, { params: filter }), 'Failed to load change orders');
    return (Array.isArray(rows) ? rows : []).map(normalise);
  },
  async get(id: string) {
    return normalise(await call<any>(() => apiClient.get(`${base}/${id}`), 'Failed to load the change order'));
  },
  async create(input: ChangeOrderInput) {
    return normalise(await call<any>(() => apiClient.post(base, input), 'Failed to create the change order'));
  },
  async update(id: string, input: ChangeOrderInput) {
    return normalise(await call<any>(() => apiClient.put(`${base}/${id}`, input), 'Failed to save the change order'));
  },
  async submit(id: string) {
    return normalise(await call<any>(() => apiClient.post(`${base}/${id}/submit`), 'Failed to submit the change order'));
  },
  async approve(id: string, remarks?: string) {
    return normalise(await call<any>(() => apiClient.post(`${base}/${id}/approve`, { remarks }), 'Failed to approve'));
  },
  async reject(id: string, remarks: string) {
    return normalise(await call<any>(() => apiClient.post(`${base}/${id}/reject`, { remarks }), 'Failed to reject'));
  },
  async implementation(id: string, progress: number, notes?: string) {
    return normalise(
      await call<any>(() => apiClient.post(`${base}/${id}/implementation`, { progress, notes }), 'Failed to update implementation'),
    );
  },
  remove(id: string) {
    return call<void>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete the change order');
  },
  bulk(action: 'submit' | 'approve' | 'reject' | 'delete', ids: string[], remarks?: string) {
    return call<{ done: string[]; failed: Array<{ id: string; error: string }> }>(
      () => apiClient.post(`${base}/bulk`, { action, ids, remarks }),
      'Bulk action failed',
    );
  },
  notify(id: string, input: { recipients: string[]; subject: string; message?: string; includeDetails?: boolean }) {
    return call<{ sent: string[]; failed: string[] }>(
      () => apiClient.post(`${base}/${id}/notify`, input),
      'Failed to notify stakeholders',
    );
  },

  // --- attachments (shared attachments store) ---
  attachments(id: string) {
    return call<ChangeOrderAttachment[]>(
      () => apiClient.get('/attachments', { params: { entityType: CHANGE_ORDER_ATTACHMENT_TYPE, entityId: id } }),
      'Failed to load attachments',
    );
  },
  async upload(id: string, files: File[]) {
    for (const file of files) {
      const form = new FormData();
      form.append('file', file);
      form.append('entityType', CHANGE_ORDER_ATTACHMENT_TYPE);
      form.append('entityId', id);
      await call(() => apiClient.post('/attachments', form, { headers: { 'Content-Type': 'multipart/form-data' } }), `Failed to upload ${file.name}`);
    }
  },
  removeAttachment(attachmentId: string) {
    return call(() => apiClient.delete(`/attachments/${attachmentId}`), 'Failed to delete the attachment');
  },
  fileUrl(attachmentId: string) {
    return `${API_URL}/attachments/${attachmentId}/download`;
  },

  async projects(): Promise<ProjectOption[]> {
    const rows = await call<any[]>(() => apiClient.get('/projects'), 'Failed to load projects');
    return (Array.isArray(rows) ? rows : []).map((p) => ({
      id: p.id,
      name: p.name,
      projectCode: p.projectCode,
      budgetAllocated: Number(p.budgetAllocated ?? 0),
      endDate: p.endDate,
    }));
  },
};
