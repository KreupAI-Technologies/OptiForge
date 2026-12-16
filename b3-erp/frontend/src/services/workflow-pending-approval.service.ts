import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export interface PendingApprovalDTO {
  id: string;
  companyId: string;
  referenceNo?: string;
  title: string;
  description?: string;
  module?: string;
  moduleUrl?: string;
  requestedBy?: string;
  requestedAt?: string;
  amount?: number;
  priority?: string;
  dueDate?: string;
  slaStatus?: string;
  step?: string;
  totalSteps: number;
  currentStep: number;
  status: string;
  payload?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

/** The API answers with bare JSON; accept an older { data } envelope too. */
const unwrap = <T,>(r: unknown): T =>
  (r && typeof r === 'object' && !Array.isArray(r) && 'data' in r && Object.keys(r).length <= 3
    ? (r as { data: T }).data
    : r) as T;

class WorkflowPendingApprovalService {
  private baseUrl = '/workflow/pending-approvals';

  // companyId parameters are kept for call compatibility; the server scopes
  // every request to the signed-in user's company.
  async findAll(
    _companyId: string,
    filters?: { status?: string; priority?: string },
  ): Promise<PendingApprovalDTO[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.priority) params.append('priority', filters.priority);
    const qs = params.toString();
    const rows = unwrap<PendingApprovalDTO[]>(await apiClient.get<PendingApprovalDTO[]>(qs ? `${this.baseUrl}?${qs}` : this.baseUrl));
    return Array.isArray(rows) ? rows : [];
  }

  async findOne(_companyId: string, id: string): Promise<PendingApprovalDTO> {
    return unwrap<PendingApprovalDTO>(await apiClient.get<PendingApprovalDTO>(`${this.baseUrl}/${id}`));
  }

  async create(_companyId: string, data: Partial<PendingApprovalDTO>): Promise<PendingApprovalDTO> {
    return unwrap<PendingApprovalDTO>(await apiClient.post<PendingApprovalDTO>(this.baseUrl, data));
  }

  async update(_companyId: string, id: string, data: Partial<PendingApprovalDTO>): Promise<PendingApprovalDTO> {
    return unwrap<PendingApprovalDTO>(await apiClient.patch<PendingApprovalDTO>(`${this.baseUrl}/${id}`, data));
  }

  /** Approve or reject the item's current step (a reason is required to reject). */
  async decide(id: string, decision: 'approve' | 'reject', comments?: string): Promise<PendingApprovalDTO> {
    return unwrap<PendingApprovalDTO>(
      await apiClient.post<PendingApprovalDTO>(`${this.baseUrl}/${id}/decision`, { decision, comments }),
    );
  }

  async delete(_companyId: string, id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }
}

export const workflowPendingApprovalService =
  new WorkflowPendingApprovalService();
