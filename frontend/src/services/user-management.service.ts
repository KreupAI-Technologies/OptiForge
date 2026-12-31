// IT-Admin User Management Service
// Handles user CRUD operations and password management

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Types & Interfaces
// ============================================================================

/** Values stored by the backend (it_users.status). */
export enum UserStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
  SUSPENDED = 'Suspended',
  LOCKED = 'Locked',
  PENDING = 'Pending Activation',
}

export enum UserRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  USER = 'user',
  VIEWER = 'viewer',
}

export interface User {
  /** First day at work, when the new-user form was given one. */
  joinDate?: string;
  id: string;
  employeeId: string;
  email: string;
  firstName: string;
  lastName: string;
  displayName: string;
  phone?: string;
  department: string;
  jobTitle: string;
  roleId: string;
  roleName: string;
  status: UserStatus;
  avatar?: string;
  lastLogin?: Date;
  passwordChangedAt?: Date;
  twoFactorEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
}

export interface CreateUserDto {
  joinDate?: string;
  /** Login name; defaults to the part of the email before @. */
  username?: string;
  /** HR employee id or employee code the login belongs to, when there is one. */
  employeeId?: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  department?: string;
  jobTitle?: string;
  roleId?: string;
  password: string;
  /** Ask for a new password at first login (default true). */
  mustChangePassword?: boolean;
}

