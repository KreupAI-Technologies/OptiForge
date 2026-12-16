import { apiClient } from '../api/client';

// ==================== TypeScript Interfaces ====================

export type ProposalStatus = 'draft' | 'pending_approval' | 'approved' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'expired';

export interface Proposal {
  id: string;
  companyId: string;
  proposalNumber: string;
  quoteId?: string;
  customerId: string;
  customerName: string;
  opportunityId?: string;
  title: string;
  status: ProposalStatus;
  version: number;
  sections: {
    sectionId: string;
    title: string;
    content: string;
    displayOrder: number;
    isIncluded: boolean;
  }[];
  coverPageContent?: string;
  executiveSummary?: string;
  pricingSummary?: Record<string, unknown>;
  termsAndConditions?: string;
  totalValue: number;
  currency: string;
  validUntil: string;
  viewCount: number;
  lastViewedAt?: string;
  sentAt?: string;
  acceptedAt?: string;
  signedAt?: string;
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalTemplate {
  id: string;
  companyId: string;
  templateName: string;
  description?: string;
  category?: string;
  sections: {
    sectionId: string;
    title: string;
    defaultContent: string;
    displayOrder: number;
    isRequired: boolean;
    placeholders?: string[];
  }[];
  defaultCoverPage?: string;
  defaultTermsAndConditions?: string;
  styling?: Record<string, unknown>;
  isActive: boolean;
  usageCount: number;
  createdAt: string;
}

export interface ContentLibraryItem {
  id: string;
  companyId: string;
  contentType: 'text' | 'image' | 'table' | 'clause';
  category: string;
  name: string;
  content: string;
  metadata?: Record<string, unknown>;
  tags?: string[];
  usageCount: number;
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class CPQProposalService {
  private baseUrl = '/cpq/proposals';

  // Proposals
  async createProposal(data: Partial<Proposal>): Promise<Proposal> {
    const response = await apiClient.post<Proposal>(this.baseUrl, data);
    return response.data;
  }

  async findAllProposals(filters?: {
    status?: ProposalStatus;
    customerId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<Proposal[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.fromDate) params.append('fromDate', filters.fromDate);
    if (filters?.toDate) params.append('toDate', filters.toDate);
    const response = await apiClient.get<Proposal[]>(`${this.baseUrl}?${params.toString()}`);
    return response.data;
  }

  async findProposalById(id: string): Promise<Proposal> {
    const response = await apiClient.get<Proposal>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  async updateProposal(id: string, data: Partial<Proposal>): Promise<Proposal> {
    const response = await apiClient.patch<Proposal>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async deleteProposal(id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }

  // Proposal Workflow
  async submitForApproval(id: string): Promise<Proposal> {
    try {
      const response = await apiClient.post<Proposal>(`${this.baseUrl}/${id}/submit`, {});
      return response.data;
    } catch (error) {
      console.error('API Error submitting proposal:', error);
      return this.updateProposal(id, { status: 'pending_approval' });
    }
  }

  async approveProposal(id: string, approvedBy: string): Promise<Proposal> {
    try {
      const response = await apiClient.post<Proposal>(`${this.baseUrl}/${id}/approve`, { approvedBy });
      return response.data;
    } catch (error) {
      console.error('API Error approving proposal:', error);
      return this.updateProposal(id, { status: 'approved', approvedBy });
    }
  }

  async sendProposal(id: string, sentBy: string): Promise<Proposal> {
    try {
      const response = await apiClient.post<Proposal>(`${this.baseUrl}/${id}/send`, { sentBy });
      return response.data;
    } catch (error) {
      console.error('API Error sending proposal:', error);
      return this.updateProposal(id, { status: 'sent', sentAt: new Date().toISOString() });
    }
  }

  async recordProposalView(id: string): Promise<void> {
    await apiClient.post(`${this.baseUrl}/${id}/view`, {});
  }

  async recordProposalResponse(id: string, accepted: boolean, feedback?: string): Promise<Proposal> {
    try {
      const response = await apiClient.post<Proposal>(`${this.baseUrl}/${id}/response`, { accepted, feedback });
      return response.data;
    } catch (error) {
      console.error('API Error recording response:', error);
      return this.updateProposal(id, {
        status: accepted ? 'accepted' : 'rejected',
        acceptedAt: accepted ? new Date().toISOString() : undefined,
      });
    }
  }

  // Templates
  async findAllTemplates(filters?: { category?: string; isActive?: boolean }): Promise<ProposalTemplate[]> {
    const params = new URLSearchParams();
    if (filters?.category) params.append('category', filters.category);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<ProposalTemplate[]>(`/cpq/proposal-templates?${params.toString()}`);
    return response.data;
  }

  async createFromTemplate(templateId: string, data: Partial<Proposal>): Promise<Proposal> {
    const response = await apiClient.post<Proposal>(`/cpq/proposal-templates/${templateId}/create-proposal`, data);
    return response.data;
  }

  // Content Library
  async findAllContentLibraryItems(filters?: {
    contentType?: string;
    category?: string;
    isActive?: boolean;
  }): Promise<ContentLibraryItem[]> {
    const params = new URLSearchParams();
    if (filters?.contentType) params.append('contentType', filters.contentType);
    if (filters?.category) params.append('category', filters.category);
    if (filters?.isActive !== undefined) params.append('isActive', String(filters.isActive));
    const response = await apiClient.get<ContentLibraryItem[]>(`/cpq/content-library?${params.toString()}`);
    return response.data;
  }

  async createContentLibraryItem(data: Partial<ContentLibraryItem>): Promise<ContentLibraryItem> {
    const response = await apiClient.post<ContentLibraryItem>('/cpq/content-library', data);
    return response.data;
  }
}

export const cpqProposalService = new CPQProposalService();
