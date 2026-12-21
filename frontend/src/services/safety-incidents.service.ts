/**
 * Safety incidents over /hr/safety-incidents: reported -> investigating
 * (investigator named) -> action-pending (root cause and corrective /
 * preventive actions recorded) -> closed (every action done, not by the
 * reporter).
 */
import apiClient from '@/lib/api-client';

export type IncidentStatus = 'reported' | 'investigating' | 'action-pending' | 'closed';

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  reported: 'Awaiting investigation',
  investigating: 'Under investigation',
  'action-pending': 'Corrective actions open',
  closed: 'Closed',
};

export const INCIDENT_TYPES = ['injury', 'near-miss', 'property-damage', 'fire', 'spill', 'environmental', 'other'] as const;
export const INCIDENT_SEVERITIES = ['minor', 'moderate', 'serious', 'critical'] as const;

export interface CorrectiveAction {
  action: string;
  owner: string;
  dueDate: string;
  kind: 'corrective' | 'preventive';
  done: boolean;
  doneAt?: string | null;
  doneBy?: string | null;
  note?: string | null;
}

export interface Incident {
  id: string;
  incidentNumber: string;
  reportedDate: string;
  incidentDate: string;
  incidentTime?: string | null;
  location: string;
  department?: string | null;
  severity: string;
  type: string;
  description: string;
  reportedBy?: string | null;
  employeeInvolved?: string | null;
  witnessCount?: number | null;
  status: IncidentStatus;
  investigator?: string | null;
  rootCause?: string | null;
  daysLost?: number | null;
  medicalAttention?: boolean;
  immediateAction?: string | null;
  correctiveActions?: CorrectiveAction[] | null;
  closedAt?: string | null;
  closedBy?: string | null;
  createdAt?: string;
}

export interface NewIncident {
  incidentDate: string;
  incidentTime?: string;
  location: string;
  department?: string;
  severity: string;
  type: string;
  description: string;
  employeeInvolved?: string;
  witnessCount?: number;
  medicalAttention?: boolean;
  daysLost?: number;
  immediateAction?: string;
}

export const SafetyIncidentsService = {
  async list(filter: { status?: string; type?: string } = {}): Promise<Incident[]> {
    const { data } = await apiClient.get<Incident[]>('/hr/safety-incidents', { params: filter });
    return Array.isArray(data) ? data : [];
  },
  async report(body: NewIncident): Promise<Incident> {
    return (await apiClient.post<Incident>('/hr/safety-incidents', body)).data;
  },
  async investigate(id: string, investigator: string): Promise<Incident> {
    return (await apiClient.post<Incident>(`/hr/safety-incidents/${id}/investigate`, { investigator })).data;
  },
  async findings(
    id: string,
    body: { rootCause: string; daysLost?: number; actions: Array<{ action: string; owner: string; dueDate: string; kind?: string }> },
  ): Promise<Incident> {
    return (await apiClient.post<Incident>(`/hr/safety-incidents/${id}/findings`, body)).data;
  },
  async completeAction(id: string, index: number, note?: string): Promise<Incident> {
    return (await apiClient.post<Incident>(`/hr/safety-incidents/${id}/actions/${index}/complete`, { note })).data;
  },
  async close(id: string): Promise<Incident> {
    return (await apiClient.post<Incident>(`/hr/safety-incidents/${id}/close`)).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/safety-incidents/${id}`);
  },
};

export function apiError(e: unknown, fallback: string): string {
  const msg = (e as any)?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join('; ');
  if (typeof msg === 'string') return msg;
  return e instanceof Error ? e.message : fallback;
}

// ---- Inspections and audits (/hr/safety-inspections) ----------------------

export type InspectionStatus = 'scheduled' | 'completed' | 'cancelled';
export type FindingStatus = 'open' | 'resolved' | 'closed';

export interface InspectionRecord {
  id: string;
  recordType: string;
  code?: string | null;
  title: string;
  auditType?: string | null;
  area?: string | null;
  department?: string | null;
  auditor?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  frequency?: string | null;
  severity?: string | null;
  priority?: string | null;
  assignedTo?: string | null;
  dueDate?: string | null;
  score?: number | string | null;
  findingsCount?: number | null;
  description?: string | null;
  status: string;
  remarks?: string | null;
  meta?: Record<string, any> | null;
}

export interface FindingInput {
  title: string;
  severity: string;
  assignedTo: string;
  dueDate: string;
  description?: string;
}

export const SafetyInspectionsService = {
  async list(recordType: string, status?: string): Promise<InspectionRecord[]> {
    const { data } = await apiClient.get<InspectionRecord[]>('/hr/safety-inspections', { params: { recordType, status } });
    return Array.isArray(data) ? data : [];
  },
  async schedule(body: {
    title: string;
    auditType: string;
    area: string;
    department?: string;
    auditor: string;
    scheduledDate: string;
    frequency?: string;
    priority?: string;
    description?: string;
  }): Promise<InspectionRecord> {
    return (await apiClient.post<InspectionRecord>('/hr/safety-inspections/schedule', body)).data;
  },
  async complete(
    id: string,
    body: { score: number; completedDate?: string; remarks?: string; findings: FindingInput[] },
  ): Promise<{ inspection: InspectionRecord; findings: InspectionRecord[] }> {
    return (await apiClient.post(`/hr/safety-inspections/${id}/complete`, body)).data;
  },
  async cancel(id: string, reason: string): Promise<InspectionRecord> {
    return (await apiClient.post<InspectionRecord>(`/hr/safety-inspections/${id}/cancel`, { reason })).data;
  },
  async resolve(id: string, correction: string): Promise<InspectionRecord> {
    return (await apiClient.post<InspectionRecord>(`/hr/safety-inspections/${id}/resolve`, { correction })).data;
  },
  async verify(id: string, accepted: boolean, note?: string): Promise<InspectionRecord> {
    return (await apiClient.post<InspectionRecord>(`/hr/safety-inspections/${id}/verify`, { accepted, note })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/safety-inspections/${id}`);
  },
};
