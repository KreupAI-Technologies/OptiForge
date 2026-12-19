/**
 * Leave Service
 * Handles all leave-related API operations for the HR module
 */

import apiClient from '@/lib/api-client';

/**
 * The backend validates bodies strictly (unknown fields are refused), works
 * the days out itself and takes the approver from the session, so pages'
 * form shapes are mapped onto the fields it accepts.
 */
function toLeaveBody(data: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {
    employeeId: data.employeeId,
    leaveTypeId: data.leaveTypeId,
    fromDate: data.fromDate ?? data.startDate,
    toDate: data.toDate ?? data.endDate,
    fromDatePeriod: data.fromDatePeriod,
    toDatePeriod: data.toDatePeriod,
    reason: data.reason,
    contactAddress: data.contactAddress ?? data.contactDuringLeave,
    contactPhone: data.contactPhone ?? data.emergencyPhone,
    handoverTo: data.handoverTo,
    submit: data.submit,
    attachments:
      data.attachments ??
      (data.attachmentUrl ? [{ id: data.attachmentUrl, name: 'Attachment', url: data.attachmentUrl, uploadedAt: new Date() }] : undefined),
  };
  for (const k of Object.keys(out)) if (out[k] === undefined || out[k] === '') delete out[k];
  for (const k of ['fromDate', 'toDate']) if (out[k] instanceof Date) out[k] = out[k].toISOString().slice(0, 10);
  return out;
}

// ============================================================================
// Interfaces
// ============================================================================

export enum LeaveTypeCode {
  CASUAL = 'CASUAL',
  SICK = 'SICK',
  ANNUAL = 'ANNUAL',
  MATERNITY = 'MATERNITY',
  PATERNITY = 'PATERNITY',
  BEREAVEMENT = 'BEREAVEMENT',
  UNPAID = 'UNPAID',
  COMPENSATORY = 'COMPENSATORY',
  STUDY = 'STUDY',
  MARRIAGE = 'MARRIAGE',
}

export enum LeaveApplicationStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
  WITHDRAWN = 'WITHDRAWN',
}

