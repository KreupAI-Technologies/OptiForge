/**
 * Attendance Service
 * Handles all attendance-related API operations for the HR module
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export enum AttendanceStatus {
  PRESENT = 'PRESENT',
  ABSENT = 'ABSENT',
  HALF_DAY = 'HALF_DAY',
  LATE = 'LATE',
  ON_LEAVE = 'ON_LEAVE',
  WORK_FROM_HOME = 'WORK_FROM_HOME',
  HOLIDAY = 'HOLIDAY',
  WEEKEND = 'WEEKEND',
}

export enum CheckInMethod {
  BIOMETRIC = 'BIOMETRIC',
  CARD_SWIPE = 'CARD_SWIPE',
  MANUAL = 'MANUAL',
  MOBILE_APP = 'MOBILE_APP',
  FACIAL_RECOGNITION = 'FACIAL_RECOGNITION',
}

export interface Attendance {
  id: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentId?: string;
  departmentName?: string;
  date: Date;
  checkInTime?: Date;
  checkOutTime?: Date;
  totalHours?: number;
  overtimeHours?: number;
  status: AttendanceStatus;
  checkInMethod?: CheckInMethod;
  checkOutMethod?: CheckInMethod;
  location?: string;
  remarks?: string;
  /** Minutes late against the shift start. */
  lateByMinutes?: number;
  /** Minutes left before the shift end. */
  earlyLeavingMinutes?: number;
  approvedBy?: string;
  approvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface MarkAttendanceDto {
  employeeId: string;
  date: Date | string;
  checkInTime?: Date | string;
  checkOutTime?: Date | string;
  status: AttendanceStatus;
  checkInMethod?: CheckInMethod;
  checkOutMethod?: CheckInMethod;
  location?: string;
  remarks?: string;
}

export interface UpdateAttendanceDto extends Partial<MarkAttendanceDto> { }

export interface AttendanceFilters {
  employeeId?: string;
  departmentId?: string;
  status?: AttendanceStatus;
  startDate?: Date | string;
  endDate?: Date | string;
  page?: number;
  limit?: number;
}

export interface AttendanceSummary {
  employeeId: string;
  employeeName: string;
  month: number;
  year: number;
  presentDays: number;
  absentDays: number;
  halfDays: number;
  lateDays: number;
  leaveDays: number;
  workFromHomeDays: number;
  totalWorkingDays: number;
  totalHoursWorked: number;
  totalOvertimeHours: number;
}

// Generate attendance records for the last 30 days for all employees

// ============================================================================
// Attendance Service Class
// ============================================================================

// ----------------------------------------------------------------------------
// Mapping to the API (hr/attendances: statuses 'Present', 'Half Day', ...;
// date YYYY-MM-DD; times HH:MM)
// ----------------------------------------------------------------------------

const STATUS_TO_API: Record<string, string> = {
  [AttendanceStatus.PRESENT]: 'Present',
  [AttendanceStatus.ABSENT]: 'Absent',
  [AttendanceStatus.HALF_DAY]: 'Half Day',
  [AttendanceStatus.LATE]: 'Late',
  [AttendanceStatus.ON_LEAVE]: 'On Leave',
  [AttendanceStatus.WORK_FROM_HOME]: 'Work From Home',
  [AttendanceStatus.HOLIDAY]: 'Holiday',
  [AttendanceStatus.WEEKEND]: 'Week Off',
};
const STATUS_FROM_API: Record<string, AttendanceStatus> = {
  ...Object.fromEntries(Object.entries(STATUS_TO_API).map(([k, v]) => [v, k as AttendanceStatus])),
  'On Duty': AttendanceStatus.PRESENT,
};

const pad = (n: number) => String(n).padStart(2, '0');

/** A date as YYYY-MM-DD in the browser's local time. */
function toApiDate(d: Date | string): string {
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const x = new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
}

/** A time as HH:MM (local), or null. */
function toApiTime(t?: Date | string | null): string | null {
  if (t === undefined || t === null || t === '') return null;
  if (typeof t === 'string' && /^\d{2}:\d{2}(:\d{2})?$/.test(t)) return t.slice(0, 5);
  const x = new Date(t);
  return Number.isNaN(x.getTime()) ? null : `${pad(x.getHours())}:${pad(x.getMinutes())}`;
}

function toApiRow(d: MarkAttendanceDto) {
  return {
    employeeId: d.employeeId,
    date: toApiDate(d.date),
    status: STATUS_TO_API[d.status] ?? d.status,
    checkInTime: toApiTime(d.checkInTime),
    checkOutTime: toApiTime(d.checkOutTime),
    remarks: d.remarks || undefined,
    location: d.location || undefined,
  };
}

/** The row's date plus an HH:MM[:SS] time as a local Date. */
function atTime(date: string, time?: string | null): Date | undefined {
  if (!time) return undefined;
  const [h, m, s] = time.split(':').map(Number);
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m, s || 0);
}

function fromApi(r: any): Attendance {
  const date = String(r?.date ?? '').slice(0, 10);
  const e = r?.employee ?? {};
  const name = e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ');
  return {
    id: r.id,
    employeeId: r.employeeId,
    employeeName: name || undefined,
    employeeCode: e.employeeCode || undefined,
    departmentId: e.departmentId || undefined,
    departmentName: e.department?.name || undefined,
    date: new Date(`${date}T00:00:00`),
    checkInTime: atTime(date, r.checkInTime),
    checkOutTime: atTime(date, r.checkOutTime),
    totalHours: Number(r.workingHours) || 0,
    overtimeHours: Number(r.overtimeHours) || 0,
    status: STATUS_FROM_API[r.status] ?? AttendanceStatus.PRESENT,
    checkInMethod: r.isManualEntry === false ? CheckInMethod.BIOMETRIC : CheckInMethod.MANUAL,
    location: r.location || undefined,
    remarks: r.remarks || undefined,
    lateByMinutes: Number(r.lateBy) || 0,
    earlyLeavingMinutes: Number(r.earlyLeaving) || 0,
    approvedBy: r.regularizedBy || undefined,
    approvedAt: r.regularizedAt ? new Date(r.regularizedAt) : undefined,
    createdAt: new Date(r.createdAt),
    updatedAt: new Date(r.updatedAt),
  };
}

