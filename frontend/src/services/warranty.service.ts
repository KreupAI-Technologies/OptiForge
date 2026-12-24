/**
 * After-sales warranties and warranty claims over /after-sales/warranties.
 * A claim is accepted only inside the warranty period and its claim limits;
 * approval is capped by what the coverage pays and the value cap left.
 */
import { apiClient, call } from './crm-api';
import { currencySign } from '@/lib/currency';

export type WarrantyState = 'active' | 'expiring' | 'expired' | 'void';
export type ClaimStatus = 'submitted' | 'under_review' | 'approved' | 'rejected' | 'closed';

export const WARRANTY_STATE_LABEL: Record<WarrantyState, string> = {
  active: 'Active',
  expiring: 'Expiring soon',
  expired: 'Expired',
  void: 'Void',
};
export const WARRANTY_STATE_TONE: Record<WarrantyState, string> = {
  active: 'bg-green-100 text-green-700',
  expiring: 'bg-amber-100 text-amber-700',
  expired: 'bg-gray-100 text-gray-700',
  void: 'bg-red-100 text-red-700',
};
export const CLAIM_LABEL: Record<ClaimStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  approved: 'Approved',
  rejected: 'Rejected',
  closed: 'Closed',
};
export const CLAIM_TONE: Record<ClaimStatus, string> = {
  submitted: 'bg-blue-100 text-blue-700',
  under_review: 'bg-amber-100 text-amber-700',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  closed: 'bg-gray-100 text-gray-700',
};
export const WARRANTY_COVERAGE = ['comprehensive', 'parts_only', 'labor_only', 'limited'];
export const COVERAGE_HINT: Record<string, string> = {
  comprehensive: 'parts, labour and other costs',
  parts_only: 'parts only',
  labor_only: 'labour only',
  limited: 'parts and labour',
};
export const CLAIM_RESOLUTIONS = ['repair', 'replace', 'refund', 'credit_note'];

export interface TimelineEvent {
  at: string;
  by: string;
  action: string;
  note?: string | null;
}

export interface Warranty {
  id: string;
  warrantyNumber: string;
  serialNumber: string;
  productName: string;
  productCode: string | null;
  customerId: string | null;
  customerName: string;
  customerContact: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  purchaseDate: string;
  purchaseInvoice: string | null;
  dealerName: string | null;
  warrantyTypeName: string | null;
  warrantyStartDate: string;
  warrantyEndDate: string;
  extendedWarrantyEnd: string | null;
  extensionCost: string | null;
  coverEnd: string;
  durationMonths: number;
  coverageType: string;
  maxClaimsAllowed: number | null;
  claimsUsed: number;
  maxClaimAmount: string | null;
  amountClaimed: string | null;
  exclusions: string[] | null;
  status: string;
  state: WarrantyState;
  daysLeft: number | null;
  claimsLeft: number | null;
  amountLeft: number | null;
  voidReason: string | null;
  isTransferred: boolean;
  transferredFrom: string | null;
  transferredTo: string | null;
  transferDate: string | null;
  registeredBy: string | null;
  remarks: string | null;
  timeline: TimelineEvent[];
  createdAt: string;
  claims?: WarrantyClaim[];
}

