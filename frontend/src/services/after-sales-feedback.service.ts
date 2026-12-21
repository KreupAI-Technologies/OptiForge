/**
 * After-sales customer feedback over /after-sales/feedback: complaints and
 * their handling workflow, service ratings, NPS responses and surveys.
 */
import { apiClient, call } from './crm-api';

export type ComplaintStatus = 'open' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed';
export const COMPLAINT_STATUS_LABEL: Record<ComplaintStatus, string> = {
  open: 'Open',
  acknowledged: 'Acknowledged',
  in_progress: 'Investigating',
  resolved: 'Resolved',
  closed: 'Closed',
};
export const COMPLAINT_STATUS_TONE: Record<ComplaintStatus, string> = {
  open: 'bg-blue-100 text-blue-700',
  acknowledged: 'bg-indigo-100 text-indigo-700',
  in_progress: 'bg-amber-100 text-amber-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-700',
};
export const COMPLAINT_PRIORITIES = ['critical', 'high', 'medium', 'low'];
export const COMPLAINT_CATEGORIES = ['Service Scheduling', 'Technician Conduct', 'Product Quality', 'Billing Issue', 'Spare Parts', 'Response Time', 'General'];

export interface CustomerRef {
  customerId?: string;
  customerName?: string;
  email?: string;
  phone?: string;
}

export interface Complaint {
  id: string;
  reference: string;
  subject: string;
  description: string | null;
  customerId: string | null;
  customerName: string;
  email: string | null;
  phone: string | null;
  category: string;
  priority: string;
  status: ComplaintStatus;
  assignedTo: string | null;
  serviceRequestId: string | null;
  serviceRequestNumber: string | null;
  resolution: string | null;
  responseHours: number | null;
  resolutionHours: number | null;
  reopenCount: number;
  history: Array<{ action: string; from: string | null; to: string | null; notes: string | null; by: string; at: string }>;
  createdAt: string;
}

export interface Rating {
  id: string;
  source: 'feedback' | 'service_request';
  reference: string;
  customerName: string;
  score: number;
  comment: string | null;
  serviceType: string | null;
  technician: string | null;
  serviceRequestId: string | null;
  serviceRequestNumber: string | null;
  date: string;
}

export interface NpsResponse {
  id: string;
  reference: string;
  customerName: string;
  score: number;
  category: 'promoter' | 'passive' | 'detractor';
  comment: string | null;
  serviceType: string | null;
  region: string | null;
  date: string;
}

export interface NpsData {
  responses: NpsResponse[];
  summary: { responses: number; promoters: number; passives: number; detractors: number; nps: number | null; averageScore: number | null };
}

export interface Survey {
  id: string;
  reference: string;
  title: string;
  description: string | null;
  category: string;
  audience: string;
  status: 'draft' | 'active' | 'closed';
  questions: string[];
  startDate: string | null;
  endDate: string | null;
  createdBy: string | null;
  responses: number;
  averageScore: number | null;
  createdAt: string;
  responseList?: Array<{ id: string; customerName: string; score: number; answers: string[]; comment: string | null; date: string }>;
}

export interface SurveyInput {
  title: string;
  description?: string;
  category?: string;
  audience?: string;
  questions: string[];
  startDate?: string;
  endDate?: string;
}

const base = '/after-sales/feedback';

export const feedbackApi = {
  complaints: () => call<Complaint[]>(() => apiClient.get(`${base}/complaints`), 'Could not load complaints'),
  createComplaint: (body: CustomerRef & { subject: string; description?: string; category?: string; priority?: string; serviceRequestId?: string; assignedTo?: string }) =>
    call<Complaint>(() => apiClient.post(`${base}/complaints`, body), 'Could not log the complaint'),
  complaintAction: (id: string, action: 'acknowledge' | 'start' | 'assign' | 'resolve' | 'close' | 'reopen', body: Record<string, unknown> = {}) =>
    call<Complaint>(() => apiClient.post(`${base}/complaints/${id}/${action}`, body), `Could not ${action} the complaint`),
  ratings: () => call<Rating[]>(() => apiClient.get(`${base}/ratings`), 'Could not load ratings'),
  createRating: (body: CustomerRef & { score: number; comment?: string; serviceRequestId?: string; technician?: string; serviceType?: string }) =>
    call<Rating>(() => apiClient.post(`${base}/ratings`, body), 'Could not record the rating'),
  nps: () => call<NpsData>(() => apiClient.get(`${base}/nps`), 'Could not load NPS'),
  createNps: (body: CustomerRef & { score: number; comment?: string; serviceType?: string; region?: string }) =>
    call<NpsResponse>(() => apiClient.post(`${base}/nps`, body), 'Could not record the response'),
  surveys: () => call<Survey[]>(() => apiClient.get(`${base}/surveys`), 'Could not load surveys'),
  survey: (id: string) => call<Survey>(() => apiClient.get(`${base}/surveys/${id}`), 'Could not load the survey'),
  saveSurvey: (id: string | null, body: SurveyInput) =>
    call<Survey>(() => (id ? apiClient.put(`${base}/surveys/${id}`, body) : apiClient.post(`${base}/surveys`, body)), 'Could not save the survey'),
  surveyAction: (id: string, action: 'activate' | 'close') =>
    call<Survey>(() => apiClient.post(`${base}/surveys/${id}/${action}`), `Could not ${action} the survey`),
  respond: (id: string, body: CustomerRef & { score: number; answers?: string[]; comment?: string }) =>
    call<Survey>(() => apiClient.post(`${base}/surveys/${id}/responses`, body), 'Could not record the response'),
};

export function csvDownload(name: string, head: string[], rows: unknown[][]) {
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const blob = new Blob([[head.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
