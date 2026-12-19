import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type ScheduleStatus = 'draft' | 'published' | 'in_progress' | 'completed' | 'cancelled';
export type AllocationStatus = 'allocated' | 'in_use' | 'released' | 'unavailable';
export type ResourceType = 'machine' | 'labor' | 'tool' | 'material';
export type SequenceStatus = 'pending' | 'in_progress' | 'completed' | 'delayed';

export interface ProductionSchedule {
  id: string;
  companyId: string;
  scheduleNumber: string;
  name: string;
  description?: string;
  scheduleType: 'daily' | 'weekly' | 'monthly' | 'custom';
  status: ScheduleStatus;
  startDate: string;
  endDate: string;
  productionLineId?: string;
  workCenterId?: string;
  scheduleItems: {
    itemId: string;
    workOrderId: string;
    workOrderNumber: string;
    itemCode: string;
    itemName: string;
    quantity: number;
    startTime: string;
    endTime: string;
    duration: number;
    operationId: string;
    resourceId: string;
    status: string;
    sequence: number;
  }[];
  totalScheduledHours: number;
  totalWorkOrders: number;
  utilizationPercentage: number;
  resourceAllocations?: {
    resourceId: string;
    resourceType: string;
    resourceName: string;
    allocatedHours: number;
    availableHours: number;
    utilization: number;
  }[];
  conflicts?: {
    type: string;
    description: string;
    affectedItems: string[];
    resolution: string;
  }[];
  isOptimized: boolean;
  optimizationScore?: number;
  createdBy: string;
  publishedBy?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceAllocation {
  id: string;
  companyId: string;
  scheduleId?: string;
  workOrderId?: string;
  operationId?: string;
  resourceType: ResourceType;
  resourceId: string;
  resourceName: string;
  status: AllocationStatus;
  startTime: string;
  endTime: string;
  allocatedHours: number;
  actualHours?: number;
  quantity: number;
  uom?: string;
  costPerHour?: number;
  totalCost?: number;
  currency: string;
  priority: number;
  isOvertime: boolean;
  notes?: string;
  allocatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface JobSequence {
  id: string;
  companyId: string;
  sequenceNumber: string;
  scheduleId: string;
  workCenterId: string;
  workCenterName: string;
  sequenceDate: string;
  status: SequenceStatus;
  jobs: {
    jobId: string;
    workOrderId: string;
    workOrderNumber: string;
    operationId: string;
    operationName: string;
    sequence: number;
    priority: number;
    plannedStart: string;
    plannedEnd: string;
    actualStart?: string;
    actualEnd?: string;
    setupTime: number;
    runTime: number;
    status: string;
  }[];
  sequencingMethod: 'fifo' | 'edd' | 'spt' | 'priority' | 'custom';
  totalSetupTime: number;
  totalRunTime: number;
  efficiency: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class ProductionSchedulingService {
  private baseUrl = '/production';

  // Production Schedules
  async createSchedule(data: Partial<ProductionSchedule>): Promise<ProductionSchedule> {
    const response = await apiClient.post<ProductionSchedule>(`${this.baseUrl}/production-schedules`, data);
    return response.data;
  }

  async findAllSchedules(filters?: { status?: ScheduleStatus; productionLineId?: string }): Promise<ProductionSchedule[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.productionLineId) params.append('productionLineId', filters.productionLineId);
    const response = await apiClient.get<ProductionSchedule[]>(`${this.baseUrl}/production-schedules?${params.toString()}`);
    return response.data;
  }

  async findScheduleById(id: string): Promise<ProductionSchedule> {
    const response = await apiClient.get<ProductionSchedule>(`${this.baseUrl}/production-schedules/${id}`);
    return response.data;
  }

  async publishSchedule(id: string): Promise<ProductionSchedule> {
    const response = await apiClient.post<ProductionSchedule>(`${this.baseUrl}/production-schedules/${id}/publish`, {});
    return response.data;
  }

  async optimizeSchedule(id: string): Promise<ProductionSchedule> {
    const response = await apiClient.post<ProductionSchedule>(`${this.baseUrl}/production-schedules/${id}/optimize`, {});
    return response.data;
  }

  async getGanttData(id: string): Promise<{ scheduleId: string; scheduleName: string; scheduleItems: unknown[]; resourceAllocations: unknown[] }> {
    const response = await apiClient.get<{ scheduleId: string; scheduleName: string; scheduleItems: unknown[]; resourceAllocations: unknown[] }>(
      `${this.baseUrl}/production-schedules/${id}/gantt`
    );
    return response.data;
  }

  // Resource Allocations
  async findAllAllocations(filters?: { status?: AllocationStatus; resourceType?: ResourceType }): Promise<ResourceAllocation[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.resourceType) params.append('resourceType', filters.resourceType);
    const response = await apiClient.get<ResourceAllocation[]>(`${this.baseUrl}/resource-allocations?${params.toString()}`);
    return response.data;
  }

  async getResourceUtilization(
    resourceId: string,
    startDate: string,
    endDate: string
  ): Promise<{ resourceId: string; totalAllocatedHours: number; totalAvailableHours: number; utilizationRate: number }> {
    const response = await apiClient.get<{ resourceId: string; totalAllocatedHours: number; totalAvailableHours: number; utilizationRate: number }>(
      `${this.baseUrl}/resource-allocations/${resourceId}/utilization?startDate=${startDate}&endDate=${endDate}`
    );
    return response.data;
  }

  // Job Sequences
  async findAllJobSequences(filters?: { status?: SequenceStatus; workCenterId?: string }): Promise<JobSequence[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.workCenterId) params.append('workCenterId', filters.workCenterId);
    const response = await apiClient.get<JobSequence[]>(`${this.baseUrl}/job-sequences?${params.toString()}`);
    return response.data;
  }

}

export const productionSchedulingService = new ProductionSchedulingService();
