import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type MetricPeriod = 'hourly' | 'daily' | 'weekly' | 'monthly';
export type MetricType = 'labor' | 'machine' | 'material' | 'overall';

export interface OEERecord {
  id: string;
  companyId: string;
  recordDate: string;
  periodType: MetricPeriod;
  workCenterId?: string;
  workCenterName?: string;
  productionLineId?: string;
  productionLineName?: string;
  shiftId?: string;
  shiftName?: string;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  plannedProductionTime: number;
  actualRunTime: number;
  downtime: number;
  idealCycleTime: number;
  actualCycleTime: number;
  totalCount: number;
  goodCount: number;
  rejectCount: number;
  losses: {
    lossType: string;
    lossCategory: 'availability' | 'performance' | 'quality';
    duration: number;
    percentage: number;
  }[];
  recordedBy: string;
  createdAt: string;
}

export interface ProductivityMetric {
  id: string;
  companyId: string;
  metricDate: string;
  periodType: MetricPeriod;
  metricType: MetricType;
  workCenterId?: string;
  productionLineId?: string;
  shiftId?: string;
  operatorId?: string;
  plannedOutput: number;
  actualOutput: number;
  outputVariance: number;
  outputVariancePercentage: number;
  outputUom: string;
  plannedHours: number;
  actualHours: number;
  productiveHours: number;
  nonProductiveHours: number;
  efficiencyPercentage: number;
  utilizationPercentage: number;
  outputPerHour: number;
  outputPerLaborHour?: number;
  laborMetrics?: {
    totalLaborHours: number;
    directLaborHours: number;
    indirectLaborHours: number;
    overtimeHours: number;
    laborCost: number;
    costPerUnit: number;
  };
  qualityMetrics?: {
    totalProduced: number;
    goodUnits: number;
    defectiveUnits: number;
    reworkUnits: number;
    scrapUnits: number;
    firstPassYield: number;
  };
  costMetrics?: {
    laborCost: number;
    materialCost: number;
    overheadCost: number;
    totalCost: number;
    costPerUnit: number;
  };
  currency: string;
  recordedBy: string;
  createdAt: string;
}

export interface DowntimeRecord {
  id: string;
  companyId: string;
  downtimeNumber: string;
  workCenterId?: string;
  workCenterName?: string;
  machineId?: string;
  machineName?: string;
  productionLineId?: string;
  startTime: string;
  endTime?: string;
  durationMinutes: number;
  category: 'breakdown' | 'setup' | 'changeover' | 'maintenance' | 'material_shortage' | 'quality_issue' | 'operator_unavailable' | 'other';
  isPlanned: boolean;
  description: string;
  rootCause?: string;
  correctiveAction?: string;
  impactedWorkOrders?: {
    workOrderId: string;
    workOrderNumber: string;
    delayMinutes: number;
  }[];
  costImpact?: number;
  currency: string;
  reportedBy: string;
  resolvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class ProductionAnalyticsService {
  private baseUrl = '/production';

  // OEE Records
  async findAllOEERecords(filters?: {
    periodType?: MetricPeriod;
    workCenterId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<OEERecord[]> {
    const params = new URLSearchParams();
    if (filters?.periodType) params.append('periodType', filters.periodType);
    if (filters?.workCenterId) params.append('workCenterId', filters.workCenterId);
    if (filters?.startDate) params.append('startDate', filters.startDate);
    if (filters?.endDate) params.append('endDate', filters.endDate);
    const response = await apiClient.get<OEERecord[]>(`${this.baseUrl}/oee-records?${params.toString()}`);
    return response.data;
  }

  async getOEETrend(workCenterId: string, days: number = 30): Promise<{ date: string; oee: number; availability: number; performance: number; quality: number }[]> {
    const response = await apiClient.get<{ date: string; oee: number; availability: number; performance: number; quality: number }[]>(
      `${this.baseUrl}/oee-records/trend/${workCenterId}?days=${days}`
    );
    return response.data;
  }

  // Productivity Metrics
  async findAllProductivityMetrics(filters?: { metricType?: MetricType; workCenterId?: string }): Promise<ProductivityMetric[]> {
    const params = new URLSearchParams();
    if (filters?.metricType) params.append('metricType', filters.metricType);
    if (filters?.workCenterId) params.append('workCenterId', filters.workCenterId);
    const response = await apiClient.get<ProductivityMetric[]>(`${this.baseUrl}/productivity-metrics?${params.toString()}`);
    return response.data;
  }

  async getProductivityTrend(
    workCenterId: string,
    metricType: MetricType,
    days: number = 30
  ): Promise<{ date: string; efficiency: number; actualOutput: number; plannedOutput: number }[]> {
    const response = await apiClient.get<{ date: string; efficiency: number; actualOutput: number; plannedOutput: number }[]>(
      `${this.baseUrl}/productivity-metrics/trend/${workCenterId}?metricType=${metricType}&days=${days}`
    );
    return response.data;
  }

  // Downtime Records
  async findAllDowntimeRecords(filters?: {
    category?: string;
    workCenterId?: string;
    isPlanned?: boolean;
  }): Promise<DowntimeRecord[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.workCenterId) params.append('workCenterId', filters.workCenterId);
    if (filters?.isPlanned !== undefined) params.append('isPlanned', String(filters.isPlanned));
    const response = await apiClient.get<DowntimeRecord[]>(`${this.baseUrl}/downtime-records?${params.toString()}`);
    return response.data;
  }

  async createDowntimeRecord(data: Partial<DowntimeRecord>): Promise<DowntimeRecord> {
    const response = await apiClient.post<DowntimeRecord>(`${this.baseUrl}/downtime-records`, data);
    return response.data;
  }

}

export const productionAnalyticsService = new ProductionAnalyticsService();
