/**
 * HR safety workflows: PPE store and issue register (/hr/safety-ppe),
 * emergency drills, plans and contacts (/hr/safety-drills) and hazard
 * identification / risk assessment (/hr/safety-hazards).
 */
import apiClient from '@/lib/api-client';

export { apiError } from '@/services/safety-incidents.service';

const list = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : []);

// ---- PPE -------------------------------------------------------------------

export const PPE_CATEGORIES = ['Head', 'Eye & face', 'Hearing', 'Respiratory', 'Hand', 'Foot', 'Body', 'Fall protection', 'Other'];
export const PPE_CONDITIONS = ['New', 'Good', 'Fair', 'Poor', 'Damaged'];

export interface PpeRecord {
  id: string;
  recordType: 'stock' | 'issue' | string;
  itemCode?: string | null;
  itemName: string;
  category?: string | null;
  size?: string | null;
  quantity?: number | null;
  inStock?: number | null;
  reorderLevel?: number | null;
  employeeId?: string | null;
  employeeName?: string | null;
  department?: string | null;
  issuedDate?: string | null;
  nextReplacement?: string | null;
  condition?: string | null;
  supplier?: string | null;
  status: string;
  remarks?: string | null;
  meta?: Record<string, any> | null;
}

export interface NewPpeItem {
  itemName: string;
  category: string;
  size?: string;
  reorderLevel: number;
  openingStock?: number;
  supplier?: string;
  leadTimeDays?: number;
  replaceEveryDays?: number;
  unitCost?: number;
}

export const SafetyPpeService = {
  async list(recordType: 'stock' | 'issue', status?: string): Promise<PpeRecord[]> {
    return list<PpeRecord>((await apiClient.get('/hr/safety-ppe', { params: { recordType, status } })).data);
  },
  async addItem(body: NewPpeItem): Promise<PpeRecord> {
    return (await apiClient.post<PpeRecord>('/hr/safety-ppe/items', body)).data;
  },
  async updateItem(id: string, body: Partial<Omit<NewPpeItem, 'openingStock'>>): Promise<PpeRecord> {
    return (await apiClient.put<PpeRecord>(`/hr/safety-ppe/items/${id}`, body)).data;
  },
  async receive(id: string, body: { quantity: number; reference?: string; supplier?: string }): Promise<PpeRecord> {
    return (await apiClient.post<PpeRecord>(`/hr/safety-ppe/items/${id}/receive`, body)).data;
  },
  async issue(body: {
    stockId: string;
    employeeId?: string;
    employeeName: string;
    department?: string;
    quantity?: number;
    replaceBy?: string;
    remarks?: string;
  }): Promise<PpeRecord> {
    return (await apiClient.post<PpeRecord>('/hr/safety-ppe/issue', body)).data;
  },
  async returnIssue(id: string, condition: string, note?: string): Promise<PpeRecord> {
    return (await apiClient.post<PpeRecord>(`/hr/safety-ppe/${id}/return`, { condition, note })).data;
  },
  async lost(id: string, note: string): Promise<PpeRecord> {
    return (await apiClient.post<PpeRecord>(`/hr/safety-ppe/${id}/lost`, { note })).data;
  },
  async replace(id: string, condition: string, reason: string): Promise<{ returned: PpeRecord; issued: PpeRecord }> {
    return (await apiClient.post(`/hr/safety-ppe/${id}/replace`, { condition, reason })).data;
  },
  async condition(id: string, condition: string, note?: string): Promise<PpeRecord> {
    return (await apiClient.post<PpeRecord>(`/hr/safety-ppe/${id}/condition`, { condition, note })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/safety-ppe/${id}`);
  },
};

// ---- Emergency -------------------------------------------------------------

export const DRILL_TYPES = ['Fire evacuation', 'Chemical spill', 'Gas leak', 'Earthquake', 'Medical emergency', 'Bomb threat', 'Power failure', 'Other'];
export const DRILL_RATINGS = ['Exceeds Expectations', 'Satisfactory', 'Needs Improvement', 'Unsatisfactory'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

export interface EmergencyRecord {
  id: string;
  recordType: 'drill' | 'plan' | 'contact' | string;
  code?: string | null;
  name?: string | null;
  drillType?: string | null;
  location?: string | null;
  department?: string | null;
  conductedDate?: string | null;
  scheduledDate?: string | null;
  participants?: number | null;
  duration?: string | null;
  coordinator?: string | null;
  contactName?: string | null;
  role?: string | null;
  phone?: string | null;
  serviceType?: string | null;
  effectiveness?: string | null;
  description?: string | null;
  status: string;
  remarks?: string | null;
  meta?: Record<string, any> | null;
}

export interface PlanInput {
  name: string;
  scenario: string;
  priority: string;
  coordinators: string[];
  steps: string[];
  reviewEveryMonths?: number;
  assemblyPoint?: string;
}

export interface ContactInput {
  kind: 'internal' | 'external';
  contactName: string;
  role: string;
  department?: string;
  phone: string;
  altPhone?: string;
  ext?: string;
  available24x7?: boolean;
  availability?: string;
}

export const SafetyEmergencyService = {
  async list(recordType: 'drill' | 'plan' | 'contact', status?: string): Promise<EmergencyRecord[]> {
    return list<EmergencyRecord>((await apiClient.get('/hr/safety-drills', { params: { recordType, status } })).data);
  },
  async scheduleDrill(body: {
    drillType: string;
    location: string;
    department?: string;
    scheduledDate: string;
    startTime?: string;
    coordinator: string;
    expectedParticipants?: number;
    planId?: string;
    description?: string;
  }): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>('/hr/safety-drills/drills', body)).data;
  },
  async completeDrill(
    id: string,
    body: {
      conductedDate?: string;
      participants: number;
      evacuationMinutes: number;
      rating: string;
      remarks?: string;
      observations?: Array<{ text: string; priority: string; owner?: string }>;
    },
  ): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/drills/${id}/complete`, body)).data;
  },
  async cancelDrill(id: string, reason: string): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/drills/${id}/cancel`, { reason })).data;
  },
  async closeObservation(id: string, index: number, note?: string): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/drills/${id}/observations/${index}/close`, { note })).data;
  },
  async createPlan(body: PlanInput): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>('/hr/safety-drills/plans', body)).data;
  },
  async updatePlan(id: string, body: PlanInput): Promise<EmergencyRecord> {
    return (await apiClient.put<EmergencyRecord>(`/hr/safety-drills/plans/${id}`, body)).data;
  },
  async approvePlan(id: string): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/plans/${id}/approve`)).data;
  },
  async reviewPlan(id: string, note: string): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/plans/${id}/review`, { note })).data;
  },
  async acknowledgePlan(id: string): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/plans/${id}/acknowledge`)).data;
  },
  async retirePlan(id: string, reason: string): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>(`/hr/safety-drills/plans/${id}/retire`, { reason })).data;
  },
  async addContact(body: ContactInput): Promise<EmergencyRecord> {
    return (await apiClient.post<EmergencyRecord>('/hr/safety-drills/contacts', body)).data;
  },
  async updateContact(id: string, body: ContactInput): Promise<EmergencyRecord> {
    return (await apiClient.put<EmergencyRecord>(`/hr/safety-drills/contacts/${id}`, body)).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/safety-drills/${id}`);
  },
};

