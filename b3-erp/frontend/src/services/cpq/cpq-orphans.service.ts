// CPQ orphan-page services over the shared apiClient (auth cookie; the
// backend derives the tenant from the session). Endpoints return bare JSON.
// Failures throw an Error with the server's message: no silent fallbacks.
import { apiClient, call } from './http';

async function getJson<T>(path: string): Promise<T[]> {
  const body = await call<unknown>(() => apiClient.get(path), `Could not load ${path}`);
  if (Array.isArray(body)) return body as T[];
  const data = (body as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as T[]) : [];
}

function patchJson<T>(path: string, body: unknown): Promise<T> {
  return call<T>(() => apiClient.patch(path, body), `Could not update ${path}`);
}

async function deleteJson(path: string): Promise<boolean> {
  await call<unknown>(() => apiClient.delete(path), `Could not delete ${path}`);
  return true;
}

// ==================== Config Rules (products/rules) ====================

export interface CPQConfigRuleItem {
  id: string;
  companyId: string;
  name: string;
  type: 'compatibility' | 'dependency' | 'constraint' | 'pricing';
  condition: string | null;
  action: string | null;
  priority: number;
  status: 'active' | 'inactive';
  affectedProducts: number;
  createdAt: string;
  updatedAt: string;
}

export const cpqConfigRuleService = {
  findAll: (filters?: { type?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.type) qs.append('type', filters.type);
    if (filters?.status) qs.append('status', filters.status);
    const q = qs.toString();
    return getJson<CPQConfigRuleItem>(
      q ? `/cpq/config-rules?${q}` : '/cpq/config-rules',
    );
  },
  create: (data: Partial<CPQConfigRuleItem>) =>
    call<CPQConfigRuleItem>(() => apiClient.post('/cpq/config-rules', data), 'Could not create the rule'),
  update: (id: string, data: Partial<CPQConfigRuleItem>) =>
    patchJson<CPQConfigRuleItem>(`/cpq/config-rules/${id}`, data),
  remove: (id: string) => deleteJson(`/cpq/config-rules/${id}`),
};

// ==================== Compatibility (products/compatibility) ============

