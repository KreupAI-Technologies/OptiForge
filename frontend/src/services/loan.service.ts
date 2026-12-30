/**
 * Loan Service
 * Handles all employee loan-related API operations for the HR Payroll module
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export interface LoanType {
  id: string;
  code: string;
  name: string;
  description?: string;
  maxAmount?: number;
  maxTenureMonths?: number;
  interestType: 'None' | 'Simple' | 'Compound';
  defaultInterestRate: number;
  processingFeePercent: number;
  minServiceMonths: number;
  maxLoanMultiplier?: number;
  requiresGuarantor: boolean;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface EmployeeLoan {
  id: string;
  loanNumber: string;
  loanTypeId: string;
  loanType?: LoanType;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  department?: string;
  requestDate: Date;
  requestedAmount: number;
  approvedAmount?: number;
  interestRate: number;
  tenureMonths: number;
  emiAmount?: number;
  processingFee: number;
  totalRepayable?: number;
  disbursementDate?: Date;
  repaymentStartDate?: Date;
  repaymentEndDate?: Date;
  outstandingBalance?: number;
  paidEMIs: number;
  remainingEMIs?: number;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Disbursed' | 'Active' | 'Closed' | 'Defaulted';
  approvedBy?: string;
  approvedAt?: Date;
  rejectionReason?: string;
  guarantorId?: string;
  remarks?: string;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
  repayments?: LoanRepayment[];
}

export interface LoanRepayment {
  id: string;
  loanId: string;
  emiNumber: number;
  dueDate: Date;
  principalAmount: number;
  interestAmount: number;
  emiAmount: number;
  paidAmount: number;
  balanceAfterEMI: number;
  status: 'Pending' | 'Deducted' | 'Paid' | 'Skipped' | 'Waived';
  deductionDate?: Date;
  payslipId?: string;
  paymentMode?: string;
  remarks?: string;
  companyId: string;
}

export interface LoanSummary {
  totalLoans: number;
  activeLoans: number;
  totalDisbursed: number;
  totalOutstanding: number;
  totalRecovered: number;
  byStatus: Record<string, { count: number; totalAmount: number }>;
  byType: Record<string, { count: number; totalAmount: number; outstanding: number }>;
}

export interface CreateLoanTypeDto {
  code: string;
  name: string;
  description?: string;
  maxAmount?: number;
  maxTenureMonths?: number;
  interestType: string;
  defaultInterestRate?: number;
  processingFeePercent?: number;
  minServiceMonths?: number;
  maxLoanMultiplier?: number;
  requiresGuarantor?: boolean;
  companyId: string;
}

export interface CreateEmployeeLoanDto {
  loanTypeId: string;
  employeeId: string;
  requestedAmount: number;
  interestRate?: number;
  tenureMonths: number;
  guarantorId?: string;
  remarks?: string;
  companyId: string;
}

// ============================================================================
// Loan Service Class
// ============================================================================

export class LoanService {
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
  // Loan Types
  // ============================================================================

  static async getLoanTypes(companyId: string, filters?: {
    isActive?: boolean;
    search?: string;
  }): Promise<LoanType[]> {

    const params = new URLSearchParams({ companyId });
    if (filters?.isActive !== undefined) params.set('isActive', String(filters.isActive));
    if (filters?.search) params.set('search', filters.search);

    return this.request<LoanType[]>(`/hr/loans/types?${params.toString()}`);
  }

  static async createLoanType(dto: CreateLoanTypeDto): Promise<LoanType> {
    return this.request<LoanType>('/hr/loans/types', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  // ============================================================================
  // Employee Loans
  // ============================================================================

  static async getLoans(companyId: string, filters?: {
    employeeId?: string;
    loanTypeId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: EmployeeLoan[]; total: number }> {

    const params = new URLSearchParams({ companyId });
    if (filters?.employeeId) params.set('employeeId', filters.employeeId);
    if (filters?.loanTypeId) params.set('loanTypeId', filters.loanTypeId);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));

    return this.request<{ data: EmployeeLoan[]; total: number }>(
      `/hr/loans?${params.toString()}`
    );
  }

  static async getLoanById(id: string): Promise<EmployeeLoan> {
    return this.request<EmployeeLoan>(`/hr/loans/${id}`);
  }

  static async createLoan(dto: CreateEmployeeLoanDto): Promise<EmployeeLoan> {
    return this.request<EmployeeLoan>('/hr/loans', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  static async approveLoan(id: string, approvedBy: string, approvedAmount?: number): Promise<EmployeeLoan> {
    return this.request<EmployeeLoan>(`/hr/loans/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approvedBy, approvedAmount }),
    });
  }

  static async rejectLoan(id: string, rejectionReason: string): Promise<EmployeeLoan> {
    return this.request<EmployeeLoan>(`/hr/loans/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejectionReason }),
    });
  }

  static async disburseLoan(id: string): Promise<EmployeeLoan> {
    return this.request<EmployeeLoan>(`/hr/loans/${id}/disburse`, {
      method: 'POST',
    });
  }

  // ============================================================================
  // Loan Reports
  // ============================================================================

  static async getLoanSummary(companyId: string): Promise<LoanSummary> {

    return this.request<LoanSummary>(`/hr/loans/summary/all?companyId=${companyId}`);
  }

  static async getPendingEMIs(companyId: string, month: number, year: number): Promise<LoanRepayment[]> {
    return this.request<LoanRepayment[]>(
      `/hr/loans/pending-emis?companyId=${companyId}&month=${month}&year=${year}`
    );
  }
}

export const loanService = LoanService;
