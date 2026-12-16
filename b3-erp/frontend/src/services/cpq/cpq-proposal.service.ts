/**
 * CPQ proposals, proposal templates and the content library over /cpq.
 * Proposal lifecycle (enforced by the backend): Draft -> In Review ->
 * Approved (or returned to Draft) -> Sent -> Viewed -> Accepted | Rejected,
 * with an optional customer signature.
 */
import { apiClient, call } from './http';

export type ProposalStatus = 'Draft' | 'In Review' | 'Approved' | 'Sent' | 'Viewed' | 'Accepted' | 'Rejected' | 'Expired';

export const PROPOSAL_STATUS_STYLE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  'In Review': 'bg-yellow-100 text-yellow-800',
  Approved: 'bg-teal-100 text-teal-700',
  Sent: 'bg-blue-100 text-blue-700',
  Viewed: 'bg-indigo-100 text-indigo-700',
  Accepted: 'bg-green-100 text-green-700',
  Rejected: 'bg-red-100 text-red-700',
  Expired: 'bg-orange-100 text-orange-700',
};

export interface ProposalSection {
  sectionId: string;
  title: string;
  content: string;
  order: number;
  isVisible: boolean;
}

export interface Proposal {
  id: string;
  companyId: string;
  proposalNumber: string;
  name: string;
  customerId: string;
  customerName?: string;
  contactId?: string;
  quoteId?: string;
  opportunityId?: string;
  status: ProposalStatus;
  templateId?: string;
  coverLetter?: string;
  executiveSummary?: string;
  sections?: ProposalSection[];
  attachments?: { fileName: string; fileUrl: string; fileType: string; fileSize: number }[];
  totalValue?: number;
  currency?: string;
  proposalDate?: string;
  expirationDate?: string;
  validityDays?: number;
  requiresSignature?: boolean;
  signedAt?: string;
  signedBy?: string;
  viewCount: number;
  lastViewedAt?: string;
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  sentAt?: string;
  sentBy?: string;
  customerResponseAt?: string;
  customerFeedback?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalTemplate {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  category?: string;
  isActive: boolean;
  isDefault: boolean;
  sections?: { sectionId: string; title: string; defaultContent: string; order: number; isRequired: boolean; isEditable: boolean }[];
  styling?: Record<string, string>;
  defaultCoverLetter?: string;
  defaultFooter?: string;
  usageCount: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type ContentType = 'text_block' | 'image' | 'document' | 'video' | 'case_study' | 'testimonial';

export interface ContentLibraryItem {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  contentType: ContentType;
  category?: string;
  tags?: string[];
  content?: string;
  fileUrl?: string;
  thumbnailUrl?: string;
  metadata?: Record<string, unknown>;
  isActive: boolean;
  usageCount: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

const P = '/cpq/proposals';

export const cpqProposalService = {
  createProposal(data: Partial<Proposal>): Promise<Proposal> {
    return call(() => apiClient.post(P, data), 'Could not create the proposal');
  },
  findAllProposals(filters?: { status?: ProposalStatus; customerId?: string; fromDate?: string; toDate?: string }): Promise<Proposal[]> {
    return call(() => apiClient.get(P, { params: filters }), 'Could not load proposals');
  },
  findProposalById(id: string): Promise<Proposal> {
    return call(() => apiClient.get(`${P}/${id}`), 'Could not load the proposal');
  },
  updateProposal(id: string, data: Partial<Proposal>): Promise<Proposal> {
    return call(() => apiClient.patch(`${P}/${id}`, data), 'Could not save the proposal');
  },
  deleteProposal(id: string): Promise<void> {
    return call(() => apiClient.delete(`${P}/${id}`), 'Could not delete the proposal');
  },
  submitForApproval(id: string): Promise<Proposal> {
    return call(() => apiClient.post(`${P}/${id}/submit`, {}), 'Could not submit for review');
  },
  approveProposal(id: string): Promise<Proposal> {
    return call(() => apiClient.post(`${P}/${id}/approve`, {}), 'Could not approve the proposal');
  },
  returnProposal(id: string, notes: string): Promise<Proposal> {
    return call(() => apiClient.post(`${P}/${id}/return`, { notes }), 'Could not return the proposal');
  },
  sendProposal(id: string): Promise<Proposal> {
    return call(() => apiClient.post(`${P}/${id}/send`, {}), 'Could not send the proposal');
  },
  recordProposalView(id: string): Promise<void> {
    return call(() => apiClient.post(`${P}/${id}/view`, {}), 'Could not record the view');
  },
  recordProposalResponse(id: string, accepted: boolean, feedback?: string): Promise<Proposal> {
    return call(() => apiClient.post(`${P}/${id}/response`, { accepted, feedback }), 'Could not record the response');
  },
  signProposal(id: string, signedBy: string): Promise<Proposal> {
    return call(() => apiClient.post(`${P}/${id}/sign`, { signedBy }), 'Could not record the signature');
  },

  // Templates
  findAllTemplates(filters?: { category?: string; isActive?: boolean }): Promise<ProposalTemplate[]> {
    return call(() => apiClient.get('/cpq/proposal-templates', { params: filters }), 'Could not load templates');
  },
  createTemplate(data: Partial<ProposalTemplate>): Promise<ProposalTemplate> {
    return call(() => apiClient.post('/cpq/proposal-templates', data), 'Could not create the template');
  },
  updateTemplate(id: string, data: Partial<ProposalTemplate>): Promise<ProposalTemplate> {
    return call(() => apiClient.patch(`/cpq/proposal-templates/${id}`, data), 'Could not save the template');
  },
  deleteTemplate(id: string): Promise<void> {
    return call(() => apiClient.delete(`/cpq/proposal-templates/${id}`), 'Could not delete the template');
  },
  createFromTemplate(templateId: string, data: Partial<Proposal>): Promise<Proposal> {
    return call(() => apiClient.post(`/cpq/proposal-templates/${templateId}/create-proposal`, data), 'Could not create the proposal');
  },

  // Content library
  findAllContentLibraryItems(filters?: { contentType?: string; category?: string; isActive?: boolean }): Promise<ContentLibraryItem[]> {
    return call(() => apiClient.get('/cpq/content-library', { params: filters }), 'Could not load the content library');
  },
  createContentLibraryItem(data: Partial<ContentLibraryItem>): Promise<ContentLibraryItem> {
    return call(() => apiClient.post('/cpq/content-library', data), 'Could not add the content');
  },
  updateContentLibraryItem(id: string, data: Partial<ContentLibraryItem>): Promise<ContentLibraryItem> {
    return call(() => apiClient.patch(`/cpq/content-library/${id}`, data), 'Could not save the content');
  },
  deleteContentLibraryItem(id: string): Promise<void> {
    return call(() => apiClient.delete(`/cpq/content-library/${id}`), 'Could not delete the content');
  },
  /** Counts one use of a library item (when it is inserted into a proposal). */
  useContentLibraryItem(id: string): Promise<ContentLibraryItem> {
    return call(() => apiClient.post(`/cpq/content-library/${id}/use`, {}), 'Could not record the use');
  },
};

export function proposalActions(status: ProposalStatus) {
  return {
    edit: status === 'Draft',
    submit: status === 'Draft',
    approve: status === 'In Review',
    send: status === 'Draft' || status === 'Approved',
    respond: status === 'Sent' || status === 'Viewed',
    remove: status === 'Draft',
  };
}
