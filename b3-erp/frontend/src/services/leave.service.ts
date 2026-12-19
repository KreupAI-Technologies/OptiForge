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

/** Values the backend stores (hr_leave_applications.status). */
export enum LeaveApplicationStatus {
  DRAFT = 'Draft',
  SUBMITTED = 'Submitted',
  APPROVED = 'Approved',
  REJECTED = 'Rejected',
  CANCELLED = 'Cancelled',
  ON_HOLD = 'On Hold',
}

/** Lower-case status for screens: Submitted/On Hold read as 'pending'. */
export function leaveStatusKey(status: unknown): 'draft' | 'pending' | 'approved' | 'rejected' | 'cancelled' {
  const s = String(status ?? '').trim().toLowerCase();
  if (s === 'draft') return 'draft';
  if (s === 'approved') return 'approved';
  if (s === 'rejected') return 'rejected';
  if (s === 'cancelled' || s === 'withdrawn') return 'cancelled';
  return 'pending';
}

/** Seeded leave-type codes (leave-type-seeder) to the typed codes. */
const LEAVE_CODE_ALIASES: Record<string, string> = {
  CL: 'CASUAL',
  SL: 'SICK',
  EL: 'ANNUAL',
  ML: 'MATERNITY',
  PL: 'PATERNITY',
  LWP: 'UNPAID',
  COMP: 'COMPENSATORY',
  BL: 'BEREAVEMENT',
};

/** Awaiting a decision (submitted or on hold). */
export const isLeaveAwaitingDecision = (status: unknown) =>
  status === LeaveApplicationStatus.SUBMITTED || status === LeaveApplicationStatus.ON_HOLD;

/**
 * Adds the typed LeaveApplication fields to an API row (fromDate -> startDate,
 * joined employee/leave-type names, final approver). The raw fields stay.
 */
export function toLeaveApplication(raw: any): LeaveApplication & Record<string, any> {
  const emp = raw?.employee ?? {};
  const name = emp.fullName || [emp.firstName, emp.lastName].filter(Boolean).join(' ') || undefined;
  const rawCode = String(raw?.leaveType?.code ?? '').toUpperCase();
  const code = LEAVE_CODE_ALIASES[rawCode] ?? rawCode;
  return {
    ...raw,
    employeeName: raw?.employeeName ?? name,
    employeeCode: raw?.employeeCode ?? emp.employeeCode,
    departmentId: raw?.departmentId ?? emp.departmentId,
    departmentName: raw?.departmentName ?? emp.department?.name,
    leaveTypeName: raw?.leaveTypeName ?? raw?.leaveType?.name,
    leaveTypeCode: (Object.values(LeaveTypeCode) as string[]).includes(code) ? (code as LeaveTypeCode) : undefined,
    startDate: raw?.startDate ?? raw?.fromDate,
    endDate: raw?.endDate ?? raw?.toDate,
    totalDays: Number(raw?.totalDays ?? 0),
    appliedAt: raw?.appliedAt ?? raw?.applicationDate ?? raw?.createdAt,
    approverName: raw?.approverName ?? raw?.finalApproverName ?? undefined,
    approvedBy: raw?.approvedBy ?? raw?.finalApproverId ?? undefined,
    approvedAt: raw?.approvedAt ?? raw?.finalApprovalDate ?? undefined,
  };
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

    const rows = await this.request<any[]>(`/hr/leave-applications?${queryParams.toString()}`);
    return (Array.isArray(rows) ? rows : []).map(toLeaveApplication);
  }

  /**
   * Get leave application by ID
   */
  static async getLeaveApplicationById(id: string): Promise<LeaveApplication> {
    return toLeaveApplication(await this.request<any>(`/hr/leave-applications/${id}`));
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
   * Get leave statistics
   */
  /** Counts over the company's leave applications (there is no statistics endpoint). */
  static async getStatistics(): Promise<{
    totalApplications: number;
    pendingApplications: number;
    approvedApplications: number;
    rejectedApplications: number;
    applicationsByType: Record<string, number>;
    applicationsByDepartment: Record<string, number>;
  }> {
    const apps = await this.getLeaveApplications();
    const byType: Record<string, number> = {};
    const byDepartment: Record<string, number> = {};
    for (const a of apps) {
      const t = a.leaveTypeName || 'Other';
      byType[t] = (byType[t] ?? 0) + 1;
      const d = a.departmentName || 'No department';
      byDepartment[d] = (byDepartment[d] ?? 0) + 1;
    }
    return {
      totalApplications: apps.length,
      pendingApplications: apps.filter((a) => isLeaveAwaitingDecision(a.status)).length,
      approvedApplications: apps.filter((a) => a.status === LeaveApplicationStatus.APPROVED).length,
      rejectedApplications: apps.filter((a) => a.status === LeaveApplicationStatus.REJECTED).length,
      applicationsByType: byType,
      applicationsByDepartment: byDepartment,
    };
  }
}

// Export singleton instance
export const leaveService = LeaveService;