export interface ClaimPart {
  partNumber?: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface WarrantyClaim {
  id: string;
  claimNumber: string;
  claimDate: string;
  warrantyId: string;
  warrantyNumber: string | null;
  serialNumber: string | null;
  productName: string | null;
  customerName: string;
  serviceRequestId: string | null;
  failureDate: string | null;
  issueDescription: string;
  defectType: string | null;
  failureMode: string | null;
  investigationNotes: string | null;
  rootCause: string | null;
  isManufacturerDefect: boolean | null;
  resolutionType: string | null;
  resolution: string | null;
  partsReplaced: ClaimPart[] | null;
  partsCost: string | null;
  laborCost: string | null;
  otherCosts: string | null;
  totalClaimValue: string | null;
  coveredAmount: string | null;
  approvedAmount: string | null;
  status: ClaimStatus;
  rejectionReason: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  approvalNotes: string | null;
  vendorClaimNumber: string | null;
  vendorClaimAmount: string | null;
  ageDays: number;
  createdBy: string | null;
  timeline: TimelineEvent[];
  warranty?: Warranty | null;
}

export interface WarrantyInput {
  customerId?: string;
  customerName?: string;
  customerContact?: string;
  customerPhone?: string;
  customerEmail?: string;
  productName: string;
  productCode?: string;
  serialNumber: string;
  purchaseDate: string;
  warrantyStartDate?: string;
  durationMonths: number;
  coverageType: string;
  warrantyTypeName?: string;
  maxClaimsAllowed?: number;
  maxClaimAmount?: number;
  purchaseInvoice?: string;
  dealerName?: string;
  exclusions?: string[];
  remarks?: string;
}

export interface WarrantyStats {
  total: number;
  active: number;
  expiring: number;
  expired: number;
  void: number;
  claims: number;
  claimsByStatus: Record<string, number>;
  pendingClaims: number;
  approvalRate: number | null;
  approvedValue: string;
}

const base = '/after-sales/warranties';

export const warrantyService = {
  list(params: { state?: string; customerId?: string; search?: string } = {}) {
    return call<Warranty[]>(() => apiClient.get(base, { params }), 'Failed to load warranties');
  },
  get(id: string) {
    return call<Warranty>(() => apiClient.get(`${base}/${id}`), 'Warranty not found');
  },
  create(body: WarrantyInput) {
    return call<Warranty>(() => apiClient.post(base, body), 'Failed to register the warranty');
  },
  update(id: string, body: Partial<Pick<WarrantyInput, 'customerContact' | 'customerPhone' | 'customerEmail' | 'coverageType' | 'maxClaimsAllowed' | 'maxClaimAmount' | 'dealerName' | 'exclusions' | 'remarks'>>) {
    return call<Warranty>(() => apiClient.patch(`${base}/${id}`, body), 'Failed to save the warranty');
  },
  extend(id: string, body: { months: number; cost?: number; note?: string }) {
    return call<Warranty>(() => apiClient.post(`${base}/${id}/extend`, body), 'Failed to extend');
  },
  transfer(id: string, body: { customerId?: string; customerName?: string; reason: string }) {
    return call<Warranty>(() => apiClient.post(`${base}/${id}/transfer`, body), 'Failed to transfer');
  },
  void(id: string, reason: string) {
    return call<Warranty>(() => apiClient.post(`${base}/${id}/void`, { reason }), 'Failed to void');
  },
  remove(id: string) {
    return call<{ deleted: boolean }>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete');
  },
  statistics() {
    return call<WarrantyStats>(() => apiClient.get(`${base}/statistics`), 'Failed to load statistics');
  },
  coverage(serialNumber: string, date?: string) {
    return call<{ covered: boolean; warranty: Warranty | null; reason: string | null }>(
      () => apiClient.get(`${base}/coverage`, { params: { serialNumber, date } }),
      'Failed to check coverage',
    );
  },
  claims(params: { status?: string; warrantyId?: string; customerId?: string; search?: string } = {}) {
    return call<WarrantyClaim[]>(() => apiClient.get(`${base}/claims`, { params }), 'Failed to load claims');
  },
  claim(id: string) {
    return call<WarrantyClaim>(() => apiClient.get(`${base}/claims/${id}`), 'Claim not found');
  },
  createClaim(warrantyId: string, body: { issueDescription: string; failureDate?: string; defectType?: string; failureMode?: string; serviceRequestId?: string; partsReplaced?: ClaimPart[]; laborCost?: number; otherCosts?: number }) {
    return call<WarrantyClaim>(() => apiClient.post(`${base}/${warrantyId}/claims`, body), 'Failed to file the claim');
  },
  review(id: string, body: { investigationNotes?: string; rootCause?: string; isManufacturerDefect?: boolean }) {
    return call<WarrantyClaim>(() => apiClient.post(`${base}/claims/${id}/review`, body), 'Failed to save the review');
  },
  approve(id: string, body: { approvedAmount?: number; notes?: string }) {
    return call<WarrantyClaim>(() => apiClient.post(`${base}/claims/${id}/approve`, body), 'Failed to approve');
  },
  reject(id: string, reason: string) {
    return call<WarrantyClaim>(() => apiClient.post(`${base}/claims/${id}/reject`, { reason }), 'Failed to reject');
  },
  close(id: string, body: { resolutionType: string; resolution: string; vendorClaimNumber?: string; vendorClaimAmount?: number }) {
    return call<WarrantyClaim>(() => apiClient.post(`${base}/claims/${id}/close`, body), 'Failed to close');
  },
};

export const fmtDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
export const fmtDateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
export const fmtMoney = (v: string | number | null | undefined) =>
  v == null ? '-' : `${currencySign()}${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const humanise = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '-');
export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function downloadCsv(name: string, head: string[], rows: unknown[][]) {
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const blob = new Blob([[head.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${isoDay()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
