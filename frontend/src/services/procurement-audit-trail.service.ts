import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'status_change'
  | 'approval'
  | 'rejection'
  | 'submit'
  | 'send'
  | 'receive'
  | 'evaluate'
  | 'award'
  | 'cancel'
  | 'comment'
  | 'attachment'
  | 'view'
  | 'export'
  | 'print';

export type AuditEntityType =
  | 'rfq'
  | 'vendor_quotation'
  | 'purchase_order'
  | 'purchase_requisition'
  | 'goods_receipt'
  | 'purchase_invoice'
  | 'purchase_return'
  | 'vendor_evaluation'
  | 'vendor_contract'
  | 'vendor_message'
  | 'sourcing_rule';

export interface AuditTrailEntry {
  id: string;
  companyId: string;
  entityType: AuditEntityType;
  entityId: string;
  entityNumber?: string;
  action: AuditAction;
  actionDescription: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userRole?: string;
  previousValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  changedFields?: string[];
  previousStatus?: string;
  newStatus?: string;
  comments?: string;
  metadata?: {
    ipAddress?: string;
    userAgent?: string;
    sessionId?: string;
    source?: string;
    relatedEntityType?: string;
    relatedEntityId?: string;
    relatedEntityNumber?: string;
  };
  createdAt: string;
}

export interface AuditTrailFilter {
  companyId: string;
  entityType?: AuditEntityType;
  entityId?: string;
  action?: AuditAction;
  userId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
}

export interface AuditTrailResponse {
  data: AuditTrailEntry[];
  total: number;
  page: number;
  limit: number;
}

export interface AuditSummary {
  totalActions: number;
  byAction: Record<string, number>;
  byEntityType: Record<string, number>;
  byUser: { userId: string; userName: string; count: number }[];
}

// ==================== Service Class ====================

class ProcurementAuditTrailService {
  private baseUrl = '/procurement/audit-trail';

  async getAuditTrail(filter: AuditTrailFilter): Promise<AuditTrailResponse> {
    const params = new URLSearchParams();
    params.append('companyId', filter.companyId);
    if (filter.entityType) params.append('entityType', filter.entityType);
    if (filter.entityId) params.append('entityId', filter.entityId);
    if (filter.action) params.append('action', filter.action);
    if (filter.userId) params.append('userId', filter.userId);
    if (filter.fromDate) params.append('fromDate', filter.fromDate);
    if (filter.toDate) params.append('toDate', filter.toDate);
    if (filter.page) params.append('page', filter.page.toString());
    if (filter.limit) params.append('limit', filter.limit.toString());

    const response = await apiClient.get<AuditTrailResponse>(
      `${this.baseUrl}?${params.toString()}`
    );
    return response.data;
  }

  async getEntityHistory(
    companyId: string,
    entityType: AuditEntityType,
    entityId: string
  ): Promise<AuditTrailEntry[]> {
    const response = await apiClient.get<AuditTrailEntry[]>(
      `${this.baseUrl}/entity/${entityType}/${entityId}?companyId=${companyId}`
    );
    return response.data;
  }

  async getUserActivity(
    companyId: string,
    userId: string,
    fromDate?: string,
    toDate?: string
  ): Promise<AuditTrailEntry[]> {
    const params = new URLSearchParams({ companyId });
    if (fromDate) params.append('fromDate', fromDate);
    if (toDate) params.append('toDate', toDate);

    const response = await apiClient.get<AuditTrailEntry[]>(
      `${this.baseUrl}/user/${userId}?${params.toString()}`
    );
    return response.data;
  }

  async getAuditSummary(
    companyId: string,
    fromDate: string,
    toDate: string
  ): Promise<AuditSummary> {
    const params = new URLSearchParams({ companyId, fromDate, toDate });
    const response = await apiClient.get<AuditSummary>(
      `${this.baseUrl}/summary?${params.toString()}`
    );
    return response.data;
  }
}

export const procurementAuditTrailService = new ProcurementAuditTrailService();
