import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type ProductionLineStatus = 'active' | 'inactive' | 'maintenance' | 'setup';
export type ProductionLineType = 'assembly' | 'machining' | 'fabrication' | 'packaging' | 'mixed';
export type ShiftStatus = 'active' | 'inactive';
export type ShiftType = 'day' | 'evening' | 'night' | 'rotating' | 'flexible';

export interface ProductionLine {
  id: string;
  companyId: string;
  code: string;
  name: string;
  description?: string;
  lineType: ProductionLineType;
  status: ProductionLineStatus;
  location?: string;
  building?: string;
  floor?: string;
  capacityPerHour: number;
  capacityUom: string;
  standardCycleTime?: number;
  taktTime?: number;
  workCenters?: {
    workCenterId: string;
    workCenterCode: string;
    workCenterName: string;
    sequence: number;
  }[];
  operators?: {
    operatorId: string;
    operatorName: string;
    role: string;
    shiftId: string;
  }[];
  minOperators: number;
  maxOperators?: number;
  operatingHours?: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    breakDuration: number;
  }[];
  capabilities?: {
    productTypes: string[];
    maxDimensions: { length: number; width: number; height: number };
    maxWeight: number;
    specialFeatures: string[];
  };
  oeeTarget: number;
  currentOee?: number;
  costPerHour?: number;
  currency: string;
  supervisorId?: string;
  supervisorName?: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Shift {
  id: string;
  companyId: string;
  code: string;
  name: string;
  description?: string;
  shiftType: ShiftType;
  status: ShiftStatus;
  startTime: string;
  endTime: string;
  durationHours: number;
  breaks?: {
    name: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    isPaid: boolean;
  }[];
  totalBreakMinutes: number;
  effectiveHours: number;
  workingDays?: {
    dayOfWeek: number;
    dayName: string;
    isWorking: boolean;
  }[];
  overtimeMultiplier: number;
  nightShiftPremium: number;
  rotationPattern?: {
    weekNumber: number;
    shiftId: string;
    shiftName: string;
  }[];
  minStaff: number;
  maxStaff?: number;
  supervisorRequired: boolean;
  requiredSkills?: {
    skillId: string;
    skillName: string;
    minimumLevel: number;
    count: number;
  }[];
  colorCode?: string;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShiftAssignment {
  id: string;
  companyId: string;
  assignmentDate: string;
  shiftId: string;
  shiftName: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  workCenterId?: string;
  workCenterName?: string;
  productionLineId?: string;
  productionLineName?: string;
  role: string;
  scheduledStart: string;
  scheduledEnd: string;
  actualStart?: string;
  actualEnd?: string;
  status: 'scheduled' | 'checked_in' | 'checked_out' | 'absent' | 'cancelled';
  scheduledHours: number;
  actualHours?: number;
  overtimeHours?: number;
  breaksTaken?: {
    breakName: string;
    startTime: string;
    endTime: string;
    duration: number;
  }[];
  notes?: string;
  assignedBy: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class ProductionSettingsService {
  private baseUrl = '/production';

  // Production Lines
  async findAllProductionLines(filters?: { status?: ProductionLineStatus; lineType?: ProductionLineType }): Promise<ProductionLine[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.lineType) params.append('lineType', filters.lineType);
    const response = await apiClient.get<ProductionLine[]>(`${this.baseUrl}/production-lines?${params.toString()}`);
    return response.data;
  }

  async findProductionLineById(id: string): Promise<ProductionLine> {
    const response = await apiClient.get<ProductionLine>(`${this.baseUrl}/production-lines/${id}`);
    return response.data;
  }

  async createProductionLine(data: Partial<ProductionLine>): Promise<ProductionLine> {
    const response = await apiClient.post<ProductionLine>(`${this.baseUrl}/production-lines`, data);
    return response.data;
  }

  async getLineCapacityUtilization(id: string): Promise<{
    lineId: string;
    lineName: string;
    capacityPerHour: number;
    currentOee: number;
    utilizationRate: number;
  }> {
    const response = await apiClient.get<{
      lineId: string;
      lineName: string;
      capacityPerHour: number;
      currentOee: number;
      utilizationRate: number;
    }>(`${this.baseUrl}/production-lines/${id}/capacity-utilization`);
    return response.data;
  }

  // Shifts
  async findAllShifts(filters?: { status?: ShiftStatus; shiftType?: ShiftType }): Promise<Shift[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.shiftType) params.append('shiftType', filters.shiftType);
    const response = await apiClient.get<Shift[]>(`${this.baseUrl}/shifts?${params.toString()}`);
    return response.data;
  }

  async findShiftById(id: string): Promise<Shift> {
    const response = await apiClient.get<Shift>(`${this.baseUrl}/shifts/${id}`);
    return response.data;
  }

  async createShift(data: Partial<Shift>): Promise<Shift> {
    const response = await apiClient.post<Shift>(`${this.baseUrl}/shifts`, data);
    return response.data;
  }

  // Shift Assignments
  async findAllShiftAssignments(filters?: {
    assignmentDate?: string;
    shiftId?: string;
    employeeId?: string;
  }): Promise<ShiftAssignment[]> {
    const params = new URLSearchParams();
    if (filters?.assignmentDate) params.append('assignmentDate', filters.assignmentDate);
    if (filters?.shiftId) params.append('shiftId', filters.shiftId);
    if (filters?.employeeId) params.append('employeeId', filters.employeeId);
    const response = await apiClient.get<ShiftAssignment[]>(`${this.baseUrl}/shift-assignments?${params.toString()}`);
    return response.data;
  }

  async createShiftAssignment(data: Partial<ShiftAssignment>): Promise<ShiftAssignment> {
    const response = await apiClient.post<ShiftAssignment>(`${this.baseUrl}/shift-assignments`, data);
    return response.data;
  }

  async clockIn(id: string): Promise<ShiftAssignment> {
    const response = await apiClient.post<ShiftAssignment>(`${this.baseUrl}/shift-assignments/${id}/clock-in`, {});
    return response.data;
  }

  async clockOut(id: string): Promise<ShiftAssignment> {
    const response = await apiClient.post<ShiftAssignment>(`${this.baseUrl}/shift-assignments/${id}/clock-out`, {});
    return response.data;
  }
}

export const productionSettingsService = new ProductionSettingsService();
