// Procurement vendor contracts client (GAP-23).
// Endpoint source of truth: backend procurement/controllers/vendor-contract.controller.ts
//   (@Controller('procurement/contracts')).
// Lifecycle: draft -> submit -> approve (active) / reject (draft);
// active -> amend / renew / terminate; active past end date -> expired -> renew.
import apiClient from '@/lib/api-client';

export type BackendContractStatus =
  | 'draft'
  | 'pending_approval'
  | 'active'
  | 'expired'
  | 'terminated'
  | 'suspended'
  | 'renewed';

export type BackendContractType = 'framework' | 'rate' | 'quantity' | 'value' | 'service' | 'maintenance';

export interface ContractLifecycleEvent {
  action: string;
  at: string;
  by: string;
  note?: string;
  details?: Record<string, string | number | boolean | null>;
}

/** vendor_contracts row as the backend returns it. */
export interface VendorContractRecord {
  id: string;
  contractNumber: string;
  title: string;
  description?: string | null;
  contractType: BackendContractType;
  status: BackendContractStatus;
  vendorId: string;
  vendorName: string;
  vendorCode?: string | null;
  startDate: string;
  endDate: string;
  effectiveDate?: string | null;
  terminationDate?: string | null;
  terminationReason?: string | null;
  totalValue?: number | string | null;
  currency?: string;
  paymentTerms?: string | null;
  department?: string | null;
  autoRenewal?: boolean;
  renewalNoticeDays?: number;
  renewalTerms?: string | null;
  utilizationPercentage?: number | string;
  priceRevisionHistory?: unknown[] | null;
  lifecycleHistory?: ContractLifecycleEvent[] | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalNotes?: string | null;
  createdBy?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateContractPayload {
  title: string;
  description?: string;
  contractType?: BackendContractType;
  vendorId: string;
  vendorName: string;
  vendorCode?: string;
  startDate: string;
  endDate: string;
  totalValue?: number;
  currency?: string;
  paymentTerms?: string;
  department?: string;
  autoRenewal?: boolean;
  renewalNoticeDays?: number;
  renewalTerms?: string;
}

export type UpdateContractPayload = Partial<CreateContractPayload>;

export interface RenewContractPayload {
  newEndDate: string;
  newStartDate?: string;
  newValue?: number;
  renewalType?: 'automatic' | 'negotiated' | 'same_terms';
  notes?: string;
}

export interface AmendContractPayload {
  amendmentType: 'value' | 'terms' | 'dates' | 'scope' | 'other';
  description: string;
  effectiveDate?: string;
  newValue?: number;
  newEndDate?: string;
  paymentTerms?: string;
}

export interface TerminateContractPayload {
  reason: string;
  terminationDate?: string;
  terminationType?: 'mutual' | 'breach' | 'convenience' | 'expiration';
  penaltyAmount?: number;
}

/** Map a UI contract type (purchase, lease, nda...) onto the backend's. */
export function toBackendContractType(type?: string): BackendContractType {
  switch (type) {
    case 'service':
      return 'service';
    case 'maintenance':
      return 'maintenance';
    case 'rate':
    case 'quantity':
    case 'value':
      return type;
    default:
      return 'framework';
  }
}

async function call<T>(request: Promise<{ data: T }>): Promise<T> {
  try {
    return (await request).data;
  } catch (err: unknown) {
    const e = err as { response?: { data?: { message?: string | string[] } }; message?: string };
    const msg = e.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || e.message || 'Request failed');
  }
}

export type ContractSeverity = 'critical' | 'high' | 'medium' | 'low';

/** GET procurement/contracts/insights (backend services/contract-insights.ts). */
export interface ContractInsights {
  summary: {
    live: number;
    liveValue: number;
    orderedUnderContract: number;
    endingIn30Days: number;
    averageCompliance: number | null;
    highRisk: number;
    mediumRisk: number;
    openIssues: number;
  };
  perContract: {
    id: string;
    contractNumber: string;
    orderedValue: number;
    poCount: number;
    utilization: number | null;
    noticeOpensOn: string | null;
    daysToEnd: number | null;
    live: boolean;
    compliance: number | null;
    risk: 'low' | 'medium' | 'high' | null;
    issues: { key: string; label: string; severity: ContractSeverity }[];
  }[];
  checks: { key: string; label: string; severity: ContractSeverity }[];
  issueSummary: { key: string; issue: string; severity: ContractSeverity; contracts: number; contractNumbers: string[] }[];
  audit: { contractNumber: string; action: string; at: string; by: string; note: string | null }[];
  renewals: {
    id: string;
    contractNumber: string;
    title: string;
    vendorName: string | null;
    endDate: string | null;
    daysToEnd: number | null;
    noticeOpensOn: string | null;
    autoRenewal: boolean;
    utilization: number | null;
    value: number;
  }[];
  valueByDepartment: { department: string; value: number }[];
  analytics: {
    averageUtilization: number | null;
    contractsWithoutOrders: number;
    averageApprovalDays: number | null;
    renewalRate: number | null;
    renewedContracts: number;
  };
}

export const procurementContractService = {
  getInsights(): Promise<ContractInsights> {
    return call(apiClient.get('/procurement/contracts/insights'));
  },

  async getContracts(): Promise<VendorContractRecord[]> {
    const data = await call<VendorContractRecord[] | { data: VendorContractRecord[] }>(
      apiClient.get('/procurement/contracts'),
    );
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  getContract(id: string): Promise<VendorContractRecord> {
    return call(apiClient.get(`/procurement/contracts/${id}`));
  },

  getExpiring(days = 30): Promise<VendorContractRecord[]> {
    return call(apiClient.get(`/procurement/contracts/expiring?days=${days}`));
  },

  createContract(payload: CreateContractPayload): Promise<VendorContractRecord> {
    return call(apiClient.post('/procurement/contracts', payload));
  },

  /** Drafts only; live contracts change through amend / renew / terminate. */
  updateContract(id: string, payload: UpdateContractPayload): Promise<VendorContractRecord> {
    return call(apiClient.put(`/procurement/contracts/${id}`, payload));
  },

  /** Drafts only. */
  async deleteContract(id: string): Promise<void> {
    await call(apiClient.delete(`/procurement/contracts/${id}`));
  },

  submitContract(id: string): Promise<VendorContractRecord> {
    return call(apiClient.post(`/procurement/contracts/${id}/submit`, {}));
  },

  approveContract(id: string, notes?: string): Promise<VendorContractRecord> {
    return call(apiClient.post(`/procurement/contracts/${id}/approve`, notes ? { notes } : {}));
  },

  rejectContract(id: string, reason: string): Promise<VendorContractRecord> {
    return call(apiClient.post(`/procurement/contracts/${id}/reject`, { reason }));
  },

  amendContract(id: string, payload: AmendContractPayload): Promise<VendorContractRecord> {
    return call(apiClient.post(`/procurement/contracts/${id}/amend`, payload));
  },

  terminateContract(id: string, payload: TerminateContractPayload): Promise<VendorContractRecord> {
    return call(apiClient.post(`/procurement/contracts/${id}/terminate`, payload));
  },

  renewContract(id: string, payload: RenewContractPayload): Promise<VendorContractRecord> {
    return call(apiClient.post(`/procurement/contracts/${id}/renew`, payload));
  },
};
