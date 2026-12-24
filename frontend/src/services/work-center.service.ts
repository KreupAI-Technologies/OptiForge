import { apiClient } from './api/client';
import { companyCurrency } from '@/lib/currency';

// ============================================================================
// INTERFACES
// ============================================================================

export type WorkCenterStatus = 'Active' | 'Inactive' | 'Maintenance' | 'Decommissioned';

export type WorkCenterType = 'Machine' | 'Assembly' | 'Manual' | 'Automated' | 'Quality Control';

export interface WorkCenterCapacity {
  capacityPerHour: number;
  capacityPerDay: number;
  capacityPerWeek: number;
  capacityUom: string;
  efficiency: number; // percentage
  utilization: number; // percentage
}

export interface WorkCenterSchedule {
  dayOfWeek: number; // 0 = Sunday, 6 = Saturday
  dayName: string;
  startTime: string; // HH:mm format
  endTime: string;
  breakMinutes: number;
  isWorkingDay: boolean;
}

export interface WorkCenterCost {
  laborRate: number; // per hour
  overheadRate: number; // per hour
  setupCost: number; // fixed cost per setup
  currency: string;
}

export interface WorkCenterMaintenance {
  id: string;
  maintenanceType: 'Preventive' | 'Corrective' | 'Predictive';
  scheduledDate: string;
  completedDate?: string;
  description: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
  technician?: string;
  cost?: number;
  notes?: string;
}

export interface WorkCenter {
  id: string;
  workCenterCode: string;
  workCenterName: string;
  description?: string;
  type: WorkCenterType;
  status: WorkCenterStatus;
  departmentId?: string;
  departmentName?: string;
  locationId?: string;
  locationName?: string;
  capacity: WorkCenterCapacity;
  schedule: WorkCenterSchedule[];
  costs: WorkCenterCost;
  supervisor?: string;
  supervisorName?: string;
  operators: string[];
  equipment?: string[];
  skills?: string[];
  currentJobId?: string;
  currentJobNumber?: string;
  queuedJobs: number;
  nextMaintenanceDate?: string;
  lastMaintenanceDate?: string;
  maintenanceHistory: WorkCenterMaintenance[];
  notes?: string;
  /** Shift rows as the API stores them (edited by the shift manager). */
  shifts?: ApiWorkCenter['shifts'];
  /** Measured on the work center: uptime, OEE and first-pass yield, in percent. */
  uptimePercentage: number;
  oeePercentage: number;
  firstPassYield: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWorkCenterDto {
  workCenterCode: string;
  workCenterName: string;
  description?: string;
  type: WorkCenterType;
  departmentId?: string;
  locationId?: string;
  capacity: Partial<WorkCenterCapacity>;
  schedule?: Partial<WorkCenterSchedule>[];
  costs: Partial<WorkCenterCost>;
  supervisor?: string;
  notes?: string;
}

export interface UpdateWorkCenterDto extends Partial<CreateWorkCenterDto> {
  status?: WorkCenterStatus;
}

/** A work center as GET /production/work-center returns it. */
export interface ApiWorkCenter {
  id: string;
  workCenterCode: string;
  workCenterName: string;
  description?: string | null;
  workCenterType: string;
  status: string;
  department?: string | null;
  plant?: string | null;
  location?: string | null;
  workingHoursPerDay?: number | string;
  workingDaysPerWeek?: number | string;
  availableCapacityHoursPerDay?: number | string;
  capacityUtilizationPercentage?: number | string;
  efficiency?: number | string;
  laborCostPerHour?: number | string;
  overheadCostPerHour?: number | string;
  setupCost?: number | string;
  shifts?: Array<{ shiftName: string; startTime: string; endTime: string; isActive: boolean; numberOfOperators: number }> | null;
  uptimePercentage?: number | string;
  oeePercentage?: number | string;
  firstPassYield?: number | string;
  lastMaintenanceDate?: string | null;
  nextMaintenanceDate?: string | null;
  maintenanceHistory?: Array<{ date: string; type: string; description: string; cost: number; performedBy: string }> | null;
  assignedOperators?: Array<{ operatorId: string; operatorName: string }> | null;
  requiredSkills?: Array<{ skillName: string }> | null;
  supervisorId?: string | null;
  supervisorName?: string | null;
  currentWorkOrderId?: string | null;
  currentWorkOrderNumber?: string | null;
  queuedWorkOrders?: number | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

const num = (v: unknown) => Number(v ?? 0) || 0;
const opt = <T,>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const STATUS: Record<string, WorkCenterStatus> = {
  Available: 'Active', Busy: 'Active', Idle: 'Active',
  Maintenance: 'Maintenance', Breakdown: 'Maintenance', Inactive: 'Inactive',
};
const TYPE: Record<string, WorkCenterType> = {
  Machine: 'Machine', Manual: 'Manual', 'Assembly Line': 'Assembly',
  Inspection: 'Quality Control', Testing: 'Quality Control',
};

/** Maps the API work center onto this screen model; nothing is invented. */
export function mapApiWorkCenter(w: ApiWorkCenter): WorkCenter {
  const hoursPerDay = num(w.availableCapacityHoursPerDay) || num(w.workingHoursPerDay);
  const days = num(w.workingDaysPerWeek) || 5;
  const firstShift = (w.shifts ?? []).find((s) => s.isActive) ?? (w.shifts ?? [])[0];
  return {
    id: w.id,
    workCenterCode: w.workCenterCode,
    workCenterName: w.workCenterName,
    description: opt(w.description),
    type: TYPE[w.workCenterType] ?? 'Machine',
    status: STATUS[w.status] ?? 'Inactive',
    departmentName: opt(w.department),
    locationName: opt(w.location ?? w.plant),
    capacity: {
      capacityPerHour: hoursPerDay ? 1 : 0,
      capacityPerDay: hoursPerDay,
      capacityPerWeek: hoursPerDay * days,
      capacityUom: 'hours',
      efficiency: num(w.efficiency),
      utilization: num(w.capacityUtilizationPercentage),
    },
    schedule: DAYS.map((dayName, dayOfWeek) => ({
      dayOfWeek,
      dayName,
      startTime: firstShift?.startTime ?? '',
      endTime: firstShift?.endTime ?? '',
      breakMinutes: 0,
      // Monday first: a 5-day week is Monday to Friday.
      isWorkingDay: ((dayOfWeek + 6) % 7) < days,
    })),
    costs: {
      laborRate: num(w.laborCostPerHour),
      overheadRate: num(w.overheadCostPerHour),
      setupCost: num(w.setupCost),
      currency: companyCurrency(),
    },
    supervisor: opt(w.supervisorId),
    supervisorName: opt(w.supervisorName),
    operators: (w.assignedOperators ?? []).map((o) => o.operatorName),
    skills: (w.requiredSkills ?? []).map((s) => s.skillName),
    currentJobId: opt(w.currentWorkOrderId),
    currentJobNumber: opt(w.currentWorkOrderNumber),
    queuedJobs: num(w.queuedWorkOrders),
    lastMaintenanceDate: opt(w.lastMaintenanceDate),
    nextMaintenanceDate: opt(w.nextMaintenanceDate),
    maintenanceHistory: (w.maintenanceHistory ?? []).map((m, i) => ({
      id: `${w.id}-${i}`,
      maintenanceType: m.type === 'Corrective' || m.type === 'Predictive' ? m.type : 'Preventive',
      scheduledDate: m.date,
      completedDate: m.date,
      description: m.description,
      status: 'Completed',
      technician: m.performedBy,
      cost: num(m.cost),
    })),
    shifts: w.shifts ?? [],
    uptimePercentage: num(w.uptimePercentage),
    oeePercentage: num(w.oeePercentage),
    firstPassYield: num(w.firstPassYield),
    createdBy: w.createdBy ?? '',
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  };
}

// ============================================================================
// SERVICE
// ============================================================================

class WorkCenterService {
  async getAllWorkCenters(): Promise<WorkCenter[]> {
    const response = await apiClient.get<ApiWorkCenter[]>('/production/work-center');
    return (response.data ?? []).map(mapApiWorkCenter);
  }

