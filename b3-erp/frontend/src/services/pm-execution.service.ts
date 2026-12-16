/**
 * Typed client for the per-project execution and document screens of
 * Project Management (documents + approvals, BOQ/BOM, surveys, procurement,
 * production, QC/packaging, closure). Calls the NestJS backend through the
 * shared axios instance (cookie auth). Errors carry the server's message.
 */
import apiClient from '@/lib/api-client';

/** Pull the backend's message out of an axios error. */
export function apiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  const e = err as { response?: { data?: { message?: unknown } }; message?: string };
  const m = e?.response?.data?.message;
  if (Array.isArray(m)) return m.join(', ');
  if (typeof m === 'string' && m) return m;
  return e?.message || fallback;
}

/** Some controllers wrap results in { success, data }. */
function unwrap<T>(data: unknown): T {
  if (data && typeof data === 'object' && 'data' in (data as Record<string, unknown>) && 'success' in (data as Record<string, unknown>)) {
    return (data as { data: T }).data;
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// Documents + approvals
// ---------------------------------------------------------------------------

export interface DocumentApproval {
  id: string;
  documentId?: string | null;
  documentNumber?: string;
  documentName?: string;
  version?: string;
  documentType?: string;
  projectName?: string;
  sentToClient?: string;
  clientEmail?: string;
  sentDate?: string;
  dueDate?: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Expired';
  approvedBy?: string;
  approvalDate?: string;
  signatureUrl?: string;
  comments?: string;
  remindersSent: number;
  requestedBy?: string | null;
  decidedBy?: string | null;
  lastReminderAt?: string | null;
}

export interface RequestApprovalInput {
  documentId?: string;
  documentName?: string;
  documentNumber?: string;
  version?: string;
  projectName?: string;
  sentToClient: string;
  clientEmail: string;
  dueDate?: string;
  comments?: string;
}

export const pmDocumentApprovals = {
  async list(): Promise<DocumentApproval[]> {
    const { data } = await apiClient.get('/project-management/document-approvals');
    return Array.isArray(data) ? data : [];
  },
  async request(input: RequestApprovalInput): Promise<DocumentApproval> {
    const { data } = await apiClient.post('/project-management/document-approvals/request', input);
    return data;
  },
  async approve(id: string, comments?: string, approverName?: string): Promise<DocumentApproval> {
    const { data } = await apiClient.post(`/project-management/document-approvals/${id}/approve`, { comments, approverName });
    return data;
  },
  async reject(id: string, comments: string): Promise<DocumentApproval> {
    const { data } = await apiClient.post(`/project-management/document-approvals/${id}/reject`, { comments });
    return data;
  },
  async remind(id: string): Promise<DocumentApproval & { emailSent?: boolean }> {
    const { data } = await apiClient.post(`/project-management/document-approvals/${id}/remind`, {});
    return data;
  },
};

export { unwrap };

// ---------------------------------------------------------------------------
// Projects (no mock fallback)
// ---------------------------------------------------------------------------

export interface ProjectRef {
  id: string;
  name: string;
  status?: string;
  projectCode?: string;
}

export async function listProjectRefs(): Promise<ProjectRef[]> {
  const { data } = await apiClient.get('/projects');
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  return rows.map((p: Record<string, unknown>) => ({
    id: String(p.id),
    name: String(p.name ?? p.projectName ?? p.id),
    status: p.status as string | undefined,
    projectCode: p.projectCode as string | undefined,
  }));
}

// ---------------------------------------------------------------------------
// Design assets (drawings / renders per project, files in the attachments module)
// ---------------------------------------------------------------------------

export interface DesignAsset {
  id: string;
  projectId: string;
  fileName: string;
  category: 'drawing' | 'render';
  version: number;
  uploadDate: string;
  status: 'pending' | 'approved' | 'rejected';
  thumbnailUrl?: string | null;
  fileUrl?: string | null;
  comments?: string | null;
  isLatest: boolean;
}

export const pmDesignAssets = {
  async list(projectId: string): Promise<DesignAsset[]> {
    const { data } = await apiClient.get('/project-management/design-assets', { params: { projectId } });
    return Array.isArray(data) ? data : [];
  },
  async create(input: Partial<DesignAsset>): Promise<DesignAsset> {
    const { data } = await apiClient.post('/project-management/design-assets', input);
    return data;
  },
  async update(id: string, input: Partial<DesignAsset>): Promise<DesignAsset> {
    const { data } = await apiClient.put(`/project-management/design-assets/${id}`, input);
    return data;
  },
};
