import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type ContractStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'pending_signature'
  | 'partially_signed'
  | 'executed'
  | 'active'
  | 'expired'
  | 'terminated'
  | 'renewed';

export interface Contract {
  id: string;
  companyId: string;
  contractNumber: string;
  proposalId?: string;
  quoteId?: string;
  customerId: string;
  customerName: string;
  contractType: 'sales' | 'service' | 'maintenance' | 'subscription' | 'framework';
  title: string;
  status: ContractStatus;
  version: number;
  startDate: string;
  endDate: string;
  autoRenew: boolean;
  renewalTermMonths?: number;
  totalValue: number;
  currency: string;
  paymentTerms?: string;
  paymentSchedule?: { dueDate: string; amount: number; description: string }[];
  clauses: { clauseId: string; title: string; content: string; isNegotiable: boolean }[];
  signatories: {
    name: string;
    email: string;
    role: string;
    signedAt?: string;
    signatureData?: string;
    ipAddress?: string;
  }[];
  attachments?: { name: string; url: string; type: string }[];
  notes?: string;
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  executedAt?: string;
  terminatedAt?: string;
  terminationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContractTemplate {
  id: string;
  companyId: string;
  templateName: string;
  description?: string;
  contractType: 'sales' | 'service' | 'maintenance' | 'subscription' | 'framework';
  defaultDurationMonths: number;
  clauses: {
    clauseId: string;
    title: string;
    defaultContent: string;
    isRequired: boolean;
    isNegotiable: boolean;
    displayOrder: number;
  }[];
  defaultPaymentTerms?: string;
  isActive: boolean;
  createdAt: string;
}

export interface ContractClause {
  id: string;
  companyId: string;
  clauseType: 'standard' | 'optional' | 'custom';
  category: string;
  title: string;
  content: string;
  language: string;
  isActive: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class CPQContractService {
  private baseUrl = '/cpq/contracts';

  // Contracts
  async createContract(data: Partial<Contract>): Promise<Contract> {
    const response = await apiClient.post<Contract>(this.baseUrl, data);
    return response.data;
  }

  async findAllContracts(filters?: {
    status?: ContractStatus;
    customerId?: string;
    contractType?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<Contract[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.contractType) params.append('contractType', filters.contractType);
    if (filters?.fromDate) params.append('fromDate', filters.fromDate);
    if (filters?.toDate) params.append('toDate', filters.toDate);
    const response = await apiClient.get<Contract[]>(`${this.baseUrl}?${params.toString()}`);
    return response.data;
  }

  async findContractById(id: string): Promise<Contract> {
    const response = await apiClient.get<Contract>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  async updateContract(id: string, data: Partial<Contract>): Promise<Contract> {
    const response = await apiClient.patch<Contract>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async deleteContract(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }

  // Contract Workflow
  async submitForApproval(id: string): Promise<Contract> {
    try {
      const response = await apiClient.post<Contract>(`${this.baseUrl}/${id}/submit`, {});
      return response.data;
    } catch (error) {
      console.error('API Error submitting contract:', error);
      return this.updateContract(id, { status: 'pending_approval' });
    }
  }

  async approveContract(id: string, approvedBy: string, notes?: string): Promise<Contract> {
    try {
      const response = await apiClient.post<Contract>(`${this.baseUrl}/${id}/approve`, { approvedBy, notes });
      return response.data;
    } catch (error) {
      console.error('API Error approving contract:', error);
      return this.updateContract(id, { status: 'approved', approvedBy, approvedAt: new Date().toISOString() });
    }
  }

  async sendForSignature(id: string): Promise<Contract> {
    try {
      const response = await apiClient.post<Contract>(`${this.baseUrl}/${id}/send-for-signature`, {});
      return response.data;
    } catch (error) {
      console.error('API Error sending for signature:', error);
      return this.updateContract(id, { status: 'pending_signature' });
    }
  }

  async recordSignature(id: string, signatoryEmail: string, signatureData: string): Promise<Contract> {
    const response = await apiClient.post<Contract>(`${this.baseUrl}/${id}/sign`, { signatoryEmail, signatureData });
    return response.data;
  }

  async activateContract(id: string): Promise<Contract> {
    try {
      const response = await apiClient.post<Contract>(`${this.baseUrl}/${id}/activate`, {});
      return response.data;
    } catch (error) {
      console.error('API Error activating contract:', error);
      return this.updateContract(id, { status: 'active' });
    }
  }

  async renewContract(id: string, newEndDate: string, createdBy: string): Promise<Contract> {
    try {
      const response = await apiClient.post<Contract>(`${this.baseUrl}/${id}/renew`, { newEndDate, createdBy });
      return response.data;
    } catch (error) {
      console.error('API Error renewing contract:', error);
      return this.updateContract(id, { status: 'renewed', endDate: newEndDate });
    }
  }

  async getExpiringContracts(days: number): Promise<Contract[]> {
    const response = await apiClient.get<Contract[]>(`${this.baseUrl}/expiring?days=${days}`);
    return response.data;
  }

  // Templates
  async findAllTemplates(filters?: { contractType?: string; isActive?: boolean }): Promise<ContractTemplate[]> {
    const params = new URLSearchParams();
    if (filters?.contractType) params.append('contractType', filters.contractType);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<ContractTemplate[]>(`/cpq/contract-templates?${params.toString()}`);
    return response.data;
  }

  async createFromTemplate(templateId: string, data: Partial<Contract>): Promise<Contract> {
    const response = await apiClient.post<Contract>(`/cpq/contract-templates/${templateId}/create-contract`, data);
    return response.data;
  }

  // Clauses Library
  async findAllClauses(filters?: { category?: string; clauseType?: string; isActive?: boolean }): Promise<ContractClause[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.clauseType) params.append('clauseType', filters.clauseType);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<ContractClause[]>(`/cpq/clauses?${params.toString()}`);
    return response.data;
  }

  async createClause(data: Partial<ContractClause>): Promise<ContractClause> {
    const response = await apiClient.post<ContractClause>('/cpq/clauses', data);
    return response.data;
  }
}

export const cpqContractService = new CPQContractService();
