// IT-Admin Role Management Service
// Handles role CRUD operations and permission management

import { sessionFetch } from '@/lib/session';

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
  /** The permission's single action (view, create, edit, delete, approve, export). */
  action?: string;
  actions: string[];
}

/** Permission row from /it-admin/permissions. */
export function toPermission(raw: any): Permission {
  const action = raw?.action ? String(raw.action) : undefined;
  return {
    id: String(raw?.id ?? ''),
    code: String(raw?.code ?? ''),
    name: String(raw?.name ?? raw?.code ?? ''),
    description: String(raw?.description ?? ''),
    module: String(raw?.module ?? ''),
    action,
    actions: action ? [action] : Array.isArray(raw?.actions) ? raw.actions : [],
  };
}

/**
 * Role row from /it-admin/roles: the API calls the level hierarchyLevel and
 * holds permissions as rolePermissions[].permission.
 */
export function toRole(raw: any): Role {
  const granted: any[] = Array.isArray(raw?.rolePermissions)
    ? raw.rolePermissions.filter((rp: any) => rp?.isGranted !== false && rp?.permission)
    : [];
  return {
    ...raw,
    level: Number(raw?.hierarchyLevel ?? raw?.level ?? 0),
    permissions: granted.length ? granted.map((rp) => toPermission(rp.permission)) : Array.isArray(raw?.permissions) ? raw.permissions.map(toPermission) : [],
    userCount: Number(raw?.userCount ?? 0),
    isSystemRole: Boolean(raw?.isSystemRole),
    status: raw?.status === RoleStatus.INACTIVE ? RoleStatus.INACTIVE : RoleStatus.ACTIVE,
  };
}

/** Screen role fields -> CreateRoleDto / UpdateRoleDto keys. */
function toRoleApi(data: Partial<CreateRoleDto & UpdateRoleDto>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.code !== undefined) out.code = data.code;
  if (data.name !== undefined) out.name = data.name;
  if (data.description !== undefined) out.description = data.description;
  if (data.level !== undefined && data.level !== null) out.hierarchyLevel = Number(data.level) || undefined;
  if (data.permissionIds !== undefined) out.permissionIds = data.permissionIds;
  if (data.status !== undefined) out.status = data.status;
  if (data.applicableModules !== undefined) out.applicableModules = data.applicableModules;
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/** Role code from a name: uppercase letters, digits and underscores (the API's rule). */
export function roleCodeFrom(name: string): string {
  return name.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 50);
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
  status?: RoleStatus;
  applicableModules?: string[];
}

export interface UpdateRoleDto {
  name?: string;
  description?: string;
  level?: number;
  permissionIds?: string[];
  status?: RoleStatus;
  applicableModules?: string[];
}

// ============================================================================
// Service Class
// ============================================================================

export class RoleService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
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
      const body = await response.json().catch(() => null);
      const msg = Array.isArray(body?.message) ? body.message.join('; ') : body?.message;
      throw new Error(msg || `API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get all roles
   */
  static async getAllRoles(): Promise<Role[]> {

    const rows = await this.request<any>('/it-admin/roles');
    return (Array.isArray(rows) ? rows : rows?.data ?? []).map(toRole);
  }

  /**
   * Get a single role by ID
   */
  static async getRoleById(id: string): Promise<Role> {

    return toRole(await this.request<any>(`/it-admin/roles/${id}`));
  }

  /**
   * Create a new role
   */
  static async createRole(data: CreateRoleDto): Promise<Role> {

    return toRole(
      await this.request<any>('/it-admin/roles', {
        method: 'POST',
        body: JSON.stringify(toRoleApi(data)),
      }),
    );
  }

  /**
   * Update an existing role
   */
  static async updateRole(id: string, data: UpdateRoleDto): Promise<Role> {

    return toRole(
      await this.request<any>(`/it-admin/roles/${id}`, {
        method: 'PUT',
        body: JSON.stringify(toRoleApi(data)),
      }),
    );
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

    const rows = await this.request<any>('/it-admin/permissions');
    return (Array.isArray(rows) ? rows : rows?.data ?? []).map(toPermission);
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
