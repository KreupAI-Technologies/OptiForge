// IT-Admin Role Management Service
// Handles role CRUD operations and permission management

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Types & Interfaces
// ============================================================================

/** Values stored by the backend (it_roles.status). */
export enum RoleStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
}

export interface Permission {
  id: string;
  code: string;
  name: string;
  description: string;
  module: string;
  actions: string[];
}

export interface Role {
  id: string;
  code: string;
  name: string;
  description: string;
  level: number;
  permissions: Permission[];
  userCount: number;
  isSystemRole: boolean;
  status: RoleStatus;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
}

export interface CreateRoleDto {
  code: string;
  name: string;
  description: string;
  level?: number;
  permissionIds: string[];
}

export interface UpdateRoleDto {
  name?: string;
  description?: string;
  level?: number;
  permissionIds?: string[];
  status?: RoleStatus;
}

// ============================================================================
// Service Class
// ============================================================================

export class RoleService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      // Auth is carried by the HttpOnly `access_token` cookie set on login.
      // `credentials: 'include'` attaches it so JwtAuthGuard-protected
      // it-admin endpoints receive the token.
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
   * Get all roles
   */
  static async getAllRoles(): Promise<Role[]> {

    return this.request<Role[]>('/it-admin/roles');
  }

  /**
   * Get a single role by ID
   */
  static async getRoleById(id: string): Promise<Role> {

    return this.request<Role>(`/it-admin/roles/${id}`);
  }

  /**
   * Create a new role
   */
  static async createRole(data: CreateRoleDto): Promise<Role> {

    return this.request<Role>('/it-admin/roles', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing role
   */
  static async updateRole(id: string, data: UpdateRoleDto): Promise<Role> {

    return this.request<Role>(`/it-admin/roles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a role
   */
  static async deleteRole(id: string): Promise<void> {

    await this.request<void>(`/it-admin/roles/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get all available permissions
   */
  static async getAllPermissions(): Promise<Permission[]> {

    return this.request<Permission[]>('/it-admin/permissions');
  }

  /**
   * Get permissions grouped by module
   */
  static async getPermissionsByModule(): Promise<Record<string, Permission[]>> {

    return this.request<Record<string, Permission[]>>('/it-admin/permissions/by-module');
  }

  /**
   * Get role statistics
   */
  static async getRoleStatistics(): Promise<{
    totalRoles: number;
    activeRoles: number;
    systemRoles: number;
    customRoles: number;
    totalAssignments: number;
  }> {

    return this.request<{
      totalRoles: number;
      activeRoles: number;
      systemRoles: number;
      customRoles: number;
      totalAssignments: number;
    }>('/it-admin/roles/statistics');
  }
}

// Export singleton instance
export const roleService = RoleService;
