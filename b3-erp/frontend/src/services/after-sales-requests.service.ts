/**
 * After-sales service requests over /after-sales/service-requests: the
 * lifecycle (open -> acknowledged -> in progress <-> on hold -> resolved ->
 * closed, reopen, cancel), SLA tracking against the company's SLA policies,
 * and escalations (manual, or automatic from the policy's steps).
 */
import { apiClient, call } from './crm-api';

export type SrStatus = 'open' | 'acknowledged' | 'in_progress' | 'on_hold' | 'resolved' | 'closed' | 'cancelled';
export type SrPriority = 'critical' | 'high' | 'medium' | 'low';
export type SlaState = 'on_track' | 'at_risk' | 'breached' | 'met' | 'paused';

export const SR_STATUS_LABEL: Record<SrStatus, string> = {
  open: 'Open',
  acknowledged: 'Acknowledged',
  in_progress: 'In progress',
  on_hold: 'On hold',
  resolved: 'Resolved',
  closed: 'Closed',
  cancelled: 'Cancelled',
};
export const SR_STATUS_TONE: Record<SrStatus, string> = {
  open: 'bg-blue-100 text-blue-700',
  acknowledged: 'bg-indigo-100 text-indigo-700',
  in_progress: 'bg-amber-100 text-amber-700',
  on_hold: 'bg-purple-100 text-purple-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
};
export const SLA_LABEL: Record<SlaState, string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  breached: 'Breached',
  met: 'Met',
  paused: 'n/a',
};
export const SLA_TONE: Record<SlaState, string> = {
  on_track: 'text-green-700 bg-green-50',
  at_risk: 'text-amber-700 bg-amber-50',
  breached: 'text-red-700 bg-red-50',
  met: 'text-green-700 bg-green-50',
  paused: 'text-gray-500 bg-gray-50',
};
export const SR_PRIORITIES: SrPriority[] = ['critical', 'high', 'medium', 'low'];
export const SR_TYPES = [
  'repair',
  'breakdown',
  'installation',
  'preventive_maintenance',
  'inspection',
  'consultation',
  'training',
  'complaint',
];
export const SR_CHANNELS = ['phone', 'email', 'web_portal', 'mobile_app', 'whatsapp', 'chat', 'walk_in'];

export interface ServiceRequestEvent {
  id: string;
  action: string;
  previousStatus: string | null;
  newStatus: string | null;
  notes: string | null;
  performedBy: string | null;
  performedAt: string;
}

export interface ServiceRequest {
  id: string;
  requestNumber: string;
  subject: string;
  issueDescription: string;
  serviceType: string;
  channel: string | null;
  priority: SrPriority;
  status: SrStatus;
  customerId: string | null;
  customerName: string;
  customerContact: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  serviceAddress: string | null;
  productName: string | null;
  serialNumber: string | null;
  issueCategory: string | null;
  slaPolicyId: string | null;
  slaResponseDue: string | null;
  slaResolutionDue: string | null;
  responseBreached: boolean;
  slaBreached: boolean;
  slaStatus: SlaState;
  hoursToResolutionDue: number | null;
  responseTimeHours: number | null;
  resolutionTimeHours: number | null;
  isOverdue: boolean;
  assignedTechnician: string | null;
  assignedTeam: string | null;
  assignedAt: string | null;
  scheduledDate: string | null;
  escalationLevel: number;
  escalatedTo: string | null;
  escalatedAt: string | null;
  escalationReason: string | null;
  diagnosisNotes: string | null;
  rootCause: string | null;
  resolution: string | null;
  partsUsed: Array<{ partNumber?: string; description: string; quantity: number }> | null;
  laborHours: string | null;
  acknowledgedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  closedAt: string | null;
  closureNotes: string | null;
  onHoldReason: string | null;
  cancellationReason: string | null;
  isBillable: boolean;
  warrantyId: string | null;
  contractId: string | null;
  customerRating: number | null;
  customerFeedback: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  history?: ServiceRequestEvent[];
}

export interface ServiceRequestInput {
  customerId?: string;
  customerName?: string;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;
  serviceAddress?: string;
  priority?: SrPriority;
  serviceType?: string;
  channel?: string;
  subject: string;
  description?: string;
  issueCategory?: string;
  productName?: string;
  serialNumber?: string;
  preferredServiceDate?: string;
  billable?: boolean;
}