  async getWorkCenterById(id: string): Promise<WorkCenter> {
    const response = await apiClient.get<ApiWorkCenter>(`/production/work-center/${id}`);
    return mapApiWorkCenter(response.data);
  }

  async updateWorkCenterShifts(id: string, shifts: any[]): Promise<WorkCenter> {
    const response = await apiClient.patch<ApiWorkCenter>(`/production/work-center/${id}/shifts`, shifts);
    return mapApiWorkCenter(response.data);
  }

  async getWorkCenterAnalytics(id: string, period: 'day' | 'week' | 'month' = 'week'): Promise<any> {
    const response = await apiClient.get<any>(`/production/work-center/${id}/analytics?period=${period}`);
    return response.data;
  }

  async getMaintenanceLogs(workCenterId?: string, status?: string): Promise<any[]> {
    const params = new URLSearchParams();
    if (workCenterId) params.append('workCenterId', workCenterId);
    if (status) params.append('status', status);
    const response = await apiClient.get<any[]>(`/production/maintenance-logs?${params.toString()}`);
    return response.data;
  }

  async createMaintenanceLog(data: any): Promise<any> {
    const response = await apiClient.post<any>('/production/maintenance-logs', data);
    return response.data;
  }

  async updateMaintenanceLog(id: string, data: any): Promise<any> {
    const response = await apiClient.patch<any>(`/production/maintenance-logs/${id}`, data);
    return response.data;
  }
}

export const workCenterService = new WorkCenterService();
