import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type CapacityPlanStatus = 'draft' | 'active' | 'completed' | 'cancelled';
export type DemandPlanStatus = 'draft' | 'approved' | 'active' | 'archived';
export type AggregatePlanStatus = 'draft' | 'approved' | 'active' | 'closed';
export type MasterScheduleStatus = 'draft' | 'released' | 'frozen' | 'closed';

export interface CapacityPlan {
  id: string;
  companyId: string;
  planNumber: string;
  name: string;
  description?: string;
  status: CapacityPlanStatus;
  workCenterId?: string;
  workCenterName?: string;
  startDate: string;
  endDate: string;
  requiredCapacity: number;
  availableCapacity: number;
  utilizationPercentage: number;
  capacityUnit: string;
  constraints?: {
    type: string;
    description: string;
    impact: 'high' | 'medium' | 'low';
  }[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface DemandPlan {
  id: string;
  companyId: string;
  planNumber: string;
  name: string;
  description?: string;
  status: DemandPlanStatus;
  planningHorizon: number;
  horizonUnit: 'days' | 'weeks' | 'months';
  startDate: string;
  endDate: string;
  demandItems: {
    itemId: string;
    itemCode: string;
    itemName: string;
    forecastedDemand: number;
    actualDemand: number;
    variance: number;
    period: string;
  }[];
  forecastMethod: 'moving_average' | 'exponential_smoothing' | 'regression' | 'machine_learning';
  forecastAccuracy?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AggregatePlan {
  id: string;
  companyId: string;
  planNumber: string;
  name: string;
  description?: string;
  status: AggregatePlanStatus;
  planningHorizon: number;
  planningStrategy: 'chase' | 'level' | 'hybrid';
  startDate: string;
  endDate: string;
  periodPlans: {
    period: number;
    periodStart: string;
    periodEnd: string;
    demandForecast: number;
    productionPlan: number;
    inventoryLevel: number;
    workforceLevel: number;
    overtimeHours: number;
    subcontractUnits: number;
    backlogUnits: number;
    costs: {
      regularLabor: number;
      overtime: number;
      inventory: number;
      backlog: number;
      hiringFiring: number;
    };
  }[];
  costs?: {
    regularLaborCost: number;
    overtimeCost: number;
    inventoryHoldingCost: number;
    backlogCost: number;
    hiringCost: number;
    firingCost: number;
  };
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MasterSchedule {
  id: string;
  companyId: string;
  scheduleNumber: string;
  name: string;
  description?: string;
  status: MasterScheduleStatus;
  planningHorizonWeeks: number;
  frozenHorizonWeeks: number;
  startDate: string;
  endDate: string;
  scheduleItems: {
    itemId: string;
    itemCode: string;
    itemName: string;
    weeklySchedule: {
      week: number;
      weekStart: string;
      grossRequirements: number;
      scheduledReceipts: number;
      projectedAvailable: number;
      netRequirements: number;
      plannedOrderReceipt: number;
      plannedOrderRelease: number;
      mpsQuantity: number;
      availableToPromise: number;
    }[];
    totalMpsQuantity: number;
    totalAtp: number;
  }[];
  timeFenceDays: number;
  planningTimeFenceDays: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class ProductionPlanningService {
  private baseUrl = '/production';

  // Capacity Plans
  async createCapacityPlan(data: Partial<CapacityPlan>): Promise<CapacityPlan> {
    const response = await apiClient.post<CapacityPlan>(`${this.baseUrl}/capacity-plans`, data);
    return response.data;
  }

  async findAllCapacityPlans(filters?: { status?: CapacityPlanStatus; workCenterId?: string }): Promise<CapacityPlan[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.workCenterId) params.append('workCenterId', filters.workCenterId);
    const response = await apiClient.get<CapacityPlan[]>(`${this.baseUrl}/capacity-plans?${params.toString()}`);
    return response.data;
  }

  async findCapacityPlanById(id: string): Promise<CapacityPlan> {
    const response = await apiClient.get<CapacityPlan>(`${this.baseUrl}/capacity-plans/${id}`);
    return response.data;
  }

  async calculateUtilization(id: string): Promise<{ planId: string; utilization: number; requiredCapacity: number; availableCapacity: number }> {
    const response = await apiClient.get<{ planId: string; utilization: number; requiredCapacity: number; availableCapacity: number }>(
      `${this.baseUrl}/capacity-plans/${id}/utilization`
    );
    return response.data;
  }

  // Demand Plans
  async findAllDemandPlans(filters?: { status?: DemandPlanStatus }): Promise<DemandPlan[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    const response = await apiClient.get<DemandPlan[]>(`${this.baseUrl}/demand-plans?${params.toString()}`);
    return response.data;
  }

  async findDemandPlanById(id: string): Promise<DemandPlan> {
    const response = await apiClient.get<DemandPlan>(`${this.baseUrl}/demand-plans/${id}`);
    return response.data;
  }

  // Aggregate Plans
  async findAllAggregatePlans(filters?: { status?: AggregatePlanStatus }): Promise<AggregatePlan[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    const response = await apiClient.get<AggregatePlan[]>(`${this.baseUrl}/aggregate-plans?${params.toString()}`);
    return response.data;
  }

  // Master Schedules
  async findAllMasterSchedules(filters?: { status?: MasterScheduleStatus }): Promise<MasterSchedule[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    const response = await apiClient.get<MasterSchedule[]>(`${this.baseUrl}/master-schedules?${params.toString()}`);
    return response.data;
  }

  async findMasterScheduleById(id: string): Promise<MasterSchedule> {
    const response = await apiClient.get<MasterSchedule>(`${this.baseUrl}/master-schedules/${id}`);
    return response.data;
  }

  async freezeMasterSchedule(id: string): Promise<MasterSchedule> {
    const response = await apiClient.post<MasterSchedule>(`${this.baseUrl}/master-schedules/${id}/freeze`, {});
    return response.data;
  }

  async calculateATP(id: string): Promise<{ scheduleId: string; scheduleName: string; atpCalculation: unknown[] }> {
    const response = await apiClient.get<{ scheduleId: string; scheduleName: string; atpCalculation: unknown[] }>(
      `${this.baseUrl}/master-schedules/${id}/atp`
    );
    return response.data;
  }
}

export const productionPlanningService = new ProductionPlanningService();