export interface SlaPolicy {
  id: string;
  slaCode: string;
  slaName: string;
  description: string | null;
  priority: SrPriority;
  serviceType: string | null;
  responseTimeHours: number;
  resolutionTimeHours: number;
  resolutionBusinessHours: boolean;
  escalationRules: Array<{ level: number; atPercent: number; notifyTo?: string }> | null;
  isActive: boolean;
}

export interface SlaDashboard {
  totalRequests: number;
  openRequests: number;
  atRisk: number;
  breachedOpen: number;
  escalatedOpen: number;
  responseBreaches: number;
  slaComplianceRate: number | null;
  responseComplianceRate: number | null;
  averageResponseHours: number;
  averageResolutionHours: number;
  byPriority: Record<string, { total: number; open: number; breached: number; compliance: number | null }>;
  byStatus: Record<string, number>;
  watchList: ServiceRequest[];
}

const base = '/after-sales/service-requests';

export const afterSalesRequests = {
  list(params: { status?: string; priority?: string; slaStatus?: string; escalated?: boolean; customerId?: string; search?: string } = {}) {
    return call<ServiceRequest[]>(() => apiClient.get(base, { params }), 'Failed to load service requests');
  },
  get(id: string) {
    return call<ServiceRequest>(() => apiClient.get(`${base}/${id}`), 'Service request not found');
  },
  create(body: ServiceRequestInput) {
    return call<ServiceRequest>(() => apiClient.post(base, body), 'Failed to create the service request');
  },
  update(id: string, body: Partial<ServiceRequestInput> & { scheduledDate?: string; diagnosisNotes?: string }) {
    return call<ServiceRequest>(() => apiClient.patch(`${base}/${id}`, body), 'Failed to save the service request');
  },
  remove(id: string) {
    return call<{ deleted: boolean }>(() => apiClient.delete(`${base}/${id}`), 'Failed to delete');
  },
  acknowledge(id: string, note?: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/acknowledge`, { note }), 'Failed to acknowledge');
  },
  assign(id: string, body: { technician: string; team?: string; scheduledDate?: string }) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/assign`, body), 'Failed to assign');
  },
  start(id: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/start`), 'Failed to start work');
  },
  hold(id: string, note: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/hold`, { note }), 'Failed to put on hold');
  },
  resume(id: string, note?: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/resume`, { note }), 'Failed to resume');
  },
  resolve(id: string, body: { resolution: string; rootCause?: string; laborHours?: number; partsUsed?: Array<{ partNumber?: string; description: string; quantity: number }> }) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/resolve`, body), 'Failed to resolve');
  },
  close(id: string, body: { closureNotes?: string; customerRating?: number; customerFeedback?: string }) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/close`, body), 'Failed to close');
  },
  reopen(id: string, note: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/reopen`, { note }), 'Failed to reopen');
  },
  escalate(id: string, reason: string, escalateTo?: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/escalate`, { reason, escalateTo }), 'Failed to escalate');
  },
  cancel(id: string, note: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/cancel`, { note }), 'Failed to cancel');
  },
  addNote(id: string, note: string) {
    return call<ServiceRequest>(() => apiClient.post(`${base}/${id}/notes`, { note }), 'Failed to add the note');
  },
  slaDashboard() {
    return call<SlaDashboard>(() => apiClient.get(`${base}/sla-dashboard`), 'Failed to load the SLA dashboard');
  },
  runEscalations() {
    return call<{ checked: number; escalated: string[]; breachesFlagged: number }>(
      () => apiClient.post(`${base}/escalations/run`),
      'Failed to run escalations',
    );
  },
  policies() {
    return call<{ policies: SlaPolicy[]; defaults: Record<SrPriority, { response: number; resolution: number }> }>(
      () => apiClient.get(`${base}/sla-policies`),
      'Failed to load SLA policies',
    );
  },
  savePolicy(id: string | null, body: { name: string; description?: string; priority: SrPriority; serviceType?: string; responseTimeHours: number; resolutionTimeHours: number; businessHours?: boolean; escalationRules?: Array<{ level: number; atPercent: number; notifyTo?: string }>; isActive?: boolean }) {
    return call<SlaPolicy>(
      () => (id ? apiClient.put(`${base}/sla-policies/${id}`, body) : apiClient.post(`${base}/sla-policies`, body)),
      'Failed to save the SLA policy',
    );
  },
  removePolicy(id: string) {
    return call<{ deleted?: boolean; deactivated?: boolean }>(() => apiClient.delete(`${base}/sla-policies/${id}`), 'Failed to remove the policy');
  },
};

export const fmtDateTime = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-';
export const humanise = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '-');
