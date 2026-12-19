import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type WorkflowStageStatus = 'active' | 'inactive';

export interface WorkflowStage {
  id: string;
  companyId: string;
  stageCode: string;
  stageName: string;
  stageOrder: number;
  description?: string;
  approverRole?: string;
  approvalRequired: boolean;
  autoAdvance: boolean;
  notifyOnEntry: boolean;
  notifyOnApproval: boolean;
  maxDaysInStage: number;
  escalationEnabled: boolean;
  escalationDays: number;
  escalateTo?: string;
  allowReject: boolean;
  allowRevision: boolean;
  status: WorkflowStageStatus;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class EstimationWorkflowStageService {
  private baseUrl = '/estimation/workflow-stages';

  async create(
    companyId: string,
    data: Partial<WorkflowStage>
  ): Promise<WorkflowStage> {
    const response = await apiClient.post<WorkflowStage>(this.baseUrl, data);
    return response.data;
  }

  async findAll(
    companyId: string,
    filters?: { status?: WorkflowStageStatus }
  ): Promise<WorkflowStage[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    const query = params.toString();
    const response = await apiClient.get<WorkflowStage[]>(
      query ? `${this.baseUrl}?${query}` : this.baseUrl
    );
    return response.data;
  }

  async findOne(companyId: string, id: string): Promise<WorkflowStage> {
    const response = await apiClient.get<WorkflowStage>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<WorkflowStage>
  ): Promise<WorkflowStage> {
    const response = await apiClient.patch<WorkflowStage>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async delete(companyId: string, id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }
}

export const estimationWorkflowStageService = new EstimationWorkflowStageService();
