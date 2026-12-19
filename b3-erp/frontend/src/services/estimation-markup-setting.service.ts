import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type MarkupCostBasis = 'material-only' | 'material-labor' | 'full-cost';
export type MarkupStatus = 'active' | 'inactive';

export interface MarkupSetting {
  id: string;
  companyId: string;
  category: string;
  subcategory?: string;
  defaultMarkup: number;
  minMarkup: number;
  maxMarkup: number;
  costBasis: MarkupCostBasis;
  approvalRequired: boolean;
  approvalThreshold: number;
  updatedBy?: string;
  status: MarkupStatus;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class EstimationMarkupSettingService {
  private baseUrl = '/estimation/markup-settings';

  async create(
    companyId: string,
    data: Partial<MarkupSetting>
  ): Promise<MarkupSetting> {
    const response = await apiClient.post<MarkupSetting>(this.baseUrl, data);
    return response.data;
  }

  async findAll(
    companyId: string,
    filters?: { category?: string; status?: MarkupStatus }
  ): Promise<MarkupSetting[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.status) params.append('status', filters.status);
    const query = params.toString();
    const response = await apiClient.get<MarkupSetting[]>(
      query ? `${this.baseUrl}?${query}` : this.baseUrl
    );
    return response.data;
  }

  async findOne(companyId: string, id: string): Promise<MarkupSetting> {
    const response = await apiClient.get<MarkupSetting>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<MarkupSetting>
  ): Promise<MarkupSetting> {
    const response = await apiClient.patch<MarkupSetting>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async delete(companyId: string, id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }
}

export const estimationMarkupSettingService = new EstimationMarkupSettingService();
