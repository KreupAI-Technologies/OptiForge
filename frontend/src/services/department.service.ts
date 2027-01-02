/**
 * Department Service
 * Handles all department-related API operations for the HR module
 */

import { sessionFetch, responseError } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

/** Values stored by the backend (hr_departments.status). */
export enum DepartmentStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
}

/** Screen DTO to the department API body: costCenter -> costCenterName, budget kept in metadata. */
export function toDepartmentApi(data: Record<string, any>): Record<string, unknown> {
  const { budget, costCenter, metadata, ...rest } = data;
  const body: Record<string, unknown> = { ...rest };
  if (rest.status !== undefined) {
    body.status = String(rest.status).toLowerCase() === 'inactive' ? DepartmentStatus.INACTIVE : DepartmentStatus.ACTIVE;
  }
  if (costCenter !== undefined) body.costCenterName = costCenter;
  if (metadata || (budget !== undefined && budget !== null))
    body.metadata = { ...metadata, ...(budget === undefined || budget === null ? {} : { budget: Number(budget) }) };
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  return body;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  description: string;
  headOfDepartmentId?: string;
  headOfDepartmentName?: string;
  parentDepartmentId?: string;
  parentDepartmentName?: string;
  location: string;
  costCenter?: string;
  budget?: number;
  employeeCount: number;
  status: DepartmentStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateDepartmentDto {
  code: string;
  name: string;
  description: string;
  headOfDepartmentId?: string;
  parentDepartmentId?: string;
  location: string;
  costCenter?: string;
  budget?: number;
  status?: DepartmentStatus;
  headOfDepartmentName?: string;
  /** Fields of the department form without a column of their own. */
  metadata?: Record<string, unknown>;
}

export interface UpdateDepartmentDto extends Partial<CreateDepartmentDto> { }

export interface DepartmentFilters {
  status?: DepartmentStatus;
  parentDepartmentId?: string;
  search?: string;
}

// ============================================================================
// Department Service Class
// ============================================================================

export class DepartmentService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw await responseError(response);
    }

    return response.json();
  }

  /**
   * Get all departments with optional filters
   */
  static async getAllDepartments(filters?: DepartmentFilters): Promise<Department[]> {

    const queryParams = new URLSearchParams();
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.parentDepartmentId) queryParams.set('parentDepartmentId', filters.parentDepartmentId);
    if (filters?.search) queryParams.set('search', filters.search);

    return this.request<Department[]>(`/common-masters/departments?${queryParams.toString()}`);
  }

  /**
   * Get department by ID
   */
  static async getDepartmentById(id: string): Promise<Department> {
    return this.request<Department>(`/hr/departments/${id}`);
  }

  /**
   * Create a new department
   */
  static async createDepartment(data: CreateDepartmentDto): Promise<Department> {
    return this.request<Department>('/hr/departments', {
      method: 'POST',
      body: JSON.stringify(toDepartmentApi(data)),
    });
  }

  /**
   * Update an existing department
   */
  static async updateDepartment(id: string, data: UpdateDepartmentDto): Promise<Department> {
    return this.request<Department>(`/hr/departments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(toDepartmentApi(data)),
    });
  }

  /**
   * Delete a department
   */
  static async deleteDepartment(id: string): Promise<void> {
    await this.request<void>(`/hr/departments/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get department hierarchy (tree structure)
   */
  static async getDepartmentHierarchy(): Promise<Department[]> {
    return this.request<Department[]>('/hr/departments/hierarchy');
  }

  /**
   * Get department statistics
   */
  static async getStatistics(): Promise<{
    totalDepartments: number;
    activeDepartments: number;
    totalBudget: number;
    totalEmployees: number;
    departmentsByStatus: Record<string, number>;
  }> {

    return this.request<{
      totalDepartments: number;
      activeDepartments: number;
      totalBudget: number;
      totalEmployees: number;
      departmentsByStatus: Record<string, number>;
    }>('/hr/departments/statistics');
  }
}

// Export singleton instance
export const departmentService = DepartmentService;
