/**
 * Workflow logic over /workflow: IF/THEN/ELSE branch rules and the sample
 * data scenarios that test them, error-recovery policies applied to failed
 * executions, and versions of workflow definitions (deploy / rollback).
 */
import apiClient from '@/lib/api-client';

export type ConditionOperator =
  | 'equals' | 'not_equals' | 'greater_than' | 'less_than' | 'contains'
  | 'not_contains' | 'starts_with' | 'ends_with' | 'is_empty' | 'is_not_empty';
export type LogicOperator = 'AND' | 'OR';
export type FieldType = 'string' | 'number' | 'boolean' | 'date';

export interface Condition {
  id?: string;
  field: string;
  fieldType: FieldType;
  operator: ConditionOperator;
  value?: unknown;
  description?: string;
}
export interface ConditionGroup {
  id?: string;
  logicOperator: LogicOperator;
  conditions: Condition[];
}
export interface Branch {
  id?: string;
  name: string;
  priority: number;
  groupLogicOperator: LogicOperator;
  conditionGroups: ConditionGroup[];
  thenActions: string[];
  elseActions?: string[];
}
export interface BranchRule {
  id: string;
  name: string;
  description: string | null;
  status: 'draft' | 'active' | 'inactive';
  branches: Branch[];
  defaultAction: string | null;
  updatedBy: string | null;
  updatedAt: string;
}
export interface Evaluation {
  matchedBranch: string | null;
  outcome: string;
  actions: string[];
  trace: Array<{ branch: string; field: string; operator: string; expected: unknown; actual: unknown; result: boolean; missing: boolean }>;
  missingFields: string[];
}
export type TestStatus = 'idle' | 'success' | 'warning' | 'failed';
export interface TestScenario {
  id: string;
  ruleId: string;
  name: string;
  description: string | null;
  mockData: Record<string, unknown>;
  expectedBranch: string;
  lastStatus: TestStatus;
  lastRunAt: string | null;
  lastResult: (Evaluation & { expected: string; durationMs: number; errors: string[]; warnings: string[] }) | null;
}
export type ErrorSeverity = 'critical' | 'high' | 'medium' | 'low';
export type RecoveryAction = 'retry' | 'skip' | 'fallback' | 'notify' | 'manual';
export interface ErrorPolicy {
  id: string;
  name: string;
  description: string | null;
  errorPattern: string;
  severity: ErrorSeverity;
  maxRetries: number;
  retryDelayMs: number;
  recoveryActions: RecoveryAction[];
  fallbackWorkflow: string | null;
  notificationChannels: string[];
  enabled: boolean;
}
export interface Failure {
  id: string;
  instanceNumber: string;
  workflowName: string;
  stepName: string;
  status: string;
  errorMessage: string;
  failedAt: string;
  retryCount: number;
  resolved: boolean;
  resolution: string | null;
  policyId: string | null;
  policyName: string | null;
  severity: ErrorSeverity;
  canRetry: boolean;
}
export interface ChangelogEntry {
  type: 'added' | 'modified' | 'removed';
  component: string;
  description: string;
  impact: 'breaking' | 'non-breaking';
}
export interface WorkflowVersion {
  id: string;
  definitionId: string;
  definition?: { id: string; name: string } | null;
  version: number;
  status: 'draft' | 'deployed' | 'superseded' | 'rolled_back';
  snapshot: { name: string; steps: Array<{ id: string; name: string }> | null };
  changeDescription: string;
  changelog: ChangelogEntry[];
  createdBy: string | null;
  createdAt: string;
  deployedAt: string | null;
  deployedBy: string | null;
}

const data = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const workflowLogicService = {
  rules: () => data(apiClient.get<BranchRule[]>('/workflow/branch-rules')),
  createRule: (body: { name: string; description?: string; branches: Branch[]; defaultAction?: string }) =>
    data(apiClient.post<BranchRule>('/workflow/branch-rules', body)),
  updateRule: (id: string, body: Partial<{ name: string; description: string; branches: Branch[]; defaultAction: string; status: string }>) =>
    data(apiClient.put<BranchRule>(`/workflow/branch-rules/${id}`, body)),
  deleteRule: (id: string) => data(apiClient.delete(`/workflow/branch-rules/${id}`)),
  testRule: (id: string, sample: Record<string, unknown>) =>
    data(apiClient.post<Evaluation>(`/workflow/branch-rules/${id}/test`, { data: sample })),

  scenarios: (ruleId?: string) =>
    data(apiClient.get<TestScenario[]>(`/workflow/test-scenarios${ruleId ? `?ruleId=${ruleId}` : ''}`)),
  createScenario: (body: { ruleId: string; name: string; description?: string; mockData: Record<string, unknown>; expectedBranch: string }) =>
    data(apiClient.post<TestScenario>('/workflow/test-scenarios', body)),
  deleteScenario: (id: string) => data(apiClient.delete(`/workflow/test-scenarios/${id}`)),
  runScenario: (id: string) => data(apiClient.post<TestScenario>(`/workflow/test-scenarios/${id}/run`, {})),
  runAll: () =>
    data(apiClient.post<{ total: number; passed: number; warnings: number; failed: number; scenarios: TestScenario[] }>(
      '/workflow/test-scenarios/run-all',
      {},
    )),

  policies: () => data(apiClient.get<ErrorPolicy[]>('/workflow/error-policies')),
  createPolicy: (body: Omit<ErrorPolicy, 'id' | 'description' | 'fallbackWorkflow'> & { description?: string; fallbackWorkflow?: string }) =>
    data(apiClient.post<ErrorPolicy>('/workflow/error-policies', body)),
  updatePolicy: (id: string, body: Partial<ErrorPolicy>) => data(apiClient.put<ErrorPolicy>(`/workflow/error-policies/${id}`, body)),
  failures: () => data(apiClient.get<Failure[]>('/workflow/failures')),
  retry: (id: string) => data(apiClient.post(`/workflow/failures/${id}/retry`, {})),
  resolve: (id: string, resolution: string) => data(apiClient.post(`/workflow/failures/${id}/resolve`, { resolution })),

  definitions: () =>
    data(apiClient.get<Array<{ id: string; name: string; version: number; status: string }>>('/workflow-repository/definitions')),
  versions: (definitionId?: string) =>
    data(apiClient.get<WorkflowVersion[]>(`/workflow/versions${definitionId ? `?definitionId=${definitionId}` : ''}`)),
  createVersion: (definitionId: string, changeDescription: string) =>
    data(apiClient.post<WorkflowVersion>(`/workflow/definitions/${definitionId}/versions`, { changeDescription })),
  deploy: (id: string) => data(apiClient.post<WorkflowVersion>(`/workflow/versions/${id}/deploy`, {})),
  rollback: (id: string) => data(apiClient.post<WorkflowVersion>(`/workflow/versions/${id}/rollback`, {})),
};

/** The API's error message (Nest puts it in `message`, sometimes a list). */
export function apiError(e: unknown): string {
  const anyE = e as { response?: { data?: { message?: unknown } }; message?: string };
  const m = anyE?.response?.data?.message ?? anyE?.message;
  if (Array.isArray(m)) return m.join('; ');
  return typeof m === 'string' && m ? m : 'Request failed';
}
