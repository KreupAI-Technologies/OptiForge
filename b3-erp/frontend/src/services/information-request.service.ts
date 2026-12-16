/**
 * Customer and lead information requests over /crm/information-requests.
 *
 *   new -> in_progress <-> awaiting_customer -> responded -> closed
 *   responded / closed -> reopened (in_progress); open -> cancelled
 *
 * Responding logs the answer as an interaction on the customer's timeline.
 */
import { apiClient, call } from './crm-api';

export type InformationRequestStatus =
  | 'new'
  | 'in_progress'
  | 'awaiting_customer'
  | 'responded'
  | 'closed'
  | 'cancelled';

export const IR_STATUS_LABEL: Record<InformationRequestStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  awaiting_customer: 'Awaiting customer',
  responded: 'Responded',
  closed: 'Closed',
  cancelled: 'Cancelled',
};

export const IR_TYPES: Array<{ value: string; label: string }> = [
  { value: 'product_info', label: 'Product information' },
  { value: 'pricing', label: 'Pricing' },
  { value: 'technical', label: 'Technical data' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'compliance', label: 'Compliance / certificates' },
  { value: 'delivery', label: 'Delivery / lead time' },
  { value: 'other', label: 'Other' },
];

export const IR_CHANNELS = ['email', 'phone', 'web', 'portal', 'meeting', 'chat', 'other'];
export const IR_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export interface InformationRequest {
  id: string;
  requestNumber: string;
  subject: string;
  description: string | null;
  requestType: string;
  channel: string;
  priority: (typeof IR_PRIORITIES)[number];
  status: InformationRequestStatus;
  customerId: string | null;
  customerName: string | null;
  leadId: string | null;
  leadName: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  assignedTo: string | null;
  dueDate: string | null;
  response: string | null;
  respondedAt: string | null;
  respondedBy: string | null;
  closedAt: string | null;
  closedBy: string | null;
  cancelReason: string | null;
  history: Array<{ at: string; by: string; action: string; from?: string; to?: string; note?: string }>;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  isOverdue: boolean;
}

export interface InformationRequestStats {
  total: number;
  open: number;
  overdue: number;
  byStatus: Record<string, number>;
  averageResponseHours: number | null;
  onTimeRate: number | null;
}

export interface InformationRequestInput {
  subject: string;
  description?: string;
  requestType?: string;
  channel?: string;
  priority?: (typeof IR_PRIORITIES)[number];
  customerId?: string;
  leadId?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  assignedTo?: string;
  dueDate?: string;
}

const base = '/crm/information-requests';

export const informationRequestService = {
  list(params: { status?: string; customerId?: string; leadId?: string; search?: string } = {}) {
    return call<InformationRequest[]>(() => apiClient.get(base, { params }), 'Failed to load information requests');
  },
  stats() {
    return call<InformationRequestStats>(() => apiClient.get(`${base}/stats`), 'Failed to load statistics');
  },
  get(id: string) {
    return call<InformationRequest>(() => apiClient.get(`${base}/${id}`), 'Information request not found');
  },
  create(body: InformationRequestInput) {
    return call<InformationRequest>(() => apiClient.post(base, body), 'Failed to create the request');
  },
  update(id: string, body: Partial<InformationRequestInput>) {
    return call<InformationRequest>(() => apiClient.put(`${base}/${id}`, body), 'Failed to save the request');
  },
  remove(id: string) {
    return call<{ deleted: boolean }>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete the request');
  },
  assign(id: string, assignedTo: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/assign`, { assignedTo }), 'Failed to assign');
  },
  start(id: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/start`), 'Failed to start');
  },
  awaitCustomer(id: string, note: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/await-customer`, { note }), 'Failed to update');
  },
  respond(id: string, response: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/respond`, { response }), 'Failed to record the response');
  },
  close(id: string, note?: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/close`, { note }), 'Failed to close');
  },
  reopen(id: string, note: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/reopen`, { note }), 'Failed to reopen');
  },
  cancel(id: string, reason: string) {
    return call<InformationRequest>(() => apiClient.post(`${base}/${id}/cancel`, { reason }), 'Failed to cancel');
  },
};
