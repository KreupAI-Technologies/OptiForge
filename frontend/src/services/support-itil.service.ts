/**
 * ITIL change requests, problems (RCA, known errors) and incident
 * notification over /support/itil, plus the note trail on each record.
 */
import { apiClient, call } from './crm-api';

export type ChangeStatus =
  | 'draft' | 'submitted' | 'assessment' | 'approval' | 'scheduled' | 'implementing'
  | 'on_hold' | 'review' | 'closed' | 'rejected' | 'cancelled';

export interface ChangeApproval {
  id: string;
  approverName: string | null;
  approverRole: string | null;
  decision: string;
  comments: string | null;
  decidedAt: string | null;
}

export interface ItilNote {
  id: string;
  kind: string;
  content: string;
  author: string | null;
  createdAt: string;
}

export interface ChangeRecord {
  id: string;
  changeNumber: string;
  title: string;
  description: string;
  justification: string | null;
  changeType: 'standard' | 'normal' | 'emergency';
  category: string | null;
  riskLevel: 'low' | 'medium' | 'high';
  impact: 'low' | 'medium' | 'high';
  status: ChangeStatus;
  plannedStartDate: string | null;
  plannedEndDate: string | null;
  actualStartDate: string | null;
  actualEndDate: string | null;
  requestedBy: string | null;
  assignedGroup: string | null;
  assignedTo: string | null;
  changeManager: string | null;
  implementationPlan: string | null;
  backoutPlan: string | null;
  testPlan: string | null;
  reviewNotes: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  affectedCIs: string[];
  createdAt: string;
  updatedAt: string;
  approvals?: ChangeApproval[];
  notes?: ItilNote[];
}

export interface ChangeInput {
  title?: string;
  description?: string;
  justification?: string;
  changeType?: string;
  category?: string;
  riskLevel?: string;
  impact?: string;
  plannedStartDate?: string;
  plannedEndDate?: string;
  requestedBy?: string;
  assignedGroup?: string;
  assignedTo?: string;
  implementationPlan?: string;
  backoutPlan?: string;
  testPlan?: string;
  affectedCIs?: string[];
}

export interface ProblemRecord {
  id: string;
  problemNumber: string;
  title: string;
  description: string;
  impact: string;
  urgency: string;
  priority: string;
  category: string | null;
  affectedService: string | null;
  affectedCIs: string[];
  status: 'logged' | 'assigned' | 'investigating' | 'known_error' | 'resolved' | 'closed';
  assignedGroup: string | null;
  assignedTo: string | null;
  rootCause: string | null;
  workaround: string | null;
  knownErrorId: string | null;
  loggedAt: string;
  loggedBy: string | null;
  investigationStarted: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  relatedIncidents: string[];
  incidentCount: number;
  notes?: ItilNote[];
  details?: Record<string, any> | null;
}

export interface IncidentContact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  team: string | null;
}

export interface KnownErrorRecord {
  id: string;
  errorId: string | null;
  title: string;
  description: string | null;
  workaround: string | null;
  status: string;
  category: string | null;
  affectedSystems: string[] | null;
  relatedProblems: string[] | null;
  documentedBy: string | null;
  documentedDate: string | null;
  lastUpdated: string | null;
  affectedUsers: number;
  severity: string;
}

export type KnownErrorInput = Partial<Omit<KnownErrorRecord, 'id' | 'errorId' | 'documentedBy' | 'documentedDate' | 'lastUpdated'>>;

export const CHANGE_PENDING: ChangeStatus[] = ['submitted', 'assessment', 'approval'];
export const RCA_METHODS = ['5 Whys', 'Fishbone Diagram', 'Fault Tree Analysis', 'Pareto Analysis', 'Timeline Analysis'];

export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  draft: 'Draft',
  submitted: 'Pending Approval',
  assessment: 'Pending Approval',
  approval: 'Pending Approval',
  scheduled: 'Scheduled',
  implementing: 'In Progress',
  on_hold: 'On Hold',
  review: 'Awaiting Review',
  closed: 'Closed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const CHANGE_STATUS_TONE: Record<ChangeStatus, string> = {
  draft: 'bg-gray-100 text-gray-700',
  submitted: 'bg-yellow-100 text-yellow-700',
  assessment: 'bg-yellow-100 text-yellow-700',
  approval: 'bg-yellow-100 text-yellow-700',
  scheduled: 'bg-blue-100 text-blue-700',
  implementing: 'bg-purple-100 text-purple-700',
  on_hold: 'bg-orange-100 text-orange-700',
  review: 'bg-indigo-100 text-indigo-700',
  closed: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

