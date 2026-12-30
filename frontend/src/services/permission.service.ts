/**
 * Permission Service
 * Handles all permission-related API operations for the IT Admin module
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export type PermissionAction = 'create' | 'read' | 'update' | 'delete' | 'approve' | 'export';
export type PermissionStatus = 'active' | 'inactive' | 'deprecated';
export type PermissionModule =
  | 'IT Admin'
  | 'HR'
  | 'Production'
  | 'Sales'
  | 'Finance'
  | 'Inventory'
  | 'Procurement'
  | 'Quality'
  | 'CRM'
  | 'Workflow'
  | 'After-Sales'
  | 'Reports';

export interface Permission {
  id: string;
  code: string;
  name: string;
  description: string;
  module: PermissionModule;
  actions: PermissionAction[];
  status: PermissionStatus;
  isSystemPermission: boolean;
  dependsOn?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePermissionDto {
  code: string;
  name: string;
  description: string;
  module: PermissionModule;
  actions: PermissionAction[];
  dependsOn?: string[];
}

export interface UpdatePermissionDto extends Partial<CreatePermissionDto> {
  status?: PermissionStatus;
}

export interface PermissionFilters {
  module?: PermissionModule;
  status?: PermissionStatus;
  action?: PermissionAction;
  search?: string;
  page?: number;
  limit?: number;
}

// ============================================================================
// Permission Service Class
// ============================================================================

export class PermissionService {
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
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get all permissions with optional filters
   */
  static async getAllPermissions(filters?: PermissionFilters): Promise<Permission[]> {

    const queryParams = new URLSearchParams();
    if (filters?.module) queryParams.set('module', filters.module);
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.action) queryParams.set('action', filters.action);
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<Permission[]>(`/it-admin/permissions?${queryParams.toString()}`);
  }

  /**
   * Get permission by ID
   */
  static async getPermissionById(id: string): Promise<Permission> {
    return this.request<Permission>(`/it-admin/permissions/${id}`);
  }

  /**
   * Get permissions by module
   */
  static async getPermissionsByModule(): Promise<Record<PermissionModule, Permission[]>> {

    return this.request<Record<PermissionModule, Permission[]>>('/it-admin/permissions/by-module');
  }

  /**
   * Create a new permission
   */
  static async createPermission(data: CreatePermissionDto): Promise<Permission> {
    return this.request<Permission>('/it-admin/permissions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing permission
   */
  static async updatePermission(id: string, data: UpdatePermissionDto): Promise<Permission> {
    return this.request<Permission>(`/it-admin/permissions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a permission
   */
  static async deletePermission(id: string): Promise<void> {
    await this.request<void>(`/it-admin/permissions/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get permission statistics
   */
  static async getStatistics(): Promise<{
    totalPermissions: number;
    activePermissions: number;
    systemPermissions: number;
    customPermissions: number;
    permissionsByModule: Record<string, number>;
  }> {

    return this.request<{
      totalPermissions: number;
      activePermissions: number;
      systemPermissions: number;
      customPermissions: number;
      permissionsByModule: Record<string, number>;
    }>('/it-admin/permissions/statistics');
  }
}

// Export singleton instance
export const permissionService = PermissionService;
