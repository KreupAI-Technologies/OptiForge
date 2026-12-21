import apiClient from '@/lib/api-client';

/** Demand plans (production/demand-plans) and their statistical forecast runs. */

export type DemandMethod = 'moving_average' | 'exponential_smoothing' | 'regression' | 'seasonal' | 'manual';
export type DemandPlanStatus = 'draft' | 'active' | 'approved' | 'archived';

export const DEMAND_METHODS: { value: DemandMethod; label: string; minHistory: number | null }[] = [
  { value: 'moving_average', label: 'Moving average', minHistory: 3 },
  { value: 'exponential_smoothing', label: 'Exponential smoothing', minHistory: 3 },
  { value: 'regression', label: 'Linear regression', minHistory: 4 },
  { value: 'seasonal', label: 'Seasonal', minHistory: 24 },
  { value: 'manual', label: 'Manual (planner quantities)', minHistory: null },
];

export interface DemandPlanItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  forecastQuantity: number;
  actualQuantity: number;
  variance: number;
  period: string;
}

export interface DemandPlanRow {
  id: string;
  planNumber: string;
  name: string;
  description: string | null;
  status: DemandPlanStatus;
  forecastMethod: DemandMethod;
  planningHorizonMonths: number;
  startDate: string;
  endDate: string;
  demandItems: DemandPlanItem[] | null;
  forecastAccuracy: { period: string; mape: number; bias: number; rmse: number }[] | null;
  seasonalFactors: { period: string; factor: number }[] | null;
  confidenceLevel: number | string;
  createdBy: string;
  updatedAt: string;
}

export interface ForecastPoint {
  period: string;
  forecast: number;
  lowerBound?: number;
  upperBound?: number;
}

export interface ForecastRun {
  planId: string;
  forecastMethod: DemandMethod;
  horizonMonths: number;
  confidenceLevel?: number;
  note?: string;
  forecastResults: { period: string; forecastedDemand: number; lowerBound: number; upperBound: number }[];
  items: {
    itemId: string;
    itemCode: string;
    itemName: string;
    historyMonths?: number;
    forecastResults: ForecastPoint[];
    totalForecast?: number | null;
    accuracy?: { mape: number | null; bias: number; rmse: number } | null;
    seasonalFactors?: number[] | null;
    error?: string | null;
  }[];
}

export interface DemandPlanInput {
  name: string;
  description?: string;
  forecastMethod: DemandMethod;
  planningHorizonMonths: number;
  startDate: string;
  confidenceLevel: number;
  status?: DemandPlanStatus;
  demandItems: DemandPlanItem[];
}

const unwrap = <T,>(r: any): T => (r && typeof r === 'object' && 'data' in r && !Array.isArray(r) && r.data !== undefined ? r.data : r) as T;

export const demandPlanService = {
  async list(): Promise<DemandPlanRow[]> {
    const r = unwrap<DemandPlanRow[]>((await apiClient.get('/production/demand-plans')).data);
    return Array.isArray(r) ? r : [];
  },
  async create(body: DemandPlanInput): Promise<DemandPlanRow> {
    return unwrap((await apiClient.post('/production/demand-plans', body)).data);
  },
  async update(id: string, body: Partial<DemandPlanInput>): Promise<DemandPlanRow> {
    return unwrap((await apiClient.put(`/production/demand-plans/${id}`, body)).data);
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/production/demand-plans/${id}`);
  },
  async runForecast(id: string): Promise<ForecastRun> {
    return unwrap((await apiClient.post(`/production/demand-plans/${id}/run-forecast`, {})).data);
  },
  async searchItems(q: string): Promise<{ id: string; itemCode: string; itemName: string }[]> {
    const r = (await apiClient.get('/core/items', { params: { search: q, limit: 10 } })).data as any;
    const rows = Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.data) ? r.data.data : [];
    return rows.map((i: any) => ({ id: i.id, itemCode: i.itemCode ?? i.code ?? '', itemName: i.itemName ?? i.name ?? '' }));
  },
};
