/**
 * Bonus Service
 * Handles all bonus-related API operations for the HR Payroll module
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export interface BonusType {
  id: string;
  code: string;
  name: string;
  description?: string;
  calculationType: 'Fixed' | 'PercentageOfBasic' | 'PercentageOfGross' | 'PercentageOfCTC' | 'Custom';
  defaultPercent?: number;
  defaultAmount?: number;
  frequency: 'Annual' | 'Quarterly' | 'Monthly' | 'OneTime';
  taxable: boolean;
  isStatutory: boolean;
  minDaysWorked?: number;
  isActive: boolean;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BonusCalculation {
  id: string;
  bonusTypeId: string;
  bonusType?: BonusType;
  employeeId: string;
  employeeName?: string;
  employeeCode?: string;
  department?: string;
  financialYear: string;
  period?: string;
  eligibleDays: number;
  bonusableAmount: number;
  calculatedAmount: number;
  adjustments: number;
  finalAmount: number;
  taxDeducted: number;
  netAmount: number;
  status: 'Draft' | 'Approved' | 'Paid' | 'Cancelled';
  approvedBy?: string;
  approvedAt?: Date;
  paidOn?: Date;
  payslipId?: string;
  remarks?: string;
  companyId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface BonusSummary {
  financialYear: string;
  totalEmployees: number;
  totalCalculations: number;
  totalAmount: number;
  totalPaid: number;
  totalPending: number;
  byType: Record<string, { count: number; totalAmount: number; paidAmount: number }>;
}

export interface CreateBonusTypeDto {
  code: string;
  name: string;
  description?: string;
  calculationType: string;
  defaultPercent?: number;
  defaultAmount?: number;
  frequency: string;
  taxable?: boolean;
  isStatutory?: boolean;
  minDaysWorked?: number;
  companyId: string;
}

export interface CreateBonusCalculationDto {
  bonusTypeId: string;
  employeeId: string;
  financialYear: string;
  period?: string;
  eligibleDays: number;
  bonusableAmount: number;
  calculatedAmount?: number;
  adjustments?: number;
  taxDeducted?: number;
  remarks?: string;
  companyId: string;
}

// ============================================================================
// Bonus Service Class
// ============================================================================

export class BonusService {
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
  // Bonus Types
  // ============================================================================

  static async getBonusTypes(companyId: string, filters?: {
    isActive?: boolean;
    frequency?: string;
    search?: string;
  }): Promise<BonusType[]> {

    const params = new URLSearchParams({ companyId });
    if (filters?.isActive !== undefined) params.set('isActive', String(filters.isActive));
    if (filters?.frequency) params.set('frequency', filters.frequency);
    if (filters?.search) params.set('search', filters.search);

    return this.request<BonusType[]>(`/hr/bonus/types?${params.toString()}`);
  }

  static async getBonusTypeById(id: string): Promise<BonusType> {
    return this.request<BonusType>(`/hr/bonus/types/${id}`);
  }

  static async createBonusType(dto: CreateBonusTypeDto): Promise<BonusType> {
    return this.request<BonusType>('/hr/bonus/types', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  static async updateBonusType(id: string, dto: Partial<CreateBonusTypeDto>): Promise<BonusType> {
    return this.request<BonusType>(`/hr/bonus/types/${id}`, {
      method: 'PUT',
      body: JSON.stringify(dto),
    });
  }

  static async deleteBonusType(id: string): Promise<void> {
    await this.request<void>(`/hr/bonus/types/${id}`, { method: 'DELETE' });
  }

  // ============================================================================
  // Bonus Calculations
  // ============================================================================

  static async getBonusCalculations(companyId: string, filters?: {
    employeeId?: string;
    bonusTypeId?: string;
    financialYear?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: BonusCalculation[]; total: number }> {

    const params = new URLSearchParams({ companyId });
    if (filters?.employeeId) params.set('employeeId', filters.employeeId);
    if (filters?.bonusTypeId) params.set('bonusTypeId', filters.bonusTypeId);
    if (filters?.financialYear) params.set('financialYear', filters.financialYear);
    if (filters?.status) params.set('status', filters.status);
    if (filters?.page) params.set('page', String(filters.page));
    if (filters?.limit) params.set('limit', String(filters.limit));

    return this.request<{ data: BonusCalculation[]; total: number }>(
      `/hr/bonus/calculations?${params.toString()}`
    );
  }

  static async createBonusCalculation(dto: CreateBonusCalculationDto): Promise<BonusCalculation> {
    return this.request<BonusCalculation>('/hr/bonus/calculations', {
      method: 'POST',
      body: JSON.stringify(dto),
    });
  }

  static async approveBonusCalculation(id: string, approvedBy: string): Promise<BonusCalculation> {
    return this.request<BonusCalculation>(`/hr/bonus/calculations/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approvedBy }),
    });
  }

  static async markBonusPaid(id: string): Promise<BonusCalculation> {
    return this.request<BonusCalculation>(`/hr/bonus/calculations/${id}/mark-paid`, {
      method: 'POST',
    });
  }

  // ============================================================================
  // Bonus Reports
  // ============================================================================

  static async getBonusSummary(companyId: string, financialYear: string): Promise<BonusSummary> {

    return this.request<BonusSummary>(
      `/hr/bonus/summary?companyId=${companyId}&financialYear=${financialYear}`
    );
  }
}

export const bonusService = BonusService;
