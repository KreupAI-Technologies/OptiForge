/**
 * Employee Service
 * Handles all employee-related API operations for the HR module
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export enum EmployeeStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  ON_LEAVE = 'ON_LEAVE',
  TERMINATED = 'TERMINATED',
  PROBATION = 'PROBATION',
}

export enum EmploymentType {
  FULL_TIME = 'FULL_TIME',
  PART_TIME = 'PART_TIME',
  CONTRACT = 'CONTRACT',
  INTERN = 'INTERN',
  TEMPORARY = 'TEMPORARY',
}

export enum Gender {
  MALE = 'MALE',
  FEMALE = 'FEMALE',
  OTHER = 'OTHER',
  PREFER_NOT_TO_SAY = 'PREFER_NOT_TO_SAY',
}

export interface Employee {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: Date;
  gender: Gender;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  departmentId: string;
  departmentName?: string;
  designation: string;
  reportingManagerId?: string;
  reportingManagerName?: string;
  dateOfJoining: Date;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  salary: number;
  bankAccountNumber?: string;
  bankName?: string;
  ifscCode?: string;
  panNumber?: string;
  aadharNumber?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  profilePicture?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEmployeeDto {
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: Date | string;
  gender: Gender;
  address: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  departmentId: string;
  designation: string;
  reportingManagerId?: string;
  dateOfJoining: Date | string;
  employmentType: EmploymentType;
  status?: EmployeeStatus;
  salary: number;
  bankAccountNumber?: string;
  bankName?: string;
  ifscCode?: string;
  panNumber?: string;
  aadharNumber?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
}

export interface UpdateEmployeeDto extends Partial<CreateEmployeeDto> {}

export interface EmployeeFilters {
  departmentId?: string;
  status?: EmployeeStatus;
  employmentType?: EmploymentType;
  search?: string;
  page?: number;
  limit?: number;
}

// ============================================================================
// Employee Service Class
// ============================================================================

export class EmployeeService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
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

  /**
   * Get all employees (raw ORM shape) with company header.
   */
  static async getAllEmployeesRaw(): Promise<any[]> {
    return this.request<any[]>('/hr/employees', {
      headers: {},
    });
  }

  /**
   * Get all employees with optional filters
   */
  static async getAllEmployees(filters?: EmployeeFilters): Promise<Employee[]> {

    const queryParams = new URLSearchParams();
    if (filters?.departmentId) queryParams.set('departmentId', filters.departmentId);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.employmentType) queryParams.set('employmentType', filters.employmentType);
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<Employee[]>(`/hr/employees?${queryParams.toString()}`);
  }

  /**
   * Get employee by ID
   */
  static async getEmployeeById(id: string): Promise<Employee> {
    return this.request<Employee>(`/hr/employees/${id}`);
  }

  /**
   * Get count of active employees
   */
  static async getActiveCount(): Promise<number> {
    const response = await this.request<{ count: number }>('/hr/employees/active/count');
    return response.count;
  }

  /**
   * Get employees by department
   */
  static async getByDepartment(deptId: string): Promise<Employee[]> {
    return this.request<Employee[]>(`/hr/employees/department/${deptId}`);
  }

  /**
   * Create a new employee
   */
  static async createEmployee(data: CreateEmployeeDto): Promise<Employee> {
    return this.request<Employee>('/hr/employees', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing employee
   */
  static async updateEmployee(id: string, data: UpdateEmployeeDto): Promise<Employee> {
    return this.request<Employee>(`/hr/employees/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete an employee
   */
  static async deleteEmployee(id: string): Promise<void> {
    await this.request<void>(`/hr/employees/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get employee statistics
   */
  static async getStatistics(): Promise<{
    totalEmployees: number;
    activeEmployees: number;
    onLeaveEmployees: number;
    newHiresThisMonth: number;
    employeesByDepartment: Record<string, number>;
    employeesByStatus: Record<string, number>;
  }> {

    return this.request<{
      totalEmployees: number;
      activeEmployees: number;
      onLeaveEmployees: number;
      newHiresThisMonth: number;
      employeesByDepartment: Record<string, number>;
      employeesByStatus: Record<string, number>;
    }>('/hr/employees/statistics');
  }
}

// Export singleton instance
export const employeeService = EmployeeService;
