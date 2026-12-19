/**
 * Attendance Service
 * Handles all attendance-related API operations for the HR module
 */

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

export class AttendanceService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get attendance records with filters
   */
  static async getAttendance(filters?: AttendanceFilters): Promise<Attendance[]> {

    const queryParams = new URLSearchParams();
    if (filters?.employeeId) queryParams.set('employeeId', filters.employeeId);
    if (filters?.departmentId) queryParams.set('departmentId', filters.departmentId);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.startDate) queryParams.set('startDate', new Date(filters.startDate).toISOString());
    if (filters?.endDate) queryParams.set('endDate', new Date(filters.endDate).toISOString());
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<Attendance[]>(`/hr/attendance?${queryParams.toString()}`);
  }

  /**
   * Get attendance record by ID
   */
  static async getAttendanceById(id: string): Promise<Attendance> {
    return this.request<Attendance>(`/hr/attendance/${id}`);
  }

  /**
   * Mark attendance for an employee
   */
  static async markAttendance(data: MarkAttendanceDto): Promise<Attendance> {
    return this.request<Attendance>('/hr/attendance', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update attendance record
   */
  static async updateAttendance(id: string, data: UpdateAttendanceDto): Promise<Attendance> {
    return this.request<Attendance>(`/hr/attendance/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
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
      `/hr/attendance/summary/${employeeId}?month=${month}&year=${year}`
    );
  }

  /**
   * Get today's attendance statistics
   */
  static async getTodayStatistics(): Promise<{
    totalEmployees: number;
    present: number;
    absent: number;
    late: number;
    onLeave: number;
    workFromHome: number;
  }> {

    return this.request<{
      totalEmployees: number;
      present: number;
      absent: number;
      late: number;
      onLeave: number;
      workFromHome: number;
    }>('/hr/attendance/today/statistics');
  }

  /**
   * Bulk mark attendance for multiple employees
   */
  static async bulkMarkAttendance(
    records: MarkAttendanceDto[]
  ): Promise<Attendance[]> {
    return this.request<Attendance[]>('/hr/attendance/bulk', {
      method: 'POST',
      body: JSON.stringify({ records }),
    });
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
    await fetch(`${API_BASE_URL}/hr/attendance-policies/${id}`, {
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

  /**
   * Sync biometric logs from a device
   */
  static async syncBiometricLogs(deviceId: string, logs: any[]): Promise<any> {
    return this.request<any>(`/hr/attendance/sync/${deviceId}`, {
      method: 'POST',
      body: JSON.stringify({ logs }),
    });
  }
}

// Export singleton instance
export const attendanceService = AttendanceService;
