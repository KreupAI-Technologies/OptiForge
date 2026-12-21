/**
 * HR safety management (/hr/safety-trainings: policies, safety training,
 * committee) and occupational health (/hr/safety-wellness: checkups,
 * wellness programmes, exposure monitoring, ergonomics).
 */
import apiClient from '@/lib/api-client';

export { apiError } from '@/services/safety-incidents.service';

const list = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

export const POLICY_CATEGORIES = ['Operational Safety', 'Emergency Response', 'Health & Wellness', 'Compliance', 'Environmental', 'Other'];
export const TRAINING_CATEGORIES = ['Induction', 'Fire safety', 'First aid', 'Machine safety', 'Electrical', 'Chemical handling', 'Working at height', 'Forklift', 'Other'];
export const COMMITTEE_ROLES = ['Chairperson', 'Secretary', 'Management representative', 'Worker representative', 'Safety officer', 'Medical officer', 'Member'];

export interface ManagementRecord {
  id: string;
  recordType: 'policy' | 'training' | 'committee' | 'committee-meeting' | 'committee-action' | 'procedure' | string;
  code?: string | null;
  title?: string | null;
  category?: string | null;
  trainer?: string | null;
  department?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  participants?: number | null;
  duration?: string | null;
  memberName?: string | null;
  role?: string | null;
  version?: string | null;
  effectiveDate?: string | null;
  reviewDate?: string | null;
  owner?: string | null;
  compliancePercent?: number | string | null;
  description?: string | null;
  status: string;
  remarks?: string | null;
  meta?: Record<string, any> | null;
}

export interface PolicyInput {
  title: string;
  category: string;
  owner: string;
  description?: string;
  reviewEveryMonths?: number;
}

const T = '/hr/safety-trainings';

export const SafetyManagementService = {
  async list(recordType: string, status?: string): Promise<ManagementRecord[]> {
    return list<ManagementRecord>((await apiClient.get(T, { params: { recordType, status } })).data);
  },
  async createPolicy(body: PolicyInput): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/policies`, body)).data;
  },
  async updatePolicy(id: string, body: PolicyInput): Promise<ManagementRecord> {
    return (await apiClient.put<ManagementRecord>(`${T}/policies/${id}`, body)).data;
  },
  async publishPolicy(id: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/policies/${id}/publish`)).data;
  },
  async revisePolicy(id: string, changeNote: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/policies/${id}/revise`, { changeNote })).data;
  },
  async acknowledgePolicy(id: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/policies/${id}/acknowledge`)).data;
  },
  async retire(id: string, reason: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/${id}/retire`, { reason })).data;
  },
  async scheduleTraining(body: {
    title: string;
    category: string;
    memberName: string;
    department?: string;
    trainer: string;
    scheduledDate: string;
    validityMonths?: number;
    duration?: string;
  }): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/sessions`, body)).data;
  },
  async completeTraining(id: string, body: { completedDate?: string; passed: boolean; score?: number; certificateNo?: string }): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/sessions/${id}/complete`, body)).data;
  },
  async cancelTraining(id: string, reason: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/sessions/${id}/cancel`, { reason })).data;
  },
  async addMember(body: { memberName: string; role: string; department?: string; termEnds: string }): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/committee/members`, body)).data;
  },
  async endTerm(id: string, reason: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/committee/members/${id}/end-term`, { reason })).data;
  },
  async scheduleMeeting(body: { title: string; scheduledDate: string; time?: string; room?: string; agenda?: string }): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/committee/meetings`, body)).data;
  },
  async recordMinutes(
    id: string,
    body: { minutes: string; attendees: string[]; actions?: Array<{ title: string; owner: string; due: string; priority: string }> },
  ): Promise<{ meeting: ManagementRecord; actions: ManagementRecord[] }> {
    return (await apiClient.post(`${T}/committee/meetings/${id}/minutes`, body)).data;
  },
  async completeAction(id: string, note?: string): Promise<ManagementRecord> {
    return (await apiClient.post<ManagementRecord>(`${T}/committee/actions/${id}/complete`, { note })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`${T}/${id}`);
  },
};

// ---- Occupational health and wellness ------------------------------------------

export const CHECKUP_TYPES = ['Pre-employment', 'Annual', 'Periodic (exposure)', 'Return to work', 'Vision', 'Audiometry', 'Lung function'];
export const FITNESS = ['Fit', 'Fit with restrictions', 'Temporarily unfit', 'Unfit'];
export const PROGRAM_CATEGORIES = ['Physical fitness', 'Mental health', 'Nutrition', 'Smoking cessation', 'Ergonomics', 'Health screening', 'Other'];
export const EXPOSURE_TYPES = ['Noise', 'Dust', 'Fumes', 'Chemical vapour', 'Heat', 'Vibration', 'Radiation', 'Lighting'];

export interface WellnessRecord {
  id: string;
  recordType: 'checkup' | 'program' | 'occupational' | 'ergonomics' | string;
  code?: string | null;
  title?: string | null;
  category?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  department?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  provider?: string | null;
  result?: string | null;
  riskLevel?: string | null;
  participants?: number | null;
  score?: number | null;
  exposureType?: string | null;
  nextDue?: string | null;
  description?: string | null;
  status: string;
  remarks?: string | null;
  meta?: Record<string, any> | null;
}

const W = '/hr/safety-wellness';

export const SafetyWellnessService = {
  async list(recordType: string, status?: string): Promise<WellnessRecord[]> {
    return list<WellnessRecord>((await apiClient.get(W, { params: { recordType, status } })).data);
  },
  async scheduleCheckup(body: { employeeName: string; employeeId?: string; department?: string; category: string; scheduledDate: string; provider: string }): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/checkups`, body)).data;
  },
  async recordCheckup(id: string, body: { completedDate?: string; result: string; restrictions?: string; nextDueMonths: number }): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/checkups/${id}/result`, body)).data;
  },
  async cancel(id: string, reason: string): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/${id}/cancel`, { reason })).data;
  },
  async createProgram(body: { title: string; category: string; scheduledDate: string; endDate: string; provider?: string; capacity?: number; description?: string }): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/programs`, body)).data;
  },
  async enroll(id: string, employeeName?: string): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/programs/${id}/enroll`, employeeName ? { employeeName } : {})).data;
  },
  async withdraw(id: string, employeeName?: string): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/programs/${id}/withdraw`, employeeName ? { employeeName } : {})).data;
  },
  async closeProgram(id: string): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/programs/${id}/close`)).data;
  },
  async recordExposure(body: { exposureType: string; title: string; department?: string; value: number; limit: number; unit: string; measuredOn?: string; provider?: string }): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/exposures`, body)).data;
  },
  async resolveExposure(id: string, action: string): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/exposures/${id}/resolve`, { action })).data;
  },
  async scheduleErgo(body: { employeeName: string; department?: string; title: string; scheduledDate: string; provider: string }): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/ergonomics`, body)).data;
  },
  async recordErgo(id: string, body: { score: number; recommendations: string[] }): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/ergonomics/${id}/result`, body)).data;
  },
  async recommendationDone(id: string, index: number, note?: string): Promise<WellnessRecord> {
    return (await apiClient.post<WellnessRecord>(`${W}/ergonomics/${id}/recommendations/${index}/done`, { note })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`${W}/${id}`);
  },
};
