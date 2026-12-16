/**
 * After-sales service contracts (AMC / CMC) over /after-sales/service-contracts:
 * draft -> active <-> suspended -> terminated, renewal into the next period,
 * visit allowance, payments and the coverage check for a customer.
 */
import { apiClient, call } from './crm-api';
import type { TimelineEvent } from './warranty.service';

export type ContractState = 'draft' | 'active' | 'expiring' | 'expired' | 'suspended' | 'terminated' | 'renewed';

export const CONTRACT_STATE_LABEL: Record<ContractState, string> = {
  draft: 'Draft',
  active: 'Active',
  expiring: 'Expiring',
  expired: 'Expired',
  suspended: 'Suspended',
  terminated: 'Terminated',
  renewed: 'Renewed',
};
export const CONTRACT_STATE_TONE: Record<ContractState, string> = {
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-green-100 text-green-700',
  expiring: 'bg-amber-100 text-amber-700',
  expired: 'bg-red-100 text-red-700',
  suspended: 'bg-purple-100 text-purple-700',
  terminated: 'bg-red-100 text-red-700',
  renewed: 'bg-blue-100 text-blue-700',
};
export const CONTRACT_TYPES = ['amc', 'cmc', 'pay_per_visit', 'parts_and_labor', 'extended_warranty'];
export const CONTRACT_COVERAGE = ['comprehensive', 'labor_only', 'parts_only', 'preventive_only'];
export const BILLING_FREQUENCIES = ['upfront', 'monthly', 'quarterly', 'half_yearly', 'annual'];

export interface ServiceContract {
  id: string;
  contractNumber: string;
  contractType: string;
  customerId: string | null;
  customerName: string;
  customerContact: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  billingAddress: string | null;
  startDate: string;
  endDate: string;
  durationMonths: number;
  coverageType: string;
  visitsIncluded: number | null;
  visitsUsed: number;
  visitsLeft: number | null;
  responseTimeHours: number | null;
  resolutionTimeHours: number | null;
  contractValue: string;
  taxAmount: string | null;
  totalAmount: string;
  paymentTerms: string | null;
  billingFrequency: string | null;
  amountPaid: string | null;
  amountBilled: string;
  outstanding: number;
  unbilled: number;
  termsAndConditions: string | null;
  inclusions: string[] | null;
  exclusions: string[] | null;
  specialConditions: string | null;
  status: string;
  state: ContractState;
  daysLeft: number | null;
  renewalDue: boolean;
  covers: { labor: boolean; parts: boolean };
  approvedBy: string | null;
  approvedAt: string | null;
  autoRenewal: boolean;
  renewalReminder: number | null;
  renewedFromId: string | null;
  renewedToId: string | null;
  statusReason: string | null;
  remarks: string | null;
  timeline: TimelineEvent[];
  createdBy: string | null;
  createdAt: string;
}

export interface ContractTerms {
  contractType?: string;
  coverageType?: string;
  visitsIncluded?: number;
  responseTimeHours?: number;
  resolutionTimeHours?: number;
  contractValue?: number;
  taxPercent?: number;
  billingFrequency?: string;
  paymentTerms?: string;
  inclusions?: string[];
  exclusions?: string[];
  termsAndConditions?: string;
  specialConditions?: string;
  autoRenewal?: boolean;
  renewalReminder?: number;
  customerContact?: string;
  customerEmail?: string;
  customerPhone?: string;
  billingAddress?: string;
  remarks?: string;
}

export interface ContractInput extends ContractTerms {
  customerId?: string;
  customerName?: string;
  contractType: string;
  coverageType: string;
  startDate: string;
  durationMonths: number;
  contractValue: number;
}

export interface ContractStats {
  total: number;
  byState: Record<string, number>;
  active: number;
  expiring: number;
  liveValue: string;
  outstanding: string;
  visitsUsed: number;
  renewalsDue: number;
}

const base = '/after-sales/service-contracts';

export const contractService = {
  list(params: { state?: string; customerId?: string; search?: string } = {}) {
    return call<ServiceContract[]>(() => apiClient.get(base, { params }), 'Failed to load contracts');
  },
  get(id: string) {
    return call<ServiceContract>(() => apiClient.get(`${base}/${id}`), 'Contract not found');
  },
  create(body: ContractInput) {
    return call<ServiceContract>(() => apiClient.post(base, body), 'Failed to create the contract');
  },
  update(id: string, body: ContractTerms) {
    return call<ServiceContract>(() => apiClient.patch(`${base}/${id}`, body), 'Failed to save the contract');
  },
  activate(id: string) {
    return call<ServiceContract>(() => apiClient.post(`${base}/${id}/activate`), 'Failed to activate');
  },
  suspend(id: string, reason: string) {
    return call<ServiceContract>(() => apiClient.post(`${base}/${id}/suspend`, { reason }), 'Failed to suspend');
  },
  resume(id: string) {
    return call<ServiceContract>(() => apiClient.post(`${base}/${id}/resume`), 'Failed to resume');
  },
  terminate(id: string, reason: string) {
    return call<ServiceContract>(() => apiClient.post(`${base}/${id}/terminate`, { reason }), 'Failed to terminate');
  },
  renew(id: string, body: { priceChangePercent?: number; durationMonths?: number; visitsIncluded?: number }) {
    return call<ServiceContract>(() => apiClient.post(`${base}/${id}/renew`, body), 'Failed to renew');
  },
  recordPayment(id: string, body: { amount: number; reference?: string }) {
    return call<ServiceContract>(() => apiClient.post(`${base}/${id}/payments`, body), 'Failed to record the payment');
  },
  remove(id: string) {
    return call<{ deleted: boolean }>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete');
  },
  statistics() {
    return call<ContractStats>(() => apiClient.get(`${base}/statistics`), 'Failed to load statistics');
  },
};
