/**
 * Salary Advance Service
 * Handles all salary advance-related API operations for the HR Payroll module
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export interface SalaryAdvance {
  id: string;
  advanceNumber: string;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  department?: string;
  requestDate: Date;
  requestedAmount: number;
  approvedAmount?: number;
  purpose?: string;
  repaymentMonths: number;
  monthlyDeduction?: number;
  disbursementDate?: Date;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Disbursed' | 'Repaying' | 'Closed';
  approvedBy?: string;
  approvedAt?: Date;
  rejectionReason?: string;
  paidAmount: number;
  balanceAmount?: number;
  remarks?: string;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
  recoveries?: AdvanceRecovery[];
}

export interface AdvanceRecovery {
  id: string;
  advanceId: string;
  installmentNumber: number;
  dueDate: Date;
  amount: number;
  paidAmount: number;
  balanceAfter: number;
  status: 'Pending' | 'Deducted' | 'Paid' | 'Waived';
  deductionDate?: Date;
  payslipId?: string;
  remarks?: string;
  companyId: string;
}

export interface AdvanceSummary {
  totalAdvances: number;
  activeAdvances: number;
  totalDisbursed: number;
  totalOutstanding: number;
  totalRecovered: number;
  byStatus: Record<string, { count: number; totalAmount: number }>;
}

export interface CreateSalaryAdvanceDto {
  employeeId: string;
  requestedAmount: number;
  purpose?: string;
  repaymentMonths?: number;
  remarks?: string;
  companyId: string;
}

// ============================================================================
// Advance Service Class
// ============================================================================

export class AdvanceService {
  private static async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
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

  // ============================================================================
  // Salary Advances
  // ============================================================================

  static async getAdvances(companyId: string, filters?: {
    employeeId?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: SalaryAdvance[]; total: number }> {

    const params = new URLSearchParams({ companyId });
    if (filters?.employeeId) params.set('employeeId', filters.employeeId);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.fromDate) params.set('fromDate', filters.fromDate);
    if (filters?.toDate) params.set('toDate', filters.toDate);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));

    return this.request<{ data: SalaryAdvance[]; total: number }>(
      `/hr/advances?${params.toString()}`
    );
  }

  static async getAdvanceById(id: string): Promise<SalaryAdvance> {
    return this.request<SalaryAdvance>(`/hr/advances/${id}`);
  }

  static async createAdvance(dto: CreateSalaryAdvanceDto): Promise<SalaryAdvance> {
    return this.request<SalaryAdvance>('/hr/advances', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  static async approveAdvance(id: string, approvedBy: string, approvedAmount?: number): Promise<SalaryAdvance> {
    return this.request<SalaryAdvance>(`/hr/advances/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approvedBy, approvedAmount }),
    });
  }

  static async rejectAdvance(id: string, rejectionReason: string): Promise<SalaryAdvance> {
    return this.request<SalaryAdvance>(`/hr/advances/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejectionReason }),
    });
  }

  static async disburseAdvance(id: string): Promise<SalaryAdvance> {
    return this.request<SalaryAdvance>(`/hr/advances/${id}/disburse`, {
      method: 'POST',
    });
  }

  // ============================================================================
  // Advance Reports
  // ============================================================================

  static async getAdvanceSummary(companyId: string): Promise<AdvanceSummary> {

    return this.request<AdvanceSummary>(`/hr/advances/summary/all?companyId=${companyId}`);
  }

  static async getPendingRecoveries(companyId: string, month: number, year: number): Promise<AdvanceRecovery[]> {
    return this.request<AdvanceRecovery[]>(
      `/hr/advances/pending-recoveries?companyId=${companyId}&month=${month}&year=${year}`
    );
  }

  // ============================================================================
  // Statistics
  // ============================================================================

  static async getStatistics(companyId: string): Promise<{
    totalRequests: number;
    pendingRequests: number;
    activeAdvances: number;
    totalDisbursed: number;
    totalRecovered: number;
    averageAdvanceAmount: number;
  }> {

    return this.request<{
      totalRequests: number;
      pendingRequests: number;
      activeAdvances: number;
      totalDisbursed: number;
      totalRecovered: number;
      averageAdvanceAmount: number;
    }>(`/hr/advances/statistics?companyId=${companyId}`);
  }
}

export const advanceService = AdvanceService;
