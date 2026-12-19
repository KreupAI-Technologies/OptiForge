/**
 * Expense claims, travel requests and travel advances with their approval
 * workflow (the approver must be someone other than whoever raised it):
 *   claim:   draft -> pending -> approved -> paid; pending -> rejected -> resubmitted
 *   trip:    draft -> pending -> approved -> completed; rejected / cancelled
 *   advance: pending -> approved -> disbursed -> settled; rejected
 */
import apiClient from '@/lib/api-client';

export type ClaimStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'paid';
export type TripStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';
export type AdvanceStatus = 'pending' | 'approved' | 'rejected' | 'disbursed' | 'settled';

export interface Claim {
  id: string;
  kind: 'expense' | 'travel' | 'reimbursement' | string;
  claimNumber: string;
  employeeCode?: string;
  employeeName: string;
  department?: string;
  category?: string;
  description?: string;
  amount: number | string;
  advanceAmount?: number | string | null;
  netPayable?: number | string | null;
  destination?: string;
  travelRequestId?: string;
  billDate?: string;
  receiptAttached?: boolean;
  status: ClaimStatus;
  submittedDate?: string;
  approver?: string;
  approvedDate?: string;
  paidDate?: string;
  paymentMethod?: string;
  paymentReference?: string;
  rejectionReason?: string;
  /** Levels already approved under the matching approval rule. */
  approvalLevel?: number;
  approvalTrail?: { level: number; role: string | null; by: string; at: string }[] | null;
  createdBy?: string;
  createdAt: string;
}

export interface Trip {
  id: string;
  requestNumber: string;
  employeeCode?: string;
  employeeName: string;
  department?: string;
  travelType?: string;
  purpose?: string;
  fromLocation?: string;
  toLocation: string;
  startDate: string;
  endDate: string;
  duration?: number;
  estimatedCost?: number | string | null;
  advanceAmount?: number | string | null;
  status: TripStatus;
  submittedDate?: string;
  approver?: string;
  approvedDate?: string;
  rejectionReason?: string;
  createdBy?: string;
}

export interface Advance {
  id: string;
  advanceNumber: string;
  employeeName: string;
  department?: string;
  travelRequestId?: string;
  tripNumber?: string;
  destination?: string;
  travelDates?: string;
  advanceAmount: number | string;
  requestedDate?: string;
  purpose?: string;
  status: AdvanceStatus;
  approver?: string;
  approvedDate?: string;
  disbursedDate?: string;
  paymentReference?: string;
  settledDate?: string;
  expensesSubmitted?: number | string | null;
  balanceAmount?: number | string | null;
  rejectionReason?: string;
}

function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

const arr = <T,>(d: unknown): T[] => (Array.isArray(d) ? (d as T[]) : Array.isArray((d as any)?.data) ? (d as any).data : []);

const C = '/hr/expense-claims';
const T = '/hr/travel-requests';
const A = '/hr/travel-advances';

export const expenseWorkflow = {
  claims: async (filters: { kind?: string; status?: string } = {}) =>
    arr<Claim>(await call(() => apiClient.get(C, { params: filters }), 'Could not load claims')),
  createClaim: (body: Partial<Claim> & { status?: 'draft' | 'pending' }) => call<Claim>(() => apiClient.post(C, body), 'Could not save the claim'),
  updateClaim: (id: string, body: Partial<Claim>) => call<Claim>(() => apiClient.put(`${C}/${id}`, body), 'Could not save the claim'),
  deleteClaim: (id: string) => call(() => apiClient.delete(`${C}/${id}`), 'Could not delete the claim'),
  submitClaim: (id: string) => call<Claim>(() => apiClient.post(`${C}/${id}/submit`, {}), 'Could not submit the claim'),
  approveClaim: (id: string) => call<Claim>(() => apiClient.post(`${C}/${id}/approve`, {}), 'Could not approve the claim'),
  rejectClaim: (id: string, reason: string) => call<Claim>(() => apiClient.post(`${C}/${id}/reject`, { reason }), 'Could not reject the claim'),
  payClaim: (id: string, body: { paymentMethod: string; paymentReference: string; paidDate?: string }) =>
    call<Claim>(() => apiClient.post(`${C}/${id}/pay`, body), 'Could not record the payment'),

  trips: async (status?: string) => arr<Trip>(await call(() => apiClient.get(T, { params: status ? { status } : {} }), 'Could not load travel requests')),
  createTrip: (body: Partial<Trip> & { status?: 'draft' | 'pending' }) => call<Trip>(() => apiClient.post(T, body), 'Could not save the request'),
  updateTrip: (id: string, body: Partial<Trip>) => call<Trip>(() => apiClient.put(`${T}/${id}`, body), 'Could not save the request'),
  deleteTrip: (id: string) => call(() => apiClient.delete(`${T}/${id}`), 'Could not delete the request'),
  submitTrip: (id: string) => call<Trip>(() => apiClient.post(`${T}/${id}/submit`, {}), 'Could not submit the request'),
  approveTrip: (id: string) => call<Trip>(() => apiClient.post(`${T}/${id}/approve`, {}), 'Could not approve the request'),
  rejectTrip: (id: string, reason: string) => call<Trip>(() => apiClient.post(`${T}/${id}/reject`, { reason }), 'Could not reject the request'),
  cancelTrip: (id: string, reason?: string) => call<Trip>(() => apiClient.post(`${T}/${id}/cancel`, { reason }), 'Could not cancel the request'),
  completeTrip: (id: string) => call<Trip>(() => apiClient.post(`${T}/${id}/complete`, {}), 'Could not complete the trip'),

  advances: async (status?: string) =>
    arr<Advance>(await call(() => apiClient.get(A, { params: status ? { status } : {} }), 'Could not load advances')),
  createAdvance: (body: { travelRequestId: string; advanceAmount: number; purpose?: string }) =>
    call<Advance>(() => apiClient.post(A, body), 'Could not request the advance'),
  deleteAdvance: (id: string) => call(() => apiClient.delete(`${A}/${id}`), 'Could not delete the advance'),
  approveAdvance: (id: string) => call<Advance>(() => apiClient.post(`${A}/${id}/approve`, {}), 'Could not approve the advance'),
  rejectAdvance: (id: string, reason: string) => call<Advance>(() => apiClient.post(`${A}/${id}/reject`, { reason }), 'Could not reject the advance'),
  disburseAdvance: (id: string, body: { paymentReference: string; disbursedDate?: string }) =>
    call<Advance>(() => apiClient.post(`${A}/${id}/disburse`, body), 'Could not record the disbursement'),
  settleAdvance: (id: string, expensesSubmitted: number) =>
    call<Advance>(() => apiClient.post(`${A}/${id}/settle`, { expensesSubmitted }), 'Could not settle the advance'),
};

export const CLAIM_CATEGORIES = ['Travel', 'Meals', 'Accommodation', 'Local conveyance', 'Fuel', 'Communication', 'Office supplies', 'Training', 'Medical', 'Other'];
export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = {
  draft: 'Draft',
  pending: 'Awaiting approval',
  approved: 'Approved, to pay',
  rejected: 'Rejected',
  paid: 'Paid',
};
export const TRIP_STATUS_LABEL: Record<TripStatus, string> = {
  draft: 'Draft',
  pending: 'Awaiting approval',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  completed: 'Completed',
};
export const ADVANCE_STATUS_LABEL: Record<AdvanceStatus, string> = {
  pending: 'Awaiting approval',
  approved: 'Approved, to disburse',
  rejected: 'Rejected',
  disbursed: 'Disbursed',
  settled: 'Settled',
};