export const PROBLEM_STATUS_LABEL: Record<ProblemRecord['status'], string> = {
  logged: 'Logged',
  assigned: 'Assigned',
  investigating: 'Investigating',
  known_error: 'Known Error',
  resolved: 'Resolved',
  closed: 'Closed',
};

const base = '/support/itil';
const changeStep = (id: string, step: string, body: object = {}, label = 'update the change') =>
  call<ChangeRecord>(() => apiClient.post(`${base}/changes/${id}/${step}`, body), `Could not ${label}`);
const problemStep = (id: string, step: string, body: object = {}, label = 'update the problem') =>
  call<ProblemRecord>(() => apiClient.post(`${base}/problems/${id}/${step}`, body), `Could not ${label}`);

export const itil = {
  changes: {
    list: (q: { status?: string; changeType?: string; search?: string } = {}) =>
      call<ChangeRecord[]>(() => apiClient.get(`${base}/changes`, { params: q }), 'Could not load changes'),
    get: (id: string) => call<ChangeRecord>(() => apiClient.get(`${base}/changes/${id}`), 'Could not load the change'),
    create: (body: ChangeInput & { submit?: boolean }) =>
      call<ChangeRecord>(() => apiClient.post(`${base}/changes`, body), 'Could not save the change'),
    update: (id: string, body: ChangeInput) =>
      call<ChangeRecord>(() => apiClient.put(`${base}/changes/${id}`, body), 'Could not save the change'),
    submit: (id: string) => changeStep(id, 'submit', {}, 'submit the change'),
    approve: (id: string, notes?: string) => changeStep(id, 'approve', { notes }, 'approve the change'),
    reject: (id: string, reason: string) => changeStep(id, 'reject', { reason }, 'reject the change'),
    start: (id: string) => changeStep(id, 'start', {}, 'start the implementation'),
    hold: (id: string, reason: string) => changeStep(id, 'hold', { reason }, 'put the change on hold'),
    complete: (id: string, successful: boolean, notes?: string) =>
      changeStep(id, 'complete', { successful, notes }, 'complete the implementation'),
    review: (id: string, reason: string) => changeStep(id, 'review', { reason }, 'record the review'),
    cancel: (id: string, reason: string) => changeStep(id, 'cancel', { reason }, 'cancel the change'),
  },
  problems: {
    list: async (status?: string): Promise<ProblemRecord[]> => {
      const res = await call<{ data: ProblemRecord[] }>(
        () => apiClient.get(`${base}/problems`, { params: { status, limit: 500 } }),
        'Could not load problems',
      );
      return res?.data ?? [];
    },
    get: (id: string) => call<ProblemRecord>(() => apiClient.get(`${base}/problems/${id}/detail`), 'Could not load the problem'),
    startRca: (id: string, body: { analyst: string; method: string; assignedGroup?: string }) =>
      problemStep(id, 'start-rca', body, 'start the analysis'),
    rootCause: (id: string, body: { rootCause: string; workaround?: string; documentKnownError?: boolean; severity?: string }) =>
      problemStep(id, 'root-cause', body, 'record the root cause'),
    resolve: (id: string, notes?: string) => problemStep(id, 'resolve', { notes }, 'resolve the problem'),
    close: (id: string) => problemStep(id, 'close', {}, 'close the problem'),
  },
  incidents: {
    contacts: (id: string) =>
      call<{ assignee: IncidentContact | null; group: IncidentContact[] }>(
        () => apiClient.get(`${base}/incidents/${id}/contacts`),
        'Could not load the contacts',
      ),
    notify: (id: string, message?: string) =>
      call<{ sent: string[]; failed: string[] }>(
        () => apiClient.post(`${base}/incidents/${id}/notify`, { message }),
        'Could not send the notification',
      ),
  },
  knownErrors: {
    list: () => call<KnownErrorRecord[]>(() => apiClient.get('/support/problems/known-errors'), 'Could not load known errors'),
    create: (body: KnownErrorInput) =>
      call<KnownErrorRecord>(() => apiClient.post('/support/problems/known-errors', body), 'Could not save the known error'),
    update: (id: string, body: KnownErrorInput) =>
      call<KnownErrorRecord>(() => apiClient.put(`/support/problems/known-errors/${id}`, body), 'Could not save the known error'),
  },
  notes: {
    list: (type: 'changes' | 'problems' | 'incidents', id: string) =>
      call<ItilNote[]>(() => apiClient.get(`${base}/${type}/${id}/notes`), 'Could not load notes'),
    add: (type: 'changes' | 'problems' | 'incidents', id: string, content: string) =>
      call<ItilNote>(() => apiClient.post(`${base}/${type}/${id}/notes`, { content }), 'Could not add the note'),
  },
};

export const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
