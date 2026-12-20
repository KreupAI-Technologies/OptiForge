import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export interface AutomationRuleDTO {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  trigger?: string;
  triggerDetails?: string;
  action?: string;
  status: string;
  frequency?: string;
  lastRun?: string;
  nextRun?: string;
  executionCount: number;
  successRate: number;
  avgExecutionTime?: string;
  category?: string;
  priority?: string;
  createdByName?: string;
  conditions?: AutomationConditionDTO[];
  actions?: AutomationActionDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface AutomationConditionDTO {
  field: string;
  operator: 'equals' | 'not_equals' | 'greater_than' | 'at_least' | 'less_than' | 'at_most' | 'contains' | 'is_set';
  value: string;
}

export interface AutomationActionDTO {
  type: 'notify' | 'email' | 'sms';
  /** RBAC role codes: every active holder. */
  roles?: string[];
  /** User ids or usernames. */
  users?: string[];
  /** Email addresses or phone numbers. */
  to?: string[];
  title: string;
  message: string;
  /** Append the event's own fields under the message. */
  includeDetails?: boolean;
}

export interface AutomationDeliveryReportDTO {
  delivered: string[];
  failed: Array<{ to: string; reason: string }>;
}

export interface AutomationCatalogueDTO {
  triggers: string[];
  events: Array<{ type: string; label: string; area: string }>;
  operators: AutomationConditionDTO['operator'][];
  actions: AutomationActionDTO['type'][];
}

export interface AutomationRunDTO {
  id: string;
  ruleId: string;
  trigger: 'event' | 'manual';
  eventType: string | null;
  status: 'completed' | 'failed' | 'no_recipients';
  delivered: number;
  detail: string | null;
  durationMs: number;
  createdAt: string;
}

/** The server's reason for a refused save, else the error's own message. */
export function automationError(e: unknown): string {
  const m = (e as any)?.response?.data?.message ?? (e as any)?.message;
  return Array.isArray(m) ? m.join('. ') : String(m || 'Request failed');
}

/** Event-name prefixes each screen's alert rules belong to. */
export const AUTOMATION_SCOPES: Record<string, string[]> = {
  procurement: ['purchase_', 'goods.', 'inspection.', 'rfp.', 'vendor.', 'contract.'],
  finance: ['invoice.', 'payment.'],
};

export function inAutomationScope(eventType: string | undefined, scope?: keyof typeof AUTOMATION_SCOPES): boolean {
  if (!scope) return true;
  const e = (eventType || '').toLowerCase();
  return AUTOMATION_SCOPES[scope].some((p) => e.startsWith(p));
}

/** "Sent to a, b. Not reached: c (reason)". */
export function reportSummary(r: AutomationDeliveryReportDTO): string {
  const ok = r.delivered.length ? `Sent to ${r.delivered.join(', ')}.` : 'Nothing was sent.';
  const bad = r.failed.map((f) => `${f.to} (${f.reason})`).join('; ');
  return bad ? `${ok} Not reached: ${bad}` : ok;
}

// ==================== Service Class ====================

class WorkflowAutomationService {
  private baseUrl = '/workflow/automation-rules';

  // The server scopes every endpoint to the signed-in company.
  private companyHeader(companyId: string): Record<string, string> {
    return {};
  }

  async findAll(
    companyId: string,
    filters?: { status?: string; category?: string },
  ): Promise<AutomationRuleDTO[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.category) params.append('category', filters.category);
    const qs = params.toString();
    const response = await apiClient.request<AutomationRuleDTO[]>({
      url: qs ? `${this.baseUrl}?${qs}` : this.baseUrl,
      method: 'GET',
      headers: this.companyHeader(companyId),
    });
    return response.data;
  }

  async findOne(companyId: string, id: string): Promise<AutomationRuleDTO> {
    const response = await apiClient.request<AutomationRuleDTO>({
      url: `${this.baseUrl}/${id}`,
      method: 'GET',
      headers: this.companyHeader(companyId),
    });
    return response.data;
  }

  async create(
    companyId: string,
    data: Partial<AutomationRuleDTO>,
  ): Promise<AutomationRuleDTO> {
    const response = await apiClient.request<AutomationRuleDTO>({
      url: this.baseUrl,
      method: 'POST',
      data,
      headers: this.companyHeader(companyId),
    });
    return response.data;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<AutomationRuleDTO>,
  ): Promise<AutomationRuleDTO> {
    const response = await apiClient.request<AutomationRuleDTO>({
      url: `${this.baseUrl}/${id}`,
      method: 'PATCH',
      data,
      headers: this.companyHeader(companyId),
    });
    return response.data;
  }

  async delete(companyId: string, id: string): Promise<void> {
    await apiClient.request<void>({
      url: `${this.baseUrl}/${id}`,
      method: 'DELETE',
      headers: this.companyHeader(companyId),
    });
  }

  async catalogue(): Promise<AutomationCatalogueDTO> {
    const response = await apiClient.request<AutomationCatalogueDTO>({ url: `${this.baseUrl}/catalogue`, method: 'GET' });
    return response.data;
  }

  async runs(id: string, limit = 50): Promise<AutomationRunDTO[]> {
    const response = await apiClient.request<AutomationRunDTO[]>({ url: `${this.baseUrl}/${id}/runs?limit=${limit}`, method: 'GET' });
    return response.data;
  }

  /**
   * Run the rule's actions now (no event: placeholders render empty). The
   * server stores the run and returns it with the rule's updated counters.
   */
  async run(
    companyId: string,
    id: string,
  ): Promise<{
    rule: AutomationRuleDTO;
    run: AutomationRunDTO;
    report: AutomationDeliveryReportDTO;
  }> {
    const response = await apiClient.request<{
      rule: AutomationRuleDTO;
      run: AutomationRunDTO;
      report: AutomationDeliveryReportDTO;
    }>({
      url: `${this.baseUrl}/${id}/run`,
      method: 'POST',
      data: {},
      headers: this.companyHeader(companyId),
    });
    return response.data;
  }
}

export const workflowAutomationService = new WorkflowAutomationService();
