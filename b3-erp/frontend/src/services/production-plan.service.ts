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
}

export const productionPlanService = new ProductionPlanService();
