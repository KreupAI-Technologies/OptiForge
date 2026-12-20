/**
 * Support desk tickets over /support/tickets: the lifecycle (new -> assigned
 * -> in progress <-> pending -> resolved -> closed, reopen, cancel), replies
 * and internal notes, escalation, CSAT, and the SLA clock driven by the
 * company's SLA settings (/support/sla/settings).
 */
import { apiClient, call } from './crm-api';

export type TicketStatus = 'new' | 'assigned' | 'in_progress' | 'pending' | 'resolved' | 'closed' | 'cancelled';
export type TicketPriority = 'urgent' | 'high' | 'medium' | 'low';
export type TicketSla = 'on_track' | 'at_risk' | 'breached' | 'met' | 'paused';

export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  new: 'New',
  assigned: 'Assigned',
  in_progress: 'In progress',
  pending: 'Waiting on customer',
  resolved: 'Resolved',
  closed: 'Closed',
  cancelled: 'Cancelled',
};
export const TICKET_STATUS_TONE: Record<TicketStatus, string> = {
  new: 'bg-blue-100 text-blue-700',
  assigned: 'bg-indigo-100 text-indigo-700',
  in_progress: 'bg-amber-100 text-amber-700',
  pending: 'bg-purple-100 text-purple-700',
  resolved: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
};
export const TICKET_SLA_LABEL: Record<TicketSla, string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  breached: 'Breached',
  met: 'Met',
  paused: 'n/a',
};
export const TICKET_SLA_TONE: Record<TicketSla, string> = {
  on_track: 'text-green-700 bg-green-50',
  at_risk: 'text-amber-700 bg-amber-50',
  breached: 'text-red-700 bg-red-50',
  met: 'text-green-700 bg-green-50',
  paused: 'text-gray-500 bg-gray-50',
};
export const PRIORITY_TONE: Record<TicketPriority, string> = {
  urgent: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-gray-100 text-gray-700',
};
export const TICKET_PRIORITIES: TicketPriority[] = ['urgent', 'high', 'medium', 'low'];
export const TICKET_CHANNELS = ['email', 'phone', 'chat', 'web', 'portal', 'social', 'walk_in'];
export const TICKET_TYPES = ['question', 'incident', 'problem', 'request', 'complaint'];
export const OPEN_STATUSES: TicketStatus[] = ['new', 'assigned', 'in_progress', 'pending'];

export interface TicketComment {
  id: string;
  content: string;
  isInternal: boolean;
  authorName: string | null;
  createdAt: string;
}

export interface TicketEvent {
  id: string;
  action: string;
  oldValue: string | null;
  newValue: string | null;
  notes: string | null;
  performedBy: string | null;
  createdAt: string;
}

export interface Ticket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  channel: string;
  ticketType: string | null;
  categoryId: string | null;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  companyName: string | null;
  assignedAgentId: string | null;
  assignedAgentName: string | null;
  assignedTeam: string | null;
  firstResponseDue: string | null;
  firstResponseAt: string | null;
  firstResponseBreached: boolean;
  resolutionDue: string | null;
  resolutionBreached: boolean;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolution: string | null;
  resolutionNotes: string | null;
  closedAt: string | null;
  closureReason: string | null;
  escalationLevel: number;
  escalatedTo: string | null;
  reopenCount: number;
  csatScore: number | null;
  csatFeedback: string | null;
  tags: string[];
  remarks: string | null;
  slaStatus: TicketSla;
  minutesToResolutionDue: number | null;
  createdAt: string;
  updatedAt: string;
  comments?: TicketComment[];
  history?: TicketEvent[];
}

export interface TicketInput {
  subject: string;
  description: string;
  priority?: TicketPriority;
  channel?: string;
  ticketType?: string;
  categoryId?: string;
  customerId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  companyName?: string;
  tags?: string[];
}

export interface SlaDashboardData {
  totalTickets: number;
  openTickets: number;
  atRisk: number;
  breachedOpen: number;
  escalatedOpen: number;
  firstResponseCompliance: number | null;
  resolutionCompliance: number | null;
  averageFirstResponseMinutes: number;
  averageResolutionMinutes: number;
  byPriority: Record<TicketPriority, { total: number; open: number; breached: number; compliance: number | null }>;
  breaches: Ticket[];
  watchList: Ticket[];
  targets: Array<{
    priority: string;
    responseTime: number;
    responseUnit: string;
    resolutionTime: number;
    resolutionUnit: string;
    businessHoursOnly: boolean;
  }>;
  usingDefaults: boolean;
}

export interface CategoryStats {
  id: string;
  name: string;
  description: string | null;
  color: string | null;
  categoryCode: string | null;
  defaultPriority: TicketPriority;
  defaultTeam: string | null;
  defaultAgentId: string | null;
  defaultAgentName: string | null;
  tickets: number;
  open: number;
  breached: number;
  averageResolutionMinutes: number | null;
}

export interface CategoryInput {
  name: string;
  description?: string;
  color?: string;
  defaultPriority: TicketPriority;
  defaultTeam?: string | null;
  defaultAgentId?: string | null;
}

export interface AgentStats {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  team: string | null;
  status: string;
  location: string | null;
  shift: string | null;
  joinDate: string | null;
  skills: string[] | null;
  openTickets: number;
  overdueTickets: number;
  resolvedToday: number;
  resolvedThisMonth: number;
  averageResolutionMinutes: number | null;
  averageFirstResponseMinutes: number | null;
  csat: number | null;
  slaCompliance: number | null;
}