// ---- Risk (HIRA) -------------------------------------------------------------

export const HAZARD_CATEGORIES = ['Mechanical', 'Electrical', 'Chemical', 'Physical', 'Ergonomic', 'Fire', 'Biological', 'Psychosocial', 'Other'];
export const CONTROL_HIERARCHY = ['Elimination', 'Substitution', 'Engineering', 'Administrative', 'PPE'];

export function riskLevel(score: number): 'Low' | 'Medium' | 'High' | 'Critical' {
  if (score >= 17) return 'Critical';
  if (score >= 10) return 'High';
  if (score >= 5) return 'Medium';
  return 'Low';
}

export interface RiskControl {
  control: string;
  hierarchy: string;
  owner: string;
  dueDate: string;
  implemented: boolean;
  implementedAt?: string | null;
  implementedBy?: string | null;
  note?: string | null;
}

export interface HazardRecord {
  id: string;
  code?: string | null;
  title: string;
  category?: string | null;
  location?: string | null;
  department?: string | null;
  identifiedBy?: string | null;
  date?: string | null;
  severity?: string | null;
  likelihood?: string | null;
  riskLevel?: string | null;
  riskScore?: number | null;
  owner?: string | null;
  controlMeasures?: string | null;
  status: 'identified' | 'assessed' | 'controlled' | 'closed' | string;
  remarks?: string | null;
  meta?: {
    controls?: RiskControl[];
    residual?: { severity: number; likelihood: number; score: number; level: string; by: string; at: string; note?: string | null } | null;
    [k: string]: any;
  } | null;
}

export const SafetyRiskService = {
  async list(status?: string): Promise<HazardRecord[]> {
    return list<HazardRecord>((await apiClient.get('/hr/safety-hazards', { params: { recordType: 'hazard', status } })).data);
  },
  async identify(body: { title: string; category: string; location: string; department?: string; description?: string; activity?: string }): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>('/hr/safety-hazards', body)).data;
  },
  async assess(id: string, body: { severity: number; likelihood: number; owner: string; existingControls?: string }): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>(`/hr/safety-hazards/${id}/assess`, body)).data;
  },
  async addControl(id: string, body: { control: string; hierarchy: string; owner: string; dueDate: string }): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>(`/hr/safety-hazards/${id}/controls`, body)).data;
  },
  async implementControl(id: string, index: number, note?: string): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>(`/hr/safety-hazards/${id}/controls/${index}/implement`, { note })).data;
  },
  async residual(id: string, body: { severity: number; likelihood: number; note?: string }): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>(`/hr/safety-hazards/${id}/residual`, body)).data;
  },
  async close(id: string, note: string): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>(`/hr/safety-hazards/${id}/close`, { note })).data;
  },
  async reopen(id: string, note: string): Promise<HazardRecord> {
    return (await apiClient.post<HazardRecord>(`/hr/safety-hazards/${id}/reopen`, { note })).data;
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/hr/safety-hazards/${id}`);
  },
};
