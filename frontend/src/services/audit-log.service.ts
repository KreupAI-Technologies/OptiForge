// IT-Admin Audit Log Service
// Handles audit log retrieval and filtering

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Types & Interfaces
// ============================================================================

export enum AuditAction {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LOGIN = 'login',
  LOGOUT = 'logout',
  VIEW = 'view',
  EXPORT = 'export',
  IMPORT = 'import',
  APPROVE = 'approve',
  REJECT = 'reject',
  PASSWORD_CHANGE = 'password_change',
  PERMISSION_CHANGE = 'permission_change',
}

export enum AuditModule {
  USER_MANAGEMENT = 'User Management',
  ROLE_MANAGEMENT = 'Role Management',
  HR = 'Human Resources',
  PRODUCTION = 'Production',
  SALES = 'Sales',
  FINANCE = 'Finance',
  INVENTORY = 'Inventory',
  WORKFLOW = 'Workflow',
  AFTER_SALES = 'After Sales',
  AUTHENTICATION = 'Authentication',
  SYSTEM = 'System',
}

export enum AuditSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export interface AuditLog {
  id: string;
  timestamp: Date;
  userId: string;
  userName: string;
  userEmail: string;
  action: AuditAction;
  module: AuditModule;
  entityType: string;
  entityId: string;
  entityName?: string;
  description: string;
  oldValue?: Record<string, any>;
  newValue?: Record<string, any>;
  ipAddress: string;
  userAgent: string;
  severity: AuditSeverity;
  metadata?: Record<string, any>;
}

export interface AuditLogFilters {
  userId?: string;
  action?: AuditAction;
  module?: AuditModule;
  severity?: AuditSeverity;
  entityType?: string;
  entityId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface AuditLogPaginatedResponse {
  data: AuditLog[];
  total: number;
  limit: number;
  offset: number;
}

// ============================================================================
// Service Class
// ============================================================================

export class AuditLogService {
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
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Get audit logs with optional filters and pagination
   */
  static async getAuditLogs(filters?: AuditLogFilters): Promise<AuditLogPaginatedResponse> {

    const queryParams = new URLSearchParams();
    if (filters?.userId) queryParams.set('userId', filters.userId);
    if (filters?.action) queryParams.set('action', filters.action);
    if (filters?.module) queryParams.set('module', filters.module);
    if (filters?.severity) queryParams.set('severity', filters.severity);
    if (filters?.entityType) queryParams.set('entityType', filters.entityType);
    if (filters?.entityId) queryParams.set('entityId', filters.entityId);
    if (filters?.fromDate) queryParams.set('fromDate', filters.fromDate);
    if (filters?.toDate) queryParams.set('toDate', filters.toDate);
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());
    if (filters?.offset) queryParams.set('offset', filters.offset.toString());

    const queryString = queryParams.toString();
    return this.request<AuditLogPaginatedResponse>(
      `/it-admin/audit-logs${queryString ? `?${queryString}` : ''}`
    );
  }

  /**
   * Get a single audit log by ID
   */
  static async getAuditLogById(id: string): Promise<AuditLog> {

    return this.request<AuditLog>(`/it-admin/audit-logs/${id}`);
  }

  /**
   * Get audit log statistics
   */
  static async getAuditStatistics(): Promise<{
    totalLogs: number;
    todayLogs: number;
    byAction: Record<string, number>;
    byModule: Record<string, number>;
    bySeverity: Record<string, number>;
  }> {

    return this.request<{
      totalLogs: number;
      todayLogs: number;
      byAction: Record<string, number>;
      byModule: Record<string, number>;
      bySeverity: Record<string, number>;
    }>('/it-admin/audit-logs/statistics');
  }

  /**
   * Get recent activity for a specific user
   */
  static async getUserActivity(userId: string, limit: number = 10): Promise<AuditLog[]> {

    return this.request<AuditLog[]>(`/it-admin/audit-logs/user/${userId}?limit=${limit}`);
  }

  /**
   * Get activity for a specific entity
   */
  static async getEntityActivity(entityType: string, entityId: string): Promise<AuditLog[]> {

    return this.request<AuditLog[]>(`/it-admin/audit-logs/entity/${entityType}/${entityId}`);
  }
}

// Export singleton instance
export const auditLogService = AuditLogService;