export interface AgentInput {
  name: string;
  email?: string | null;
  phone?: string | null;
  role?: string | null;
  team?: string | null;
  status: string;
  location?: string | null;
  shift?: string | null;
  joinDate?: string | null;
}

export const AGENT_STATUSES = ['Available', 'Busy', 'Away', 'Offline'];

export interface Agent {
  id: string;
  name: string;
  team: string | null;
  status: string;
}

const base = '/support';

export interface TicketPage {
  items: Ticket[];
  total: number;
  page: number;
  pageSize: number;
  counts: { urgent: number; unassigned: number; atRisk: number; breached: number };
}

export const supportDesk = {
  list: (q: {
    status?: string;
    priority?: string;
    sla?: string;
    escalated?: boolean;
    assignedAgentId?: string;
    customerId?: string;
    search?: string;
  } = {}) => call<Ticket[]>(() => apiClient.get(`${base}/tickets`, { params: q }), 'Could not load tickets'),
  /** One page (1-based) of the same list, with the total and the board counts over every match. */
  listPage: (
    q: {
      status?: string;
      priority?: string;
      sla?: string;
      escalated?: boolean;
      assignedAgentId?: string;
      customerId?: string;
      search?: string;
    },
    page: number,
    pageSize: number,
  ) =>
    call<TicketPage>(() => apiClient.get(`${base}/tickets`, { params: { ...q, page, pageSize } }), 'Could not load tickets'),
  get: (id: string) => call<Ticket>(() => apiClient.get(`${base}/tickets/${id}`), 'Could not load the ticket'),
  create: (body: TicketInput) => call<Ticket>(() => apiClient.post(`${base}/tickets`, body), 'Could not create the ticket'),
  update: (id: string, body: Partial<TicketInput>) =>
    call<Ticket>(() => apiClient.put(`${base}/tickets/${id}`, body), 'Could not save the ticket'),
  assign: (id: string, agentId: string, team?: string) =>
    call<Ticket>(() => apiClient.patch(`${base}/tickets/${id}/assign`, { agentId, team }), 'Could not assign the ticket'),
  assignToMe: (id: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/assign-to-me`), 'Could not assign the ticket to you'),
  start: (id: string) => call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/start`), 'Could not start the ticket'),
  pend: (id: string, reason: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/pending`, { reason }), 'Could not set the ticket pending'),
  comment: (id: string, content: string, internal: boolean) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/comments`, { content, internal }), 'Could not add the reply'),
  resolve: (id: string, resolution: string, notes?: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/resolve`, { resolution, notes }), 'Could not resolve the ticket'),
  close: (id: string, reason?: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/close`, { reason }), 'Could not close the ticket'),
  reopen: (id: string, reason: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/reopen`, { reason }), 'Could not reopen the ticket'),
  cancel: (id: string, reason: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/cancel`, { reason }), 'Could not cancel the ticket'),
  escalate: (id: string, reason: string, escalateTo?: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/escalate`, { reason, escalateTo }), 'Could not escalate the ticket'),
  rate: (id: string, score: number, feedback?: string) =>
    call<Ticket>(() => apiClient.post(`${base}/tickets/${id}/csat`, { score, feedback }), 'Could not record the rating'),
  slaDashboard: () => call<SlaDashboardData>(() => apiClient.get(`${base}/sla/dashboard`), 'Could not load SLA performance'),
  runSlaChecks: () =>
    call<{ checked: number; escalated: string[]; breachesFlagged: number }>(
      () => apiClient.post(`${base}/sla/run-checks`),
      'Could not run the SLA checks',
    ),
  agents: async (): Promise<Agent[]> => {
    const res = await call<any>(() => apiClient.get(`${base}/team/agents`), 'Could not load agents');
    return Array.isArray(res) ? res : res?.data ?? [];
  },
  agentStats: () => call<AgentStats[]>(() => apiClient.get(`${base}/agent-stats`), 'Could not load agents'),
  saveAgent: (id: string | null, body: AgentInput) =>
    call<AgentStats>(
      () => (id ? apiClient.put(`${base}/team/agents/${id}`, body) : apiClient.post(`${base}/team/agents`, body)),
      'Could not save the agent',
    ),
  deleteAgent: (id: string) => call<unknown>(() => apiClient.delete(`${base}/team/agents/${id}`), 'Could not delete the agent'),
  categoryStats: () =>
    call<CategoryStats[]>(() => apiClient.get(`${base}/ticket-category-stats`), 'Could not load categories'),
  saveCategory: (id: string | null, body: CategoryInput) =>
    call<CategoryStats>(
      () => (id ? apiClient.put(`${base}/tickets/categories/${id}`, body) : apiClient.post(`${base}/tickets/categories`, body)),
      'Could not save the category',
    ),
  deleteCategory: (id: string) =>
    call<unknown>(() => apiClient.delete(`${base}/tickets/categories/${id}`), 'Could not delete the category'),
  categories: async (): Promise<Array<{ id: string; name: string }>> => {
    const res = await call<any>(() => apiClient.get(`${base}/tickets/categories`), 'Could not load categories');
    return Array.isArray(res) ? res : res?.data ?? [];
  },
};

export const humanise = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '');
export const fmtDateTime = (d: string | null | undefined) =>
  d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
export const fmtMinutes = (m: number | null | undefined) => {
  if (m == null) return '—';
  const a = Math.abs(m);
  const s = a >= 1440 ? `${Math.round(a / 144) / 10} d` : a >= 60 ? `${Math.round(a / 6) / 10} h` : `${a} min`;
  return s;
};
