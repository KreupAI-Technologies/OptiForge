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

/** The company's CPQ settings: every field here is used by quotes, proposals or contracts. */
export interface CPQSettings {
  id: string;
  companyId: string;
  /** New quotes: currency and days valid when the quote doesn't say. */
  defaultCurrency: string;
  defaultQuoteValidityDays: number;
  /** Approval before a quote is sent: always, or above the auto-approval limit (0/empty = always). */
  requireQuoteApproval: boolean;
  autoApprovalThreshold: number | string | null;
  /** No quote or line may carry a larger discount (percent). */
  maxDiscountPercentage: number | string;
  /** Discounts above this percentage need approval. */
  requireDiscountApproval: boolean;
  discountApprovalThreshold: number | string | null;
  requireProposalApproval: boolean;
  requireContractApproval: boolean;
  /** New contracts without a term or end date get this term. */
  defaultContractTermMonths: number;
  quoteNumberPrefix: string;
  proposalNumberPrefix: string;
  contractNumberPrefix: string;
  numberingSchemes?: Partial<Record<NumberedDocument, NumberingScheme>> | null;
  updatedAt: string;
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
