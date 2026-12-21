/**
 * CPQ contracts, contract templates and the clause library over /cpq.
 * Contract lifecycle (enforced by the backend): Draft -> Pending Approval ->
 * Approved (or rejected back to Draft) -> Sent for Signature -> Partially /
 * Fully Signed -> Active -> Terminated | Renewed (a new draft).
 */
import { apiClient, call } from './http';

export type ContractStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Sent for Signature'
  | 'Partially Signed'
  | 'Fully Signed'
  | 'Active'
  | 'Expired'
  | 'Terminated'
  | 'Renewed';

export type ContractType = 'standard' | 'master_agreement' | 'amendment' | 'renewal' | 'sow';

export const CONTRACT_TYPES: { value: ContractType; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'master_agreement', label: 'Master agreement' },
  { value: 'amendment', label: 'Amendment' },
  { value: 'renewal', label: 'Renewal' },
  { value: 'sow', label: 'Statement of work' },
];

export const CONTRACT_STATUS_STYLE: Record<string, string> = {
  Draft: 'bg-gray-100 text-gray-700',
  'Pending Approval': 'bg-yellow-100 text-yellow-800',
  Approved: 'bg-teal-100 text-teal-700',
  'Sent for Signature': 'bg-blue-100 text-blue-700',
  'Partially Signed': 'bg-indigo-100 text-indigo-700',
  'Fully Signed': 'bg-purple-100 text-purple-700',
  Active: 'bg-green-100 text-green-700',
  Expired: 'bg-orange-100 text-orange-700',
  Terminated: 'bg-red-100 text-red-700',
  Renewed: 'bg-gray-100 text-gray-500',
};

export interface Signatory {
  name: string;
  email: string;
  title: string;
  organization: string;
  signedAt?: string;
  signatureData?: string;
  signatureStatus: 'pending' | 'signed' | 'declined';
}

export interface ContractClauseRef {
  clauseId: string;
  title: string;
  content: string;
  order: number;
  isModified: boolean;
  isRequired: boolean;
}

export interface Contract {
  id: string;
  companyId: string;
  contractNumber: string;
  name: string;
  customerId: string;
  customerName?: string;
  quoteId?: string;
  proposalId?: string;
  status: ContractStatus;
  templateId?: string;
  contractType: ContractType;
  totalValue: number;
  currency: string;
  startDate?: string;
  endDate?: string;
  termMonths?: number;
  autoRenewal: boolean;
  renewalNoticeDays?: number;
  clauses?: ContractClauseRef[];
  attachments?: { fileName: string; fileUrl: string; fileType: string }[];
  signatories?: Signatory[];
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalNotes?: string;
  parentContractId?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContractTemplate {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  contractType: ContractType;
  isActive: boolean;
  isDefault: boolean;
  clauses?: { clauseId: string; title: string; content: string; order: number; isRequired: boolean; isEditable: boolean }[];
  category?: string;
  defaultTermMonths?: number;
  usageCount: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ContractClause {
  id: string;
  companyId: string;
  name: string;
  content: string;
  category?: string;
  tags?: string[];
  clauseType: 'standard' | 'legal_required' | 'optional' | 'custom';
  isActive: boolean;
  usageCount: number;
  createdBy?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

const C = '/cpq/contracts';

export const cpqContractService = {
  createContract(data: Partial<Contract>): Promise<Contract> {
    return call(() => apiClient.post(C, data), 'Could not create the contract');
  },
  findAllContracts(filters?: { status?: ContractStatus; customerId?: string; contractType?: string; fromDate?: string; toDate?: string }): Promise<Contract[]> {
    return call(() => apiClient.get(C, { params: filters }), 'Could not load contracts');
  },
  findContractById(id: string): Promise<Contract> {
    return call(() => apiClient.get(`${C}/${id}`), 'Could not load the contract');
  },
  updateContract(id: string, data: Partial<Contract>): Promise<Contract> {
    return call(() => apiClient.patch(`${C}/${id}`, data), 'Could not save the contract');
  },
  deleteContract(id: string): Promise<void> {
    return call(() => apiClient.delete(`${C}/${id}`), 'Could not delete the contract');
  },
  submitForApproval(id: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/submit`, {}), 'Could not submit for approval');
  },
  approveContract(id: string, notes?: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/approve`, { notes }), 'Could not approve the contract');
  },
  rejectContract(id: string, notes: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/reject`, { notes }), 'Could not reject the contract');
  },
  sendForSignature(id: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/send-for-signature`, {}), 'Could not send for signature');
  },
  recordSignature(id: string, signatoryEmail: string, signatureData: string, declined = false): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/sign`, { signatoryEmail, signatureData, declined }), 'Could not record the signature');
  },
  addClause(id: string, clauseId: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/clauses`, { clauseId }), 'Could not add the clause');
  },
  activateContract(id: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/activate`, {}), 'Could not activate the contract');
  },
  terminateContract(id: string, notes: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/terminate`, { notes }), 'Could not terminate the contract');
  },
  renewContract(id: string, newEndDate: string): Promise<Contract> {
    return call(() => apiClient.post(`${C}/${id}/renew`, { newEndDate }), 'Could not renew the contract');
  },
  getExpiringContracts(days: number): Promise<Contract[]> {
    return call(() => apiClient.get(`${C}/expiring`, { params: { days } }), 'Could not load expiring contracts');
  },

  // Templates
  findAllTemplates(filters?: { contractType?: string; isActive?: boolean }): Promise<ContractTemplate[]> {
    return call(() => apiClient.get('/cpq/contract-templates', { params: filters }), 'Could not load templates');
  },
  createTemplate(data: Partial<ContractTemplate>): Promise<ContractTemplate> {
    return call(() => apiClient.post('/cpq/contract-templates', data), 'Could not create the template');
  },
  updateTemplate(id: string, data: Partial<ContractTemplate>): Promise<ContractTemplate> {
    return call(() => apiClient.patch(`/cpq/contract-templates/${id}`, data), 'Could not save the template');
  },
  deleteTemplate(id: string): Promise<void> {
    return call(() => apiClient.delete(`/cpq/contract-templates/${id}`), 'Could not delete the template');
  },
  createFromTemplate(templateId: string, data: Partial<Contract>): Promise<Contract> {
    return call(() => apiClient.post(`/cpq/contract-templates/${templateId}/create-contract`, data), 'Could not create the contract');
  },

  // Clause library
  findAllClauses(filters?: { category?: string; clauseType?: string; isActive?: boolean }): Promise<ContractClause[]> {
    return call(() => apiClient.get('/cpq/clauses', { params: filters }), 'Could not load clauses');
  },
  createClause(data: Partial<ContractClause>): Promise<ContractClause> {
    return call(() => apiClient.post('/cpq/clauses', data), 'Could not create the clause');
  },
  updateClause(id: string, data: Partial<ContractClause>): Promise<ContractClause> {
    return call(() => apiClient.patch(`/cpq/clauses/${id}`, data), 'Could not save the clause');
  },
  deleteClause(id: string): Promise<void> {
    return call(() => apiClient.delete(`/cpq/clauses/${id}`), 'Could not delete the clause');
  },
};

/** What can be done next with a contract in this status. */
export function contractActions(status: ContractStatus) {
  return {
    edit: status === 'Draft',
    submit: status === 'Draft',
    approve: status === 'Pending Approval',
    send: status === 'Approved',
    sign: status === 'Sent for Signature' || status === 'Partially Signed',
    activate: status === 'Fully Signed',
    terminate: status === 'Active',
    renew: status === 'Active' || status === 'Expired',
    remove: status === 'Draft',
  };
}