export enum LeaveTypeStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export interface LeaveType {
  id: string;
  code: LeaveTypeCode;
  name: string;
  description: string;
  defaultDays: number;
  maxDays: number;
  carryForward: boolean;
  maxCarryForwardDays?: number;
  isPaid: boolean;
  requiresApproval: boolean;
  requiresDocumentation: boolean;
  applicableGender?: 'MALE' | 'FEMALE' | 'ALL';
  minServiceDays?: number;
  color: string;
  status: LeaveTypeStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface LeaveApplication {
  id: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  departmentId?: string;
  departmentName?: string;
  leaveTypeId: string;
  leaveTypeName?: string;
  leaveTypeCode?: LeaveTypeCode;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  reason: string;
  attachmentUrl?: string;
  status: LeaveApplicationStatus;
  appliedAt: Date;
  approvedBy?: string;
  approverName?: string;
  approvedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LeaveBalance {
  id: string;
  employeeId: string;
  employeeName?: string;
  leaveTypeId: string;
  leaveTypeName?: string;
  leaveTypeCode?: LeaveTypeCode;
  year: number;
  entitledDays: number;
  usedDays: number;
  pendingDays: number;
  balanceDays: number;
  carryForwardDays: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApplyLeaveDto {
  employeeId: string;
  leaveTypeId: string;
  startDate: Date | string;
  endDate: Date | string;
  reason: string;
  attachmentUrl?: string;
}

export interface LeaveApplicationFilters {
  employeeId?: string;
  departmentId?: string;
  leaveTypeId?: string;
  status?: LeaveApplicationStatus;
  startDate?: Date | string;
  endDate?: Date | string;
  page?: number;
  limit?: number;
}

const generateLeaveBalances = (): LeaveBalance[] => {
  const employees = [
    { id: 'emp-001', name: 'Rajesh Kumar' },
    { id: 'emp-002', name: 'Priya Sharma' },
    { id: 'emp-003', name: 'Amit Patel' },
    { id: 'emp-004', name: 'Sneha Reddy' },
    { id: 'emp-005', name: 'Mohammed Khan' },
    { id: 'emp-006', name: 'Vikram Singh' },
    { id: 'emp-007', name: 'Anita Desai' },
    { id: 'emp-008', name: 'Deepak Verma' },
    { id: 'emp-009', name: 'Sanjay Gupta' },
    { id: 'emp-010', name: 'Kavita Nair' },
  ];

  const balances: LeaveBalance[] = [];
  const year = new Date().getFullYear();

  for (const emp of employees) {
    // Common leave types for all employees
    const commonLeaveTypes = [
      { id: 'lt-001', name: 'Casual Leave', code: LeaveTypeCode.CASUAL, entitled: 12 },
      { id: 'lt-002', name: 'Sick Leave', code: LeaveTypeCode.SICK, entitled: 10 },
      { id: 'lt-003', name: 'Annual Leave', code: LeaveTypeCode.ANNUAL, entitled: 21 },
    ];

    for (const lt of commonLeaveTypes) {
      const used = Math.floor(Math.random() * (lt.entitled * 0.5));
      const pending = Math.floor(Math.random() * 2);
      const carryForward = lt.code === LeaveTypeCode.ANNUAL ? Math.floor(Math.random() * 5) : 0;

      balances.push({
        id: `lb-${emp.id}-${lt.id}`,
        employeeId: emp.id,
        employeeName: emp.name,
        leaveTypeId: lt.id,
        leaveTypeName: lt.name,
        leaveTypeCode: lt.code,
        year,
        entitledDays: lt.entitled,
        usedDays: used,
        pendingDays: pending,
        balanceDays: lt.entitled + carryForward - used - pending,
        carryForwardDays: carryForward,
        createdAt: new Date(`${year}-01-01`),
        updatedAt: new Date(),
      });
    }
  }

  return balances;
};

// ============================================================================
// Leave Service Class
// ============================================================================

export class LeaveService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    // Through apiClient so the session cookie goes with every call.
    try {
      const res = await apiClient.request<T>({
        url: endpoint,
        method: (options?.method as any) ?? 'GET',
        data: typeof options?.body === 'string' ? JSON.parse(options.body) : undefined,
        headers: options?.headers as Record<string, string> | undefined,
      });
      return res.data;
    } catch (err: any) {
      const d = err?.response?.data;
      const msg = Array.isArray(d?.message) ? d.message.join('; ') : d?.message;
      throw new Error(msg || err?.message || 'Request failed');
    }
  }

  /**
   * Get all leave types (raw ORM shape) with company header.
   */
  static async getAllLeaveTypesRaw(): Promise<any[]> {
    return this.request<any[]>('/hr/leave-types', {
      headers: {},
    });
  }

  /**
   * Get all leave applications (raw ORM shape) with company header.
   * Backend returns [] when unseeded.
   */
  static async getAllLeaveApplicationsRaw(): Promise<any[]> {
    return this.request<any[]>('/hr/leave-applications', {
      headers: {},
    });
  }

  /**
   * Get all leave types
   */
  static async createLeaveType(data: Record<string, any>): Promise<any> {
    return this.request<any>('/hr/leave-types', { method: 'POST', headers: {}, body: JSON.stringify(data) });
  }

  static async updateLeaveType(id: string, data: Record<string, any>): Promise<any> {
    return this.request<any>(`/hr/leave-types/${id}`, { method: 'PUT', headers: {}, body: JSON.stringify(data) });
  }

  static async getLeaveTypes(): Promise<LeaveType[]> {
    return this.request<LeaveType[]>('/hr/leave-types');
  }

  /**
   * Get leave type by ID
   */
  static async getLeaveTypeById(id: string): Promise<LeaveType> {
    return this.request<LeaveType>(`/hr/leave-types/${id}`);
  }

  /**
   * Get leave applications with filters
   */
  static async getLeaveApplications(
    filters?: LeaveApplicationFilters
  ): Promise<LeaveApplication[]> {

    const queryParams = new URLSearchParams();
    if (filters?.employeeId) queryParams.set('employeeId', filters.employeeId);
    if (filters?.departmentId) queryParams.set('departmentId', filters.departmentId);
    if (filters?.leaveTypeId) queryParams.set('leaveTypeId', filters.leaveTypeId);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.startDate) queryParams.set('startDate', new Date(filters.startDate).toISOString());
    if (filters?.endDate) queryParams.set('endDate', new Date(filters.endDate).toISOString());
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<LeaveApplication[]>(`/hr/leave-applications?${queryParams.toString()}`);
  }

  /**
   * Get leave application by ID
   */
  static async getLeaveApplicationById(id: string): Promise<LeaveApplication> {
    return this.request<LeaveApplication>(`/hr/leave-applications/${id}`);
  }

  /**
   * Update an existing leave application (PUT /hr/leave-applications/:id)
   */
  static async updateLeaveApplication(
    id: string,
    data: Partial<ApplyLeaveDto> & Record<string, any>
  ): Promise<LeaveApplication> {
    return this.request<LeaveApplication>(`/hr/leave-applications/${id}`, {
      method: 'PUT',
      body: JSON.stringify(toLeaveBody(data)),
    });
  }