export class AttendanceService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const err = await response.json().catch(() => null);
      const message = Array.isArray(err?.message) ? err.message.join('; ') : err?.message;
      throw new Error(message || `API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get attendance records with filters (hr_attendance rows, newest first).
   */
  static async getAttendance(filters?: AttendanceFilters): Promise<Attendance[]> {
    const queryParams = new URLSearchParams();
    if (filters?.employeeId) queryParams.set('employeeId', filters.employeeId);
    if (filters?.status) queryParams.set('status', STATUS_TO_API[filters.status] ?? String(filters.status));
    if (filters?.startDate) queryParams.set('startDate', toApiDate(filters.startDate));
    if (filters?.endDate) queryParams.set('endDate', toApiDate(filters.endDate));
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());
    const rows = await this.request<any[]>(`/hr/attendances?${queryParams.toString()}`);
    const list = (Array.isArray(rows) ? rows : []).map(fromApi);
    return filters?.departmentId ? list.filter((r) => r.departmentId === filters.departmentId) : list;
  }

  /**
   * Get attendance record by ID
   */
  static async getAttendanceById(id: string): Promise<Attendance> {
    return fromApi(await this.request<any>(`/hr/attendances/${id}`));
  }

  /**
   * Mark attendance for an employee (updates the employee's row for that day if one exists).
   */
  static async markAttendance(data: MarkAttendanceDto): Promise<Attendance> {
    const [row] = await this.bulkMarkAttendance([data]);
    return row;
  }

  /**
   * Update attendance record
   */
  static async updateAttendance(id: string, data: UpdateAttendanceDto): Promise<Attendance> {
    const body: Record<string, unknown> = {};
    if (data.status) body.status = STATUS_TO_API[data.status] ?? data.status;
    if (data.checkInTime !== undefined) body.checkInTime = toApiTime(data.checkInTime);
    if (data.checkOutTime !== undefined) body.checkOutTime = toApiTime(data.checkOutTime);
    if (data.remarks !== undefined) body.remarks = data.remarks;
    if (data.location !== undefined) body.location = data.location;
    return fromApi(
      await this.request<any>(`/hr/attendances/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    );
  }

  /**
   * Get attendance summary for an employee
   */
  static async getAttendanceSummary(
    employeeId: string,
    month: number,
    year: number
  ): Promise<AttendanceSummary> {
    return this.request<AttendanceSummary>(
      `/hr/attendances/summary/${employeeId}?month=${month}&year=${year}`
    );
  }

  /**
   * Get today's attendance statistics (unmarked active employees count as absent).
   */
  static async getTodayStatistics(): Promise<{
    totalEmployees: number;
    present: number;
    absent: number;
    late: number;
    onLeave: number;
    workFromHome: number;
  }> {
    return this.request('/hr/attendances/today/statistics');
  }

  /**
   * Bulk mark attendance for multiple employees
   */
  static async bulkMarkAttendance(
    records: MarkAttendanceDto[]
  ): Promise<Attendance[]> {
    const rows = await this.request<any[]>('/hr/attendances/bulk', {
      method: 'POST',
      body: JSON.stringify({ records: records.map(toApiRow) }),
    });
    return (Array.isArray(rows) ? rows : []).map(fromApi);
  }

  /**
   * Attendance policies / working-hour schedules (hr/attendance-policies).
   */
  static async getAttendancePolicies(filters?: Record<string, string>): Promise<any[]> {
    const qs = filters ? `?${new URLSearchParams(filters).toString()}` : '';
    const data = await this.request<any>(`/hr/attendance-policies${qs}`);
    return Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
  }

  static async createAttendancePolicy(data: Record<string, any>): Promise<any> {
    return this.request<any>('/hr/attendance-policies', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  static async updateAttendancePolicy(id: string, data: Record<string, any>): Promise<any> {
    return this.request<any>(`/hr/attendance-policies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  static async deleteAttendancePolicy(id: string): Promise<void> {
    await sessionFetch(`${API_BASE_URL}/hr/attendance-policies/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
  }

  /**
   * List registered biometric devices (NestJS: GET /hr/biometric-devices).
   */
  static async getBiometricDevices(companyId = 'company-1'): Promise<any[]> {
    const rows = await this.request<any>(
      `/hr/biometric-devices?companyId=${encodeURIComponent(companyId)}`,
    );
    return Array.isArray(rows) ? rows : (rows?.data ?? []);
  }

  /**
   * Register a new biometric device (NestJS: POST /hr/biometric-devices).
   */
  static async registerBiometricDevice(data: {
    deviceId?: string;
    name?: string;
    model?: string;
    location?: string;
    ipAddress?: string;
    port?: number;
    status?: string;
    companyId?: string;
  }): Promise<any> {
    return this.request<any>('/hr/biometric-devices', {
      method: 'POST',
      body: JSON.stringify({ companyId: 'company-1', ...data }),
    });
  }

}

// Export singleton instance
export const attendanceService = AttendanceService;
