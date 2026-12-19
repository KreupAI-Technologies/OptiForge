import { apiClient } from './api/client';

/**
 * Production plans as GET /production/production-plan returns them. The PPG
 * screen reads the raw rows (items, capacitySummary, materialRequirements).
 */
export type ApiProductionPlan = Record<string, any>;

class ProductionPlanService {
  async getAllPlans(): Promise<ApiProductionPlan[]> {
    const response = await apiClient.get<ApiProductionPlan[]>('/production/production-plan');
    return response.data ?? [];
  }

  async createPlan(body: Record<string, unknown>): Promise<ApiProductionPlan> {
    const response = await apiClient.post<ApiProductionPlan>('/production/production-plan', body);
    return response.data;
  }

  async updatePlan(id: string, body: Record<string, unknown>): Promise<ApiProductionPlan> {
    const response = await apiClient.put<ApiProductionPlan>(`/production/production-plan/${id}`, body);
    return response.data;
  }

  /** Only draft plans can be deleted (the server refuses others). */
  async deletePlan(id: string): Promise<void> {
    await apiClient.delete(`/production/production-plan/${id}`);
  }
}

export const productionPlanService = new ProductionPlanService();
