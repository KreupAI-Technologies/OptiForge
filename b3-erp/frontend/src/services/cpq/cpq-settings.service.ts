import { apiClient } from './http';

// ==================== TypeScript Interfaces ====================

export interface NumberingScheme {
  prefix: string;
  separator: '-' | '/' | '.' | '';
  yearFormat: 'YYYY' | 'YY' | '';
  includeMonth: boolean;
  sequenceLength: number;
}
export type NumberedDocument = 'quote' | 'proposal' | 'contract';

export interface CPQNotificationToggles {
  quoteCreated: boolean;
  quoteApprovalRequired: boolean;
  quoteExpiring: boolean;
  proposalViewed: boolean;
  contractExpiring: boolean;
}

export interface CPQSettings {
  notifications?: CPQNotificationToggles | null;
  expirationReminderDays?: number;
  numberingSchemes?: Partial<Record<NumberedDocument, NumberingScheme>> | null;
  id: string;
  companyId: string;
  quoteNumberPrefix: string;
  quoteNumberSequence: number;
  defaultValidityDays: number;
  defaultCurrency: string;
  taxSettings: { taxName: string; rate: number; isDefault: boolean }[];
  discountApprovalRequired: boolean;
  discountApprovalThreshold: number;
  quoteApprovalRequired: boolean;
  quoteApprovalThreshold: number;
  autoExpireQuotes: boolean;
  enableVersioning: boolean;
  enableESignature: boolean;
  emailNotifications: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CPQUserPermission {
  id: string;
  companyId: string;
  userId: string;
  userName?: string;
  role: 'admin' | 'manager' | 'sales_rep' | 'viewer';
  permissions: {
    canCreateQuote: boolean;
    canEditQuote: boolean;
    canDeleteQuote: boolean;
    canApproveQuote: boolean;
    canSendQuote: boolean;
    canViewAllQuotes: boolean;
    canManagePricing: boolean;
    canManageTemplates: boolean;
    canManageSettings: boolean;
  };
  maxDiscountPercentage?: number;
  maxApprovalAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CPQApprovalWorkflow {
  id: string;
  companyId: string;
  workflowName: string;
  workflowType: 'quote' | 'discount' | 'proposal' | 'contract';
  isActive: boolean;
  isDefault: boolean;
  steps: {
    stepNumber: number;
    stepName: string;
    approverType: 'user' | 'role' | 'manager';
    approverId?: string;
    approverRole?: string;
    isRequired: boolean;
    canSkip: boolean;
    timeoutHours?: number;
    escalationUserId?: string;
  }[];
  conditions?: { field: string; operator: string; value: unknown }[];
  thresholdAmount?: number;
  thresholdDiscountPercentage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CPQApprovalRequest {
  id: string;
  companyId: string;
  workflowId: string;
  entityType: 'quote' | 'discount' | 'proposal' | 'contract';
  entityId: string;
  entityNumber?: string;
  status: 'pending' | 'approved' | 'rejected' | 'escalated' | 'cancelled';
  currentStep: number;
  approvalHistory: {
    stepNumber: number;
    approverId: string;
    approverName: string;
    action: 'approved' | 'rejected' | 'escalated';
    actionAt: string;
    comments?: string;
  }[];
  requestedBy: string;
  requestNotes?: string;
  requestedAmount?: number;
  requestedDiscountPercentage?: number;
  finalApproverId?: string;
  completedAt?: string;
  finalComments?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CPQNotificationSetting {
  id: string;
  companyId: string;
  userId: string;
  notificationType: string;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  pushEnabled: boolean;
}

export interface CPQIntegrationConfiguration {
  apiUrl?: string;
  /** Write-only: never returned; leave blank on update to keep the stored value. */
  apiKey?: string;
  clientId?: string;
  /** Write-only, like apiKey. */
  clientSecret?: string;
  webhookUrl?: string;
  syncSettings?: Record<string, boolean>;
}

export interface CPQIntegration {
  id: string;
  companyId: string;
  name: string;
  integrationType: 'crm' | 'erp' | 'cad' | 'ecommerce' | 'esignature' | 'custom';
  provider?: string;
  isActive: boolean;
  configuration?: CPQIntegrationConfiguration;
  fieldMappings?: { sourceField: string; targetField: string; transformationType?: string }[];
  /** Which write-only secrets are stored. */
  secretsSet?: string[];
  lastSyncAt?: string;
  lastSyncStatus?: 'success' | 'failed' | 'in_progress' | 'never';
  lastSyncError?: string | null;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class CPQSettingsService {
  private baseUrl = '/cpq/settings';

  // General Settings
  async getSettings(): Promise<CPQSettings> {
    const response = await apiClient.get<CPQSettings>(this.baseUrl);
    return response.data;
  }

  async updateSettings(data: Partial<CPQSettings>): Promise<CPQSettings> {
    const response = await apiClient.patch<CPQSettings>(this.baseUrl, data);
    return response.data;
  }

  // User Permissions
  async getAllUserPermissions(): Promise<CPQUserPermission[]> {
    const response = await apiClient.get<CPQUserPermission[]>(`${this.baseUrl}/permissions`);
    return response.data;
  }

  async getUserPermissions(userId: string): Promise<CPQUserPermission | null> {
    const response = await apiClient.get<CPQUserPermission>(`${this.baseUrl}/permissions/${userId}`);
    return response.data;
  }

  async setUserPermissions(userId: string, data: Partial<CPQUserPermission>): Promise<CPQUserPermission> {
    const response = await apiClient.post<CPQUserPermission>(`${this.baseUrl}/permissions/${userId}`, data);
    return response.data;
  }

  async canApproveQuote(userId: string, quoteValue: number): Promise<boolean> {
    const response = await apiClient.get<boolean>(`${this.baseUrl}/permissions/${userId}/can-approve-quote?value=${quoteValue}`);
    return response.data;
  }

  async canApplyDiscount(userId: string, discountPercentage: number): Promise<boolean> {
    const response = await apiClient.get<boolean>(`${this.baseUrl}/permissions/${userId}/can-apply-discount?percentage=${discountPercentage}`);
    return response.data;
  }

  // Approval Workflows
  async findAllWorkflows(filters?: { workflowType?: string; isActive?: boolean }): Promise<CPQApprovalWorkflow[]> {
    const params = new URLSearchParams();
    if (filters?.workflowType) params.append('workflowType', filters.workflowType);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<CPQApprovalWorkflow[]>(`${this.baseUrl}/workflows?${params.toString()}`);
    return response.data;
  }

  async findWorkflowById(id: string): Promise<CPQApprovalWorkflow> {
    const response = await apiClient.get<CPQApprovalWorkflow>(`${this.baseUrl}/workflows/${id}`);
    return response.data;
  }

  async createWorkflow(data: Partial<CPQApprovalWorkflow>): Promise<CPQApprovalWorkflow> {
    const response = await apiClient.post<CPQApprovalWorkflow>(`${this.baseUrl}/workflows`, data);
    return response.data;
  }

  async updateWorkflow(id: string, data: Partial<CPQApprovalWorkflow>): Promise<CPQApprovalWorkflow> {
    const response = await apiClient.patch<CPQApprovalWorkflow>(`${this.baseUrl}/workflows/${id}`, data);
    return response.data;
  }

  async deleteWorkflow(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/workflows/${id}`);
  }

  // Integrations
  async findAllIntegrations(filters?: { integrationType?: string; isActive?: boolean }): Promise<CPQIntegration[]> {
    const params = new URLSearchParams();
    if (filters?.integrationType) params.append('integrationType', filters.integrationType);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<CPQIntegration[]>(`${this.baseUrl}/integrations?${params.toString()}`);
    return response.data;
  }

  async createIntegration(data: Partial<CPQIntegration>): Promise<CPQIntegration> {
    const response = await apiClient.post<CPQIntegration>(`${this.baseUrl}/integrations`, data);
    return response.data;
  }

  /** Calls the configured API URL once; the outcome is also written to the sync log. */
  async testIntegration(id: string): Promise<{ success: boolean; message: string; httpStatus?: number }> {
    const response = await apiClient.post<{ success: boolean; message: string; httpStatus?: number }>(`${this.baseUrl}/integrations/${id}/test`, {});
    return response.data;
  }

  async updateIntegration(id: string, data: Partial<CPQIntegration>): Promise<CPQIntegration> {
    const response = await apiClient.patch<CPQIntegration>(`${this.baseUrl}/integrations/${id}`, data);
    return response.data;
  }

  async deleteIntegration(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/integrations/${id}`);
  }
}

export const cpqSettingsService = new CPQSettingsService();