/** Login name from an email: letters, digits, dots, underscores and hyphens (the API's rule). */
export function usernameFrom(email: string): string {
  return (email.split('@')[0] || '').replace(/[^A-Za-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 50);
}

/** CreateUserDto keys only; the API refuses unknown ones. */
export function toBackendCreate(data: CreateUserDto): Record<string, unknown> {
  const out: Record<string, unknown> = {
    username: data.username?.trim() || usernameFrom(data.email),
    email: data.email.trim(),
    password: data.password,
    firstName: data.firstName.trim(),
    lastName: data.lastName.trim(),
    phoneNumber: data.phone?.trim() || undefined,
    department: data.department?.trim() || undefined,
    designation: data.jobTitle?.trim() || undefined,
    employeeId: data.employeeId?.trim() || undefined,
    roleIds: data.roleId ? [data.roleId] : undefined,
    mustChangePassword: data.mustChangePassword ?? true,
    joinDate: data.joinDate || undefined,
  };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

export interface UpdateUserDto {
  firstName?: string;
  lastName?: string;
  phone?: string;
  department?: string;
  jobTitle?: string;
  roleId?: string;
  status?: UserStatus;
}

export interface ChangePasswordDto {
  currentPassword?: string;
  newPassword: string;
  confirmPassword: string;
  forceChangeOnNextLogin?: boolean;
}

export interface UserFilters {
  status?: UserStatus;
  roleId?: string;
  department?: string;
  search?: string;
}

// ============================================================================
// Service Class
// ============================================================================

// Backend (NestJS it-admin) user entity fields differ from the FE `User`
// shape: it uses phoneNumber/designation/twoFactorEnabled/lastLoginAt and a
// userRoles relation (no single roleId/roleName/jobTitle/phone). Normalize a
// raw entity into the FE `User` interface the pages consume.
function mapBackendUser(raw: any): User {
  const firstName = raw.firstName ?? '';
  const lastName = raw.lastName ?? '';
  const firstRole = Array.isArray(raw.userRoles) ? raw.userRoles[0] : undefined;
  const roleId = raw.roleId ?? firstRole?.roleId ?? firstRole?.role?.id ?? '';
  const roleName =
    raw.roleName ?? firstRole?.role?.name ?? firstRole?.roleName ?? '';
  return {
    id: raw.id,
    employeeId: raw.employeeId ?? '',
    email: raw.email ?? '',
    firstName,
    lastName,
    displayName:
      raw.displayName || `${firstName} ${lastName}`.trim() || raw.email || '',
    phone: raw.phoneNumber ?? raw.phone ?? '',
    department: raw.department ?? '',
    jobTitle: raw.designation ?? raw.jobTitle ?? '',
    roleId,
    roleName,
    status: raw.status as UserStatus,
    avatar: raw.avatar,
    lastLogin: raw.lastLoginAt ?? raw.lastLogin,
    passwordChangedAt: raw.passwordChangedAt,
    twoFactorEnabled: !!raw.mfaEnrolled,
    joinDate: raw.metadata?.joinDate,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    createdBy: raw.createdBy,
  };
}

// Translate the FE update payload into the backend UpdateUserDto shape
// (phone→phoneNumber, jobTitle→designation, roleId→roleIds[]). The backend
// ValidationPipe uses forbidNonWhitelisted, so unknown keys must be dropped.
function toBackendUpdate(data: UpdateUserDto): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (data.firstName !== undefined) out.firstName = data.firstName;
  if (data.lastName !== undefined) out.lastName = data.lastName;
  if (data.phone !== undefined) out.phoneNumber = data.phone;
  if (data.department !== undefined) out.department = data.department;
  if (data.jobTitle !== undefined) out.designation = data.jobTitle;
  if (data.roleId) out.roleIds = [data.roleId];
  return out;
}

export class UserManagementService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
      // Auth is carried by the HttpOnly `access_token` cookie set on login.
      // `credentials: 'include'` attaches it so JwtAuthGuard+PermissionsGuard
      // protected user endpoints (GET/PUT /it-admin/users/:id) receive the
      // token. Matches api-client.ts / the other domain fetch helpers.
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const msg = body?.message;
      throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || `API Error: ${response.statusText}`);
    }

    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /** Admin reset: sets a temporary password the user must change at next login. */
  static async resetPassword(id: string, newPassword: string, confirmPassword: string): Promise<{ message: string }> {
    return this.request<{ message: string }>(`/it-admin/users/${id}/reset-password`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword, confirmPassword }),
    });
  }

  static async activateUser(id: string): Promise<User> {
    return this.request<User>(`/it-admin/users/${id}/activate`, { method: 'PATCH' });
  }

  static async deactivateUser(id: string, reason: string): Promise<User> {
    return this.request<User>(`/it-admin/users/${id}/deactivate`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  }

  /**
   * Get all users with optional filters
   */
  static async getAllUsers(filters?: UserFilters): Promise<User[]> {

    const queryParams = new URLSearchParams();
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.roleId) queryParams.set('roleId', filters.roleId);
    if (filters?.department) queryParams.set('department', filters.department);
    if (filters?.search) queryParams.set('search', filters.search);

    const queryString = queryParams.toString();
    return this.request<User[]>(`/it-admin/users${queryString ? `?${queryString}` : ''}`);
  }

  /**
   * Get a single user by ID
   */
  static async getUserById(id: string): Promise<User> {

    const raw = await this.request<any>(`/it-admin/users/${id}`);
    return mapBackendUser(raw);
  }

  /**
   * Create a new user
   */
  static async createUser(data: CreateUserDto): Promise<User> {

    const raw = await this.request<any>('/it-admin/users', {
      method: 'POST',
      body: JSON.stringify(toBackendCreate(data)),
    });
    return mapBackendUser(raw);
  }

  /**
   * Update an existing user
   */
  static async updateUser(id: string, data: UpdateUserDto): Promise<User> {

    const body = toBackendUpdate(data);
    let raw: any = Object.keys(body).length
      ? await this.request<any>(`/it-admin/users/${id}`, { method: 'PUT', body: JSON.stringify(body) })
      : null;
    // Status changes have their own endpoints (the edit body has no status).
    if (data.status === UserStatus.ACTIVE) raw = await this.activateUser(id);
    else if (data.status === UserStatus.INACTIVE) raw = await this.deactivateUser(id, 'Deactivated by an administrator');
    else if (data.status === UserStatus.SUSPENDED) {
      raw = await this.request<any>(`/it-admin/users/${id}/suspend`, { method: 'PATCH' });
    }
    return mapBackendUser(raw ?? (await this.request<any>(`/it-admin/users/${id}`)));
  }

  /**
   * Delete a user
   */
  static async deleteUser(id: string): Promise<void> {

    await this.request<void>(`/it-admin/users/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Change user password
   */
  static async changePassword(id: string, data: ChangePasswordDto): Promise<{ success: boolean; message: string }> {

    return this.request<{ success: boolean; message: string }>(`/it-admin/users/${id}/change-password`, {
      method: 'PATCH',
      body: JSON.stringify({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      }),
    });
  }

  /**
   * Get user statistics
   */
  static async getUserStatistics(): Promise<{
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    suspendedUsers: number;
    pendingUsers: number;
    byDepartment: Record<string, number>;
  }> {

    return this.request<{
      totalUsers: number;
      activeUsers: number;
      inactiveUsers: number;
      suspendedUsers: number;
      pendingUsers: number;
      byDepartment: Record<string, number>;
    }>('/it-admin/users/statistics');
  }
}

// Export singleton instance
export const userManagementService = UserManagementService;