export interface CPQCompatibilityEntry {
  id: string;
  companyId: string;
  product1: string;
  product2: string;
  compatible: boolean;
  reason: string | null;
  severity: 'critical' | 'warning' | 'info' | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqCompatibilityService = {
  findAll: () =>
    getJson<CPQCompatibilityEntry>('/cpq/compatibility-entries'),
  /** CRUD adapter for the maintenance screen. */
  list: () => getJson<CPQCompatibilityEntry>('/cpq/compatibility-entries'),
  create: (data: Partial<CPQCompatibilityEntry>) => postJson<CPQCompatibilityEntry>('/cpq/compatibility-entries', data),
  update: (id: string, data: Partial<CPQCompatibilityEntry>) =>
    patchJson<CPQCompatibilityEntry>(`/cpq/compatibility-entries/${id}`, data),
  remove: async (id: string) => {
    await deleteJson(`/cpq/compatibility-entries/${id}`);
  },
};

// ==================== Cross-sell (guided-selling/cross-sell) ============

export interface CPQCrossSellRule {
  id: string;
  companyId: string;
  primaryProduct: {
    code?: string;
    name?: string;
    category?: string;
    value?: number;
  } | null;
  suggestedProduct: {
    code?: string;
    name?: string;
    category?: string;
    value?: number;
  } | null;
  relationship: 'complement' | 'essential' | 'upgrade' | 'bundle';
  coOccurrenceRate: number;
  avgAdditionalRevenue: number;
  conversionRate: number;
  customersCount: number;
  totalOpportunityValue: number;
  recommendationStrength: 'strong' | 'medium' | 'weak';
  activeCampaigns: number;
  createdAt: string;
  updatedAt: string;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return call<T>(() => apiClient.post(path, body), `Could not save ${path}`);
}

export const cpqCrossSellService = {
  findAll: () => getJson<CPQCrossSellRule>('/cpq/cross-sell-rules'),
  create: (data: Partial<CPQCrossSellRule>) =>
    postJson<CPQCrossSellRule>('/cpq/cross-sell-rules', data),
  remove: (id: string) => deleteJson(`/cpq/cross-sell-rules/${id}`),
};

// ==================== Recommendations (guided-selling/recommendations) ==

export interface CPQRecommendation {
  id: string;
  companyId: string;
  customerId: string | null;
  customerName: string | null;
  segment: string | null;
  productCode: string | null;
  productName: string | null;
  category: string | null;
  recommendationType:
    | 'best-match'
    | 'upgrade'
    | 'alternative'
    | 'frequently-bought'
    | 'trending';
  confidenceScore: number;
  estimatedValue: number;
  reason: string | null;
  basedOn: string | null;
  priority: 'high' | 'medium' | 'low';
  aiGenerated: boolean;
  acceptanceRate: number;
  expiresDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqRecommendationService = {
  findAll: (filters?: { customerId?: string; priority?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.customerId) qs.append('customerId', filters.customerId);
    if (filters?.priority) qs.append('priority', filters.priority);
    const q = qs.toString();
    return getJson<CPQRecommendation>(
      q ? `/cpq/recommendations?${q}` : '/cpq/recommendations',
    );
  },
  create: (data: Partial<CPQRecommendation>) =>
    postJson<CPQRecommendation>('/cpq/recommendations', data),
  remove: (id: string) => deleteJson(`/cpq/recommendations/${id}`),
};

// ==================== Code lists (settings/numbering) ===================

export interface CPQCodeListItem {
  id: string;
  companyId: string;
  listType: 'branch' | 'category';
  name: string;
  code: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export const cpqCodeListService = {
  findAll: (listType?: 'branch' | 'category') => {
    const q = listType ? `?listType=${listType}` : '';
    return getJson<CPQCodeListItem>(`/cpq/code-lists${q}`);
  },
};

// ==================== Integration sync logs (integration/crm) ===========

export interface CPQIntegrationSyncLog {
  id: string;
  companyId: string;
  system: string;
  operation: string | null;
  records: number;
  status: 'success' | 'error' | 'warning';
  duration: string | null;
  message: string | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqIntegrationSyncLogService = {
  findAll: (filters?: { system?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.system) qs.append('system', filters.system);
    if (filters?.status) qs.append('status', filters.status);
    const q = qs.toString();
    return getJson<CPQIntegrationSyncLog>(
      q ? `/cpq/integration-sync-logs?${q}` : '/cpq/integration-sync-logs',
    );
  },
};

// ==================== Second-pass orphan services ======================

// -------- Workflow requests (workflow/legal, workflow/executive) --------

export interface CPQWorkflowRequest {
  id: string;
  companyId: string;
  requestType: 'legal' | 'executive' | 'discount';
  reference: string | null;
  documentNumber: string | null;
  customerName: string | null;
  value: number;
  requestedBy: string | null;
  assignedTo: string | null;
  priority: string | null;
  status: string | null;
  requestDate: string | null;
  dueDate: string | null;
  payload: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqWorkflowRequestService = {
  findAll: (filters?: { requestType?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.requestType) qs.append('requestType', filters.requestType);
    if (filters?.status) qs.append('status', filters.status);
    const q = qs.toString();
    return getJson<CPQWorkflowRequest>(
      q ? `/cpq/workflow-requests?${q}` : '/cpq/workflow-requests',
    );
  },
  update: (id: string, data: Partial<CPQWorkflowRequest>) =>
    patchJson<CPQWorkflowRequest>(`/cpq/workflow-requests/${id}`, data),
  remove: (id: string) => deleteJson(`/cpq/workflow-requests/${id}`),
};

// -------- Quote versions (quotes/versions) ------------------------------

export interface CPQQuoteVersionRow {
  id: string;
  companyId: string;
  quoteNumber: string | null;
  version: string | null;
  customerName: string | null;
  value: number;
  changes: string[] | null;
  changeType:
    | 'price-increase'
    | 'price-decrease'
    | 'items-added'
    | 'items-removed'
    | 'terms-updated';
  createdBy: string | null;
  createdDate: string | null;
  status: 'draft' | 'sent' | 'current' | 'superseded';
  createdAt: string;
  updatedAt: string;
}

export const cpqQuoteVersionService = {
  findAll: (filters?: { quoteNumber?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.quoteNumber) qs.append('quoteNumber', filters.quoteNumber);
    if (filters?.status) qs.append('status', filters.status);
    const q = qs.toString();
    return getJson<CPQQuoteVersionRow>(
      q ? `/cpq/quote-versions-list?${q}` : '/cpq/quote-versions-list',
    );
  },
};

// -------- Notification settings (settings/notifications) ----------------

export interface CPQNotificationSettingRow {
  id: string;
  companyId: string;
  settingType: 'email-template' | 'escalation-rule' | 'toggle' | 'threshold';
  name: string | null;
  subject: string | null;
  enabled: boolean;
  config: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqNotificationSettingService = {
  findAll: (settingType?: string) => {
    const q = settingType ? `?settingType=${settingType}` : '';
    return getJson<CPQNotificationSettingRow>(`/cpq/notification-settings${q}`);
  },
  create: (data: Partial<CPQNotificationSettingRow>) =>
    postJson<CPQNotificationSettingRow>('/cpq/notification-settings', data),
  update: (id: string, data: Partial<CPQNotificationSettingRow>) =>
    patchJson<CPQNotificationSettingRow>(`/cpq/notification-settings/${id}`, data),
  remove: async (id: string) => {
    await deleteJson(`/cpq/notification-settings/${id}`);
  },
  /** Sends an email template with sample values to the signed-in user. */
  sendTest: (id: string) => postJson<{ sentTo: string; title: string }>(`/cpq/notification-settings/${id}/test`, {}),
};

/**
 * CRUD adapter over one kind of notification setting row: the row's
 * `config` keys are flattened into the record and `enabled` reads as isActive.
 */
export function notificationRows(settingType: CPQNotificationSettingRow['settingType'], configKeys: string[]) {
  type Flat = CPQNotificationSettingRow & { isActive: boolean } & Record<string, unknown>;
  const toFlat = (r: CPQNotificationSettingRow): Flat => ({ ...(r.config ?? {}), ...r, isActive: r.enabled !== false });
  const toRow = (d: Partial<Flat>): Partial<CPQNotificationSettingRow> => {
    const config: Record<string, unknown> = {};
    configKeys.forEach((k) => {
      if (k in d) config[k] = d[k];
    });
    const row: Partial<CPQNotificationSettingRow> = { settingType };
    if ('name' in d) row.name = d.name ?? null;
    if ('subject' in d) row.subject = d.subject ?? null;
    if ('isActive' in d) row.enabled = !!d.isActive;
    if (Object.keys(config).length) row.config = config;
    return row;
  };
  return {
    list: async () => (await cpqNotificationSettingService.findAll(settingType)).map(toFlat),
    create: async (d: Partial<Flat>) => toFlat(await cpqNotificationSettingService.create(toRow(d))),
    update: async (id: string, d: Partial<Flat>) => {
      // A partial update (e.g. the active toggle) must not wipe the config.
      const patch = toRow(d);
      if (patch.config) {
        const current = (await cpqNotificationSettingService.findAll(settingType)).find((r) => r.id === id);
        patch.config = { ...(current?.config ?? {}), ...patch.config };
      }
      return toFlat(await cpqNotificationSettingService.update(id, patch));
    },
    remove: (id: string) => cpqNotificationSettingService.remove(id),
  };
}

// -------- Permission roles (settings/permissions) -----------------------

export interface CPQPermissionRole {
  id: string;
  companyId: string;
  name: string | null;
  description: string | null;
  usersCount: number;
  permissions: Record<string, any> | null;
  approvalLimit: number | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqPermissionRoleService = {
  findAll: () => getJson<CPQPermissionRole>('/cpq/permission-roles'),
  create: (body: Partial<CPQPermissionRole>) =>
    call<CPQPermissionRole>(() => apiClient.post('/cpq/permission-roles', body), 'Could not create the role'),
  update: (id: string, body: Partial<CPQPermissionRole>) => patchJson<CPQPermissionRole>(`/cpq/permission-roles/${id}`, body),
};

// -------- Integration endpoints (integration/cad|ecommerce|erp) ---------

export interface CPQIntegrationEndpoint {
  id: string;
  companyId: string;
  system: string;
  name: string | null;
  type: string | null;
  status: 'connected' | 'disconnected' | 'error';
  version: string | null;
  lastSync: string | null;
  recordCount: number;
  metadata: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqIntegrationEndpointService = {
  findAll: (filters?: { system?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (filters?.system) qs.append('system', filters.system);
    if (filters?.status) qs.append('status', filters.status);
    const q = qs.toString();
    return getJson<CPQIntegrationEndpoint>(
      q ? `/cpq/integration-endpoints?${q}` : '/cpq/integration-endpoints',
    );
  },
};

// -------- Config steps (products/configurator) --------------------------

export interface CPQConfigStep {
  id: string;
  companyId: string;
  title: string | null;
  stepOrder: number;
  completed: boolean;
  active: boolean;
  options:
    | {
        id?: string;
        name?: string;
        price?: number;
        selected?: boolean;
        image?: string;
      }[]
    | null;
  createdAt: string;
  updatedAt: string;
}

export const cpqConfigStepService = {
  findAll: () => getJson<CPQConfigStep>('/cpq/config-steps'),
};
