/**
 * Support automation: automation rules, assignment rules, escalation rules,
 * response templates, the assignment settings and the engine that tests and
 * runs rules against tickets and drafts replies.
 */
import { apiClient, call } from './crm-api';

export interface RuleCondition {
  field: string;
  operator: string;
  value: string;
}

export interface AutomationAction {
  type: string;
  details: string;
  value?: string;
}

export interface AutomationRuleRecord {
  id: string;
  ruleId: string;
  name: string;
  description: string | null;
  trigger: { type: string; conditions: string[]; criteria?: RuleCondition[] } | null;
  actions: AutomationAction[] | null;
  priority: number;
  active: boolean;
  executionCount: number;
  successRate: number | string;
  lastExecuted: string | null;
  createdBy: string | null;
  category: string | null;
  createdAt: string;
}

export interface AssignmentRuleRecord {
  id: string;
  name: string;
  description: string | null;
  priority: number;
  conditions: RuleCondition[] | null;
  assignmentLogic: string;
  assignTo: string | null;
  active: boolean;
  matchedTickets: number;
  avgAssignmentTime: string | null;
}

export interface EscalationRuleRecord {
  id: string;
  name: string;
  description: string | null;
  level: number;
  trigger: { type: string; threshold: string } | null;
  escalateTo: string | null;
  notificationChannels: string[] | null;
  active: boolean;
  executionCount: number;
  avgResponseTime: string | null;
}

export interface ResponseTemplateRecord {
  id: string;
  name: string;
  category: string | null;
  subject: string | null;
  body: string | null;
  trigger: { type: string; conditions: string[] } | null;
  language: string;
  active: boolean;
  usageCount: number;
  effectivenessRate: number | string;
  avgResponseTime: string | null;
}

export interface AssignmentSettings {
  autoAssignEnabled: boolean;
  notifyAgentOnAssign: boolean;
  maxTicketsPerAgent: number;
  loadBalancingThreshold: number;
}

export interface ConditionResult extends RuleCondition {
  actual: string;
  passed: boolean;
}

export interface RuleTestResult {
  ticketNumber: string;
  matched: boolean;
  conditions: ConditionResult[];
  actions?: Array<{ type: string; description: string; ok: boolean; message?: string }>;
  applied?: boolean;
  agent?: { id: string; name: string; team: string } | null;
  reason?: string;
}

export interface SuggestedReply {
  ticketId: string;
  ticketNumber: string;
  subject: string;
  response: string;
  confidence: number;
  template: { id: string; name: string } | null;
  articles: Array<{ id: string; title: string; articleNumber: string }>;
}

export const CONDITION_FIELDS = ['Priority', 'Status', 'Channel', 'Ticket Type', 'Category', 'Subject', 'Description', 'Tags', 'Customer', 'Team', 'Escalation Level', 'Time Used %', 'Hours Since Created', 'Hours In Status'];
/** What time alone changes: the server checks the rules that wait on these every 5 minutes. */
export const CLOCK_FIELDS = ['Time Used %', 'Hours Since Created', 'Hours In Status'];
export const CLOCK_TRIGGERS = ['SLA Threshold', 'Time-based'];
/** Why a rule of this trigger does not run by itself, or null when it does. Same test as the server's runsByItself. */
export const whyNotAutomatic = (trigger: { type: string; conditions: string[]; criteria?: RuleCondition[] } | null | undefined): string | null => {
  const criteria = trigger?.criteria ?? [];
  if (CLOCK_TRIGGERS.includes(trigger?.type ?? ''))
    return criteria.some((c) => CLOCK_FIELDS.includes(c.field)) ? null : `Add a condition on ${CLOCK_FIELDS.join(', ')}, so the rule knows how long to wait.`;
  return criteria.length || !trigger?.conditions?.length ? null : 'Described in text only: add conditions the server can check.';
};
export const CONDITION_OPERATORS = ['equals', 'not equals', 'contains', 'not contains', 'in', 'starts with', 'at least'];
/** The choices plus the stored value, so a select never shows a choice the record does not hold. */
export const withCurrent = (choices: string[], current: string | null | undefined) =>
  !current || choices.includes(current) ? choices : [...choices, current];
export const RULE_TRIGGERS = ['Ticket Created', 'Ticket Updated', 'SLA Threshold', 'Status Changed', 'Time-based'];
export const RULE_ACTIONS = ['Assign', 'Escalate', 'Update Status', 'Set Priority', 'Add Tag', 'Add Note', 'Notify', 'Send Email'];
export const ASSIGNMENT_LOGICS = ['Round Robin', 'Load Balancing', 'Skill-based', 'Availability', 'Manual'];

const crud = <T>(path: string, label: string) => ({
  list: () => call<T[]>(() => apiClient.get(path), `Could not load ${label}s`),
  create: (body: Partial<T>) => call<T>(() => apiClient.post(path, body), `Could not create the ${label}`),
  update: (id: string, body: Partial<T>) => call<T>(() => apiClient.put(`${path}/${id}`, body), `Could not save the ${label}`),
  remove: (id: string) => call<{ success: boolean }>(() => apiClient.delete(`${path}/${id}`), `Could not delete the ${label}`),
});

const engine = '/support/automation/engine';

export const supportAutomation = {
  rules: crud<AutomationRuleRecord>('/support/automation/rules', 'automation rule'),
  assignmentRules: crud<AssignmentRuleRecord>('/support/automation/assignment', 'assignment rule'),
  escalationRules: crud<EscalationRuleRecord>('/support/automation/escalation', 'escalation rule'),
  templates: crud<ResponseTemplateRecord>('/support/automation/responses', 'response template'),
  settings: {
    get: () => call<AssignmentSettings>(() => apiClient.get(`${engine}/assignment-settings`), 'Could not load assignment settings'),
    save: (body: Partial<AssignmentSettings>) =>
      call<AssignmentSettings>(() => apiClient.put(`${engine}/assignment-settings`, body), 'Could not save assignment settings'),
  },
  testRule: (id: string, ticketId: string) =>
    call<RuleTestResult>(() => apiClient.post(`${engine}/rules/${id}/test`, { ticketId }), 'Could not test the rule'),
  runRule: (id: string, ticketId: string) =>
    call<RuleTestResult>(() => apiClient.post(`${engine}/rules/${id}/run`, { ticketId }), 'Could not run the rule'),
  testAssignmentRule: (id: string, ticketId: string) =>
    call<RuleTestResult>(() => apiClient.post(`${engine}/assignment-rules/${id}/test`, { ticketId }), 'Could not test the rule'),
  suggestReply: (ticketId: string, tone: string) =>
    call<SuggestedReply>(() => apiClient.post(`${engine}/suggest-reply`, { ticketId, tone }), 'Could not draft a reply'),
  sendReply: (ticketId: string, content: string, templateId?: string) =>
    call<unknown>(() => apiClient.post(`${engine}/send-reply`, { ticketId, content, templateId }), 'Could not send the reply'),
  templateFeedback: (id: string, helpful: boolean) =>
    call<ResponseTemplateRecord>(() => apiClient.post(`${engine}/templates/${id}/feedback`, { helpful }), 'Could not record feedback'),
};

export const conditionText = (c: RuleCondition) => `${c.field} ${c.operator} ${c.value}`;
