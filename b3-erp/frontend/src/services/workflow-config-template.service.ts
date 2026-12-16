import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export interface WorkflowConfigTemplateDTO {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  category?: string;
  triggerType?: string;
  steps: number;
  activeInstances: number;
  status: string;
  stepDetails?: Record<string, unknown>[];
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

// companyId parameters are kept for call compatibility; the server scopes every
// request to the signed-in user's company.
class WorkflowConfigTemplateService {
  private baseUrl = '/workflow/config-templates';

  async findAll(
    _companyId: string,
    filters?: { status?: string; category?: string },
  ): Promise<WorkflowConfigTemplateDTO[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.category) params.append('category', filters.category);
    const qs = params.toString();
    const response = await apiClient.get<WorkflowConfigTemplateDTO[]>(qs ? `${this.baseUrl}?${qs}` : this.baseUrl);
    return Array.isArray(response.data) ? response.data : [];
  }

  async findOne(_companyId: string, id: string): Promise<WorkflowConfigTemplateDTO> {
    return (await apiClient.get<WorkflowConfigTemplateDTO>(`${this.baseUrl}/${id}`)).data;
  }

  async create(_companyId: string, data: Partial<WorkflowConfigTemplateDTO>): Promise<WorkflowConfigTemplateDTO> {
    return (await apiClient.post<WorkflowConfigTemplateDTO>(this.baseUrl, data)).data;
  }

  async update(_companyId: string, id: string, data: Partial<WorkflowConfigTemplateDTO>): Promise<WorkflowConfigTemplateDTO> {
    return (await apiClient.patch<WorkflowConfigTemplateDTO>(`${this.baseUrl}/${id}`, data)).data;
  }

  async delete(_companyId: string, id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }
}

export const workflowConfigTemplateService = new WorkflowConfigTemplateService();