  /**
   * Delete a leave application (DELETE /hr/leave-applications/:id)
   */
  static async deleteLeaveApplication(id: string): Promise<void> {
    await this.request<void>(`/hr/leave-applications/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Apply for leave
   */
  static async applyLeave(data: ApplyLeaveDto): Promise<LeaveApplication> {
    return this.request<LeaveApplication>('/hr/leave-applications', {
      method: 'POST',
      body: JSON.stringify(toLeaveBody({ submit: true, ...data })),
    });
  }

  /** Save an application as a draft without submitting it. */
  static async saveLeaveDraft(data: ApplyLeaveDto & Record<string, any>): Promise<LeaveApplication> {
    return this.request<LeaveApplication>('/hr/leave-applications', {
      method: 'POST',
      body: JSON.stringify(toLeaveBody({ ...data, submit: false })),
    });
  }

  /** Submit a draft or rejected application; the days are held against the balance. */
  static async submitLeave(id: string): Promise<LeaveApplication> {
    return this.request<LeaveApplication>(`/hr/leave-applications/${id}/submit`, { method: 'POST', body: '{}' });
  }

  /**
   * Approve leave application
   */
  static async approveLeave(
    id: string,
    approverId?: string
  ): Promise<LeaveApplication> {
    void approverId; // the approver is the signed-in user
    return this.request<LeaveApplication>(`/hr/leave-applications/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  /**
   * Reject leave application
   */
  static async rejectLeave(
    id: string,
    rejectionReason: string,
    approverId?: string
  ): Promise<LeaveApplication> {
    return this.request<LeaveApplication>(`/hr/leave-applications/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason: rejectionReason }),
    });
  }

  /**
   * Cancel/withdraw leave application
   */
  static async withdrawLeave(id: string, reason?: string): Promise<LeaveApplication> {
    return this.request<LeaveApplication>(`/hr/leave-applications/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify(reason ? { reason } : {}),
    });
  }

  /**
   * Get all leave balances (raw ORM shape) with company header.
   * Backend returns [] when unseeded.
   */
  static async getAllLeaveBalances(): Promise<any[]> {
    return this.request<any[]>('/hr/leave-balances', {
      headers: {},
    });
  }

  /**
   * Get leave balance for an employee
   */
  static async getLeaveBalance(employeeId: string): Promise<LeaveBalance[]> {
    return this.request<LeaveBalance[]>(`/hr/leave-balances/employee/${employeeId}`);
  }

  /**
   * Get leave balance for a specific leave type
   */
  static async getLeaveBalanceByType(
    employeeId: string,
    leaveTypeId: string
  ): Promise<LeaveBalance | null> {
    return this.request<LeaveBalance | null>(
      `/hr/leave-balances/employee/${employeeId}/type/${leaveTypeId}`
    );
  }

  /**
   * Get pending leave applications count
   */
  static async getPendingCount(): Promise<number> {
    const response = await this.request<{ count: number }>('/hr/leave-applications/pending/count');
    return response.count;
  }

  /**
   * Get leave statistics
   */
  static async getStatistics(): Promise<{
    totalApplications: number;
    pendingApplications: number;
    approvedApplications: number;
    rejectedApplications: number;
    applicationsByType: Record<string, number>;
    applicationsByDepartment: Record<string, number>;
  }> {

    return this.request<{
      totalApplications: number;
      pendingApplications: number;
      approvedApplications: number;
      rejectedApplications: number;
      applicationsByType: Record<string, number>;
      applicationsByDepartment: Record<string, number>;
    }>('/hr/leave/statistics');
  }

  // ==========================================================================
  // Leave encashment (backed by /hr/leave-encashments)
  // ==========================================================================
  static async getEncashments(status?: string): Promise<any[]> {
    const q = status ? `?companyId=default-company-id&status=${status}` : '?companyId=default-company-id';
    return this.request<any[]>(`/hr/leave-encashments${q}`);
  }

  static async getEncashmentById(id: string): Promise<any> {
    return this.request<any>(`/hr/leave-encashments/${id}`);
  }

  static async createEncashment(data: Record<string, any>): Promise<any> {
    return this.request<any>('/hr/leave-encashments', {
      method: 'POST',
      body: JSON.stringify({ companyId: 'default-company-id', ...data }),
    });
  }

  static async updateEncashment(id: string, data: Record<string, any>): Promise<any> {
    return this.request<any>(`/hr/leave-encashments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }
}

// Export singleton instance
export const leaveService = LeaveService;
