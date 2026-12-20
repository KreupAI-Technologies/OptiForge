// IT-Admin Service
// Typed fetch client for net-new it-admin endpoints (NestJS domain backend).

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Types
// ============================================================================

/** A system scheduled job (a @Cron job that really runs). */
export interface ScheduledJobDto {
  jobName: string;
  module: string;
  cron: string | null;
  nextRun: string | null;
  lastRun: { startedAt: string; finishedAt: string | null; status: string; error: string | null } | null;
  runs30d: number;
  failed30d: number;
  avgDurationMs: number | null;
}

export interface ScheduledJobRunDto {
  jobName: string;
  slot: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  error: string | null;
  host?: string | null;
  durationMs: number | null;
}

export interface AutomationRuleDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  category: string;
  trigger?: string;
  triggerType?: string;
  conditions?: string[];
  actions?: string[];
  status: string;
  enabled: boolean;
  priority: string;
  lastTriggered?: string;
  executionCount: number;
  successCount: number;
  failureCount: number;
  successRate: number;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRuleDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  eventType: string;
  channel: string; // 'email' | 'sms' | 'in-app'
  recipients?: string[];
  conditions?: Record<string, unknown> | null;
  isActive: boolean;
  lastFiredAt?: string | null;
  fireCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationEventType {
  value: string;
  group: string;
}

export interface NotificationRuleTestReport {
  channel: string;
  delivered: string[];
  failed: Array<{ to: string; reason: string }>;
}

export interface SecurityAlertDto {
  id: string;
  companyId?: string;
  /** The alert rule that raised it (AlertRuleDto.key). */
  type: string;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  title: string;
  description?: string;
  timestamp?: string;
  /** The rule's name. */
  source?: string;
  ipAddress?: string;
  userId?: string;
  userName?: string;
  status: 'new' | 'investigating' | 'resolved' | 'dismissed' | string;
  /** Notes, one line per status change. */
  actionTaken?: string;
  assignedTo?: string;
  occurrences: number;
  lastSeenAt?: string | null;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityAlertSummary {
  open: number;
  critical: number;
  high: number;
  last24h: number;
  resolved30d: number;
}

/** A built-in security alert rule with this company's settings. */
export interface AlertRuleDto {
  key: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  severity: 'low' | 'medium' | 'high' | 'critical' | string;
  counted: boolean;
  threshold: number | null;
  windowMinutes: number | null;
  thresholdRange: { min: number; max: number } | null;
  notifyAdmins: boolean;
  notifyInApp: boolean;
  notifyEmails: string[];
  customised: boolean;
  alertsLast30Days: number;
  lastAlertAt: string | null;
}

export type AlertRuleUpdate = Partial<
  Pick<AlertRuleDto, 'enabled' | 'severity' | 'threshold' | 'windowMinutes' | 'notifyAdmins' | 'notifyInApp' | 'notifyEmails'>
>;

export interface UserPasswordStatusDto {
  id: string;
  userId: string;
  userName: string;
  email: string;
  department: string;
  lastChanged: string | null;
  daysOld: number | null;
  status: string;
  strength: string;
  expiresIn: number | null;
  failedAttempts: number;
  locked: boolean;
}

export interface IpWhitelistEntryDto {
  id: string;
  companyId?: string;
  ipAddress: string;
  type?: string;
  description?: string;
  category?: string;
  addedBy?: string;
  addedDate?: string;
  lastAccess?: string;
  accessCount?: number;
  status: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItUserDto {
  id: string;
  employeeId?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  displayName?: string;
  phone?: string;
  department?: string;
  jobTitle?: string;
  roleId?: string;
  roleName?: string;
  status: string;
  lastLogin?: string;
  passwordChangedAt?: string;
  twoFactorEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateItUserDto {
  employeeId?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  department?: string;
  jobTitle?: string;
  roleId?: string;
  password?: string;
  twoFactorEnabled?: boolean;
}

export interface UpdateItUserDto {
  firstName?: string;
  lastName?: string;
  phone?: string;
  department?: string;
  jobTitle?: string;
  roleId?: string;
  status?: string;
  twoFactorEnabled?: boolean;
}

export interface PasswordPolicyDto {
  id: string;
  companyId?: string;
  minLength: number;
  maxLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumbers: boolean;
  requireSpecialChars: boolean;
  expiryDays: number;
  historyCount: number;
  lockoutThreshold: number;
  lockoutDurationMinutes: number;
  mfaRequired: boolean;
  extra?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationSettingDto {
  id: string;
  companyId?: string;
  category: string;
  name: string;
  description?: string;
  channels?: Record<string, boolean>;
  priority: string;
  roles?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserGroupDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  memberCount: number;
  permissions?: string[];
  members?: Array<{ id: string; name: string; email: string; role: string }>;
  createdDate?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseFeatureDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  category: string;
  enabled: boolean;
  included: boolean;
  tier?: string;
  usageLimit?: number;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseUserDto {
  id: string;
  companyId?: string;
  name: string;
  email?: string;
  role?: string;
  department?: string;
  licenseType: string;
  status: string;
  assignedDate?: string;
  lastActive?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SecurityPolicyDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  type: string;
  enabled: boolean;
  appliedRoles?: string[];
  severity: string;
  config?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookEndpointDto {
  id: string;
  companyId?: string;
  name: string;
  url?: string;
  events?: string[];
  status: string;
  /** Present only in the answer to create and rotate-secret. */
  secret?: string;
  secretHint?: string | null;
  lastTriggered?: string;
  successCount: number;
  failureCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookDeliveryDto {
  id: string;
  endpointId: string;
  eventType: string;
  status: 'pending' | 'delivered' | 'failed';
  attempts: number;
  nextAttemptAt: string;
  responseStatus: number | null;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
}

export interface ApiEndpointDto {
  id: string;
  companyId?: string;
  name: string;
  method: string;
  path?: string;
  description?: string;
  category: string;
  enabled: boolean;
  authRequired: boolean;
  parameters?: any;
  rateLimit?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BackupRecordDto {
  id: string;
  companyId?: string;
  name: string;
  type: string;
  status: string;
  size?: string;
  location?: string;
  startedAt?: string;
  completedAt?: string;
  duration?: string;
  automated: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExportDatasetDto {
  id: string;
  companyId?: string;
  name: string;
  category: string;
  recordCount: number;
  size?: string;
  exportable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserSessionUserDto {
  id?: string;
  fullName?: string;
  email?: string;
  department?: string;
  userType?: string;
}

export interface UserSessionDto {
  id: string;
  userId: string;
  sessionToken?: string;
  status: string;
  ipAddress: string;
  userAgent?: string;
  device?: string;
  browser?: string;
  os?: string;
  location?: string;
  expiresAt?: string;
  lastActivityAt?: string;
  createdAt?: string;
  updatedAt?: string;
  user?: UserSessionUserDto;
}

export interface UserSessionStatsDto {
  totalSessions: number;
  activeSessions: number;
  uniqueUsers: number;
  mobileDevices: number;
  byStatus: Record<string, number>;
}

export interface AuditLogDto {
  id: string;
  userId?: string;
  userName?: string;
  action?: string;
  module?: string;
  entityType?: string;
  entityId?: string;
  description?: string;
  status?: string;
  severity?: string;
  ipAddress?: string;
  createdAt: string;
}

export interface AuditLogPageDto {
  data: AuditLogDto[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface ErrorGroupDto {
  id: string;
  fingerprint: string;
  source: 'http' | 'job' | string;
  errorName: string;
  message: string;
  route: string | null;
  topFrame: string | null;
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  lastCorrelationId: string | null;
  status: 'open' | 'resolved' | 'ignored' | string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  regressedAt: string | null;
  note: string | null;
  last24h: number;
  companiesAffected: number;
  usersAffected: number;
}

export interface ErrorOccurrenceDto {
  id: string;
  at: string;
  method: string | null;
  path: string | null;
  status: number | null;
  correlationId: string | null;
  companyId: string | null;
  userId: string | null;
  instanceId: string | null;
}

export interface ErrorGroupDetailDto extends Omit<ErrorGroupDto, 'last24h' | 'companiesAffected' | 'usersAffected'> {
  sampleStack: string | null;
  recent: ErrorOccurrenceDto[];
}

export interface ErrorStatsDto {
  open: number;
  regressed: number;
  new24h: number;
  occurrences24h: number;
}

export type HealthStatus = 'healthy' | 'warning' | 'critical' | 'unknown';

export interface SystemHealthCheckDto {
  key: string;
  name: string;
  category: string;
  status: HealthStatus;
  value: string;
  detail: string;
}

/** One running backend process and its latest telemetry. */
export interface ServerInstanceDto {
  instanceId: string;
  hostname: string;
  pid: number;
  appVersion: string | null;
  nodeVersion: string;
  cpuCount: number;
  online: boolean;
  status: HealthStatus;
  uptime: string;
  startedAt: string;
  lastSeenAt: string;
  latest: Partial<Record<'cpuPct' | 'memPct' | 'diskPct' | 'load1' | 'rssMb' | 'heapUsedMb' | 'eventLoopLagMs' | 'dbLatencyMs' | 'requests' | 'errors5xx' | 'p95Ms', number | null>> | null;
  current: boolean;
}

export interface SystemHealthDto {
  status: HealthStatus;
  checkedAt: string;
  checks: SystemHealthCheckDto[];
  instances: ServerInstanceDto[];
}

export interface PerformancePointDto {
  at: string;
  cpuPct: number | null;
  memPct: number | null;
  diskPct: number | null;
  eventLoopLagMs: number | null;
  dbLatencyMs: number | null;
  heapUsedMb: number | null;
  requestsPerMin: number;
  errors5xx: number;
  errorRatePct: number | null;
  avgMs: number | null;
  p95Ms: number | null;
}

export interface PerformanceDto {
  hours: number;
  bucketMinutes: number;
  series: PerformancePointDto[];
  totals: { requests: number; errors5xx: number; errorRatePct: number | null; p95Ms: number | null };
  routes: Array<{ method: string; route: string; requests: number; errors5xx: number; avgMs: number }>;
}

export interface ComplianceRequirementDto {
  id: string;
  companyId?: string;
  standard: string;
  requirement: string;
  description?: string;
  category: string;
  status: string;
  severity: string;
  compliance: number;
  lastAssessed?: string;
  nextReview?: string;
  owner?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplianceReportDto {
  generatedAt: string;
  totalRequirements: number;
  overallCompliance: number;
  byStatus: Record<string, number>;
  bySeverity: Record<string, number>;
  byStandard: Array<{
    standard: string;
    count: number;
    averageCompliance: number;
  }>;
}

export interface SystemConfigValueDto {
  key: string;
  value: any;
  /** user = your own, company = your company's, platform = every company's. */
  scope?: 'user' | 'company' | 'platform';
  /** Nothing saved at this scope yet: the platform default is shown. */
  isDefault?: boolean;
}

export interface EmailStatsDto {
  sent24h: number;
  sentThisMonth: number;
  failed: number;
  skipped: number;
  deliveryRate: number;
}

export type SmtpSecurity = 'starttls' | 'ssl' | 'none';

/** The signed-in company's outgoing mail settings (the password is never returned). */
export interface EmailSettingsDto {
  companyId: string;
  sendingEnabled: boolean;
  useOwnServer: boolean;
  host: string | null;
  port: number;
  security: SmtpSecurity;
  username: string | null;
  hasPassword: boolean;
  fromName: string | null;
  fromEmail: string | null;
  replyTo: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
  platform: { configured: boolean; from: string };
}

export interface EmailSettingsInput {
  sendingEnabled?: boolean;
  useOwnServer?: boolean;
  host?: string | null;
  port?: number;
  security?: SmtpSecurity;
  username?: string | null;
  /** Empty keeps the saved password. */
  password?: string;
  clearPassword?: boolean;
  fromName?: string | null;
  fromEmail?: string | null;
  replyTo?: string | null;
}

export interface EmailTestResultDto {
  success: boolean;
  message: string;
  server: 'company' | 'platform';
}

export type SsoProvider = 'google' | 'azure' | 'okta' | 'oidc';

export interface SsoSettingsDto {
  enabled: boolean;
  provider: SsoProvider;
  issuer: string | null;
  clientId: string | null;
  hasClientSecret: boolean;
  allowedDomains: string[];
  requireSso: boolean;
  lastLoginAt: string | null;
  updatedAt: string | null;
  redirectUri: string;
}

export interface SsoSettingsInput {
  enabled?: boolean;
  provider?: SsoProvider;
  issuer?: string | null;
  clientId?: string | null;
  /** Empty keeps the saved secret. */
  clientSecret?: string;
  allowedDomains?: string[];
  requireSso?: boolean;
}

export interface EmailLogDto {
  id: string;
  toAddress: string;
  subject: string;
  kind: string;
  status: 'sent' | 'failed' | 'skipped';
  server: 'company' | 'platform';
  error: string | null;
  attachmentCount: number;
  createdAt: string;
}

export interface NotificationMetricsDto {
  totalNotifications: number;
  last30Days: number;
  byChannel: Record<string, number>;
  byPriority: Record<string, number>;
  configuredSettings: number;
  criticalSettings: number;
}

export interface ComplianceViolationDto {
  id: string;
  companyId?: string;
  requirementId?: string;
  category: string;
  requirement?: string;
  description?: string;
  severity: string;
  status: string;
  affectedEntity?: string;
  detectedBy?: string;
  assignedTo?: string;
  detectedAt?: string;
  dueDate?: string;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CleanupTaskDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  category: string;
  impact: string;
  estimatedSpace?: string;
  recordCount: number;
  automated: boolean;
  enabled: boolean;
  lastRunAt?: string;
  recordsAffected: number;
  /** purge = deletes matching rows when run; review = lists duplicates only. */
  action: 'purge' | 'review';
  createdAt: string;
  updatedAt: string;
}

export interface CleanupDuplicateGroupDto {
  match: string;
  value: string;
  records: Array<{ id: string; code: string; name: string }>;
}

export interface CleanupRunResultDto {
  task: CleanupTaskDto;
  ranAt: string;
  recordsAffected: number;
  estimatedSpace: string;
}

export interface ExportTemplateDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  dataset?: string;
  format: string;
  tables?: string[];
  columns?: string[];
  filters?: string[];
  lastUsedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ImportColumnDto {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'enum';
  required?: boolean;
  values?: string[];
}

export interface ImportDatasetDto {
  key: string;
  label: string;
  keyColumn: string;
  columns: ImportColumnDto[];
}

export interface ImportPreviewDto {
  dataset: string;
  total: number;
  valid: number;
  errors: Array<{ row: number; messages: string[] }>;
  unknownColumns: string[];
  rows: Array<Record<string, unknown>>;
}

export interface ImportResultDto {
  dataset: string;
  total: number;
  imported: number;
  failure: { row: number; message: string } | null;
}

export interface IntegrationConfigDto {
  id: string;
  companyId?: string;
  name: string;
  category?: string;
  description?: string;
  status?: string;
  icon?: string;
  config?: Record<string, any>;
  lastSync?: string;
  syncFrequency?: string;
  features?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface RoleDto {
  id: string;
  code?: string;
  name: string;
  description?: string;
  roleType?: string;
  status?: string;
  userCount?: number;
  applicableModules?: string[];
  permissions?: any[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomFieldDto {
  id: string;
  companyId?: string;
  name: string;
  label?: string;
  module?: string;
  fieldType?: string;
  required?: boolean;
  defaultValue?: string;
  options?: string[];
  validation?: string;
  helpText?: string;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface DocumentTemplateDto {
  id: string;
  companyId?: string;
  name: string;
  description?: string;
  type?: string;
  category?: string;
  content?: string;
  variables?: string[];
  format?: string;
  lastModified?: string;
  usageCount?: number;
  isDefault?: boolean;
  active?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface TwoFactorSettingDto {
  id: string;
  companyId?: string;
  enabled: boolean;
  required: boolean;
  allowedMethods?: string[];
  gracePeriodDays: number;
  config?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface TwoFactorEnrollmentStatusDto {
  id: string;
  userId: string;
  userName: string;
  email: string;
  department: string;
  role: string;
  status: string; // Enrolled | Pending | Not Enrolled
  method: string;
  enrolled: boolean;
  enrolledDate: string;
  lastVerifiedAt: string | null;
  backupCodes: number;
}

// ============================================================================
// Helpers
// ============================================================================

export interface PlatformHealthCheck {
  name: string;
  up: boolean;
  detail?: string;
}

export interface PlatformHealth {
  /** False when the backend did not answer at all. */
  reachable: boolean;
  uptimeSeconds: number | null;
  checks: PlatformHealthCheck[];
  checkedAt: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    // Auth is carried by the HttpOnly `access_token` cookie set on login.
    // `credentials: 'include'` attaches it so JwtAuthGuard-protected it-admin
    // endpoints (users, etc.) receive the token. Matches api-client.ts.
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status}) for ${path}`;
    try {
      const body = await res.json();
      if (body?.message) message = Array.isArray(body.message) ? body.message.join(', ') : String(body.message);
    } catch {
      // not JSON
    }
    throw new Error(message);
  }
  if (res.status === 204) {
    return undefined as unknown as T;
  }
  return (await res.json()) as T;
}

function qs(params?: Record<string, string | undefined>): string {
  if (!params) return '';
  const entries = Object.entries(params).filter(
    ([, v]) => v !== undefined && v !== '',
  ) as [string, string][];
  if (entries.length === 0) return '';
  return '?' + new URLSearchParams(entries).toString();
}

// ============================================================================
// Service
// ============================================================================

/** Fetches a file download (cookie auth) and returns it with its suggested name. */
async function downloadFile(url: string, fallbackName: string): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      message = (await res.json())?.message ?? message;
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  return { blob: await res.blob(), filename };
}

/** Posts a file as multipart (cookie auth); errors carry the server's message. */
async function uploadImport<T>(url: string, file: File): Promise<T> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(url, { method: 'POST', body: form, credentials: 'include' });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(body?.message ?? `Upload failed (${res.status})`) as Error & { rowErrors?: ImportPreviewDto['errors'] };
    err.rowErrors = body?.errors;
    throw err;
  }
  return (body?.data ?? body) as T;
}

/** Saves a downloaded blob through the browser. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

class ItAdminServiceClass {
  // --- Scheduled Jobs (system cron jobs) ---
  async getScheduledJobs(): Promise<ScheduledJobDto[]> {
    return request<ScheduledJobDto[]>('/it-admin/scheduled-jobs');
  }

  async getScheduledJobRuns(params?: { jobName?: string; limit?: string }): Promise<ScheduledJobRunDto[]> {
    return request<ScheduledJobRunDto[]>(`/it-admin/scheduled-jobs/runs${qs(params)}`);
  }

  /** System administrators only. */
  async runScheduledJob(jobName: string): Promise<{ jobName: string; ran: boolean; message: string }> {
    return request<{ jobName: string; ran: boolean; message: string }>(
      `/it-admin/scheduled-jobs/${encodeURIComponent(jobName)}/run`,
      { method: 'POST' },
    );
  }

  // --- Automation Rules ---
  async getAutomationRules(params?: {
    companyId?: string;
    category?: string;
    status?: string;
  }): Promise<AutomationRuleDto[]> {
    return request<AutomationRuleDto[]>(
      `/it-admin/automation-rules${qs(params)}`,
    );
  }

  async createAutomationRule(
    data: Partial<AutomationRuleDto>,
  ): Promise<AutomationRuleDto> {
    return request<AutomationRuleDto>('/it-admin/automation-rules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateAutomationRule(
    id: string,
    data: Partial<AutomationRuleDto>,
  ): Promise<AutomationRuleDto> {
    return request<AutomationRuleDto>(`/it-admin/automation-rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteAutomationRule(id: string): Promise<void> {
    return request<void>(`/it-admin/automation-rules/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Notification Rules ---
  async getNotificationRules(params?: {
    companyId?: string;
    eventType?: string;
    channel?: string;
    isActive?: string;
  }): Promise<NotificationRuleDto[]> {
    return request<NotificationRuleDto[]>(
      `/it-admin/notification-rules${qs(params)}`,
    );
  }

  async createNotificationRule(
    data: Partial<NotificationRuleDto>,
  ): Promise<NotificationRuleDto> {
    return request<NotificationRuleDto>('/it-admin/notification-rules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateNotificationRule(
    id: string,
    data: Partial<NotificationRuleDto>,
  ): Promise<NotificationRuleDto> {
    return request<NotificationRuleDto>(`/it-admin/notification-rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async toggleNotificationRule(
    id: string,
    isActive?: boolean,
  ): Promise<NotificationRuleDto> {
    return request<NotificationRuleDto>(
      `/it-admin/notification-rules/${id}/toggle`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      },
    );
  }

  /** Event names a rule can listen to (the EventBus event types). */
  async getNotificationEventTypes(): Promise<NotificationEventType[]> {
    return request<NotificationEventType[]>('/it-admin/notification-rules/event-types');
  }

  /** Sends the rule once now with a sample event; reports who it reached. */
  async testNotificationRule(id: string): Promise<NotificationRuleTestReport> {
    return request<NotificationRuleTestReport>(`/it-admin/notification-rules/${id}/test`, { method: 'POST' });
  }

  async deleteNotificationRule(id: string): Promise<void> {
    return request<void>(`/it-admin/notification-rules/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Security Alerts ---
  async getSecurityAlerts(params?: {
    severity?: string;
    status?: string;
    type?: string;
    limit?: number;
  }): Promise<SecurityAlertDto[]> {
    const query = qs({ ...params, limit: params?.limit ? String(params.limit) : undefined });
    return request<SecurityAlertDto[]>(`/it-admin/security-alerts${query}`);
  }

  async getSecurityAlertSummary(): Promise<SecurityAlertSummary> {
    return request<SecurityAlertSummary>('/it-admin/security-alerts/summary');
  }

  /** Investigate, resolve or dismiss (resolve/dismiss need a note). */
  async setSecurityAlertStatus(id: string, status: string, note?: string): Promise<SecurityAlertDto> {
    return request<SecurityAlertDto>(`/it-admin/security-alerts/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, note }),
    });
  }

  // --- Alert Rules (built-in detectors, per-company settings) ---
  async getAlertRules(): Promise<AlertRuleDto[]> {
    return request<AlertRuleDto[]>('/it-admin/alert-rules');
  }

  async updateAlertRule(key: string, data: AlertRuleUpdate): Promise<AlertRuleDto> {
    return request<AlertRuleDto>(`/it-admin/alert-rules/${key}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async resetAlertRule(key: string): Promise<AlertRuleDto> {
    return request<AlertRuleDto>(`/it-admin/alert-rules/${key}/reset`, { method: 'PUT' });
  }

  // --- IP Whitelist ---
  async getIpWhitelist(params?: {
    companyId?: string;
    category?: string;
    status?: string;
  }): Promise<IpWhitelistEntryDto[]> {
    return request<IpWhitelistEntryDto[]>(
      `/it-admin/ip-whitelist${qs(params)}`,
    );
  }

  async createIpWhitelistEntry(
    data: Partial<IpWhitelistEntryDto>,
  ): Promise<IpWhitelistEntryDto> {
    return request<IpWhitelistEntryDto>('/it-admin/ip-whitelist', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async deleteIpWhitelistEntry(id: string): Promise<void> {
    return request<void>(`/it-admin/ip-whitelist/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Users ---
  async getUsers(params?: {
    status?: string;
    userType?: string;
    department?: string;
    search?: string;
  }): Promise<ItUserDto[]> {
    return request<ItUserDto[]>(`/it-admin/users${qs(params)}`);
  }

  async createUser(data: CreateItUserDto): Promise<ItUserDto> {
    return request<ItUserDto>('/it-admin/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateUser(id: string, data: UpdateItUserDto): Promise<ItUserDto> {
    return request<ItUserDto>(`/it-admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deactivateUser(id: string, reason?: string): Promise<ItUserDto> {
    return request<ItUserDto>(`/it-admin/users/${id}/deactivate`, {
      method: 'PATCH',
      body: JSON.stringify({ reason: reason ?? 'Deactivated from console' }),
    });
  }

  async activateUser(id: string): Promise<ItUserDto> {
    return request<ItUserDto>(`/it-admin/users/${id}/activate`, {
      method: 'PATCH',
    });
  }

  async unlockUser(id: string): Promise<ItUserDto> {
    return request<ItUserDto>(`/it-admin/users/${id}/unlock`, {
      method: 'PATCH',
    });
  }

  // --- Password Policy ---
  async getPasswordPolicy(companyId?: string): Promise<PasswordPolicyDto> {
    return request<PasswordPolicyDto>(
      `/it-admin/password-policy${qs({ companyId })}`,
    );
  }

  async savePasswordPolicy(
    data: Partial<PasswordPolicyDto>,
    companyId?: string,
  ): Promise<PasswordPolicyDto> {
    return request<PasswordPolicyDto>(
      `/it-admin/password-policy${qs({ companyId })}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      },
    );
  }

  async getPasswordStatuses(
    companyId?: string,
  ): Promise<UserPasswordStatusDto[]> {
    return request<UserPasswordStatusDto[]>(
      `/it-admin/password-policy/user-status${qs({ companyId })}`,
    );
  }

  // --- Notification Settings ---
  async getNotificationSettings(params?: {
    companyId?: string;
    category?: string;
  }): Promise<NotificationSettingDto[]> {
    return request<NotificationSettingDto[]>(
      `/it-admin/notification-settings${qs(params)}`,
    );
  }

  async saveNotificationSettings(
    items: Array<Partial<NotificationSettingDto>>,
  ): Promise<NotificationSettingDto[]> {
    return request<NotificationSettingDto[]>(
      '/it-admin/notification-settings/bulk',
      {
        method: 'PUT',
        body: JSON.stringify(items),
      },
    );
  }

  // --- User Groups ---
  async getUserGroups(params?: {
    companyId?: string;
    status?: string;
  }): Promise<UserGroupDto[]> {
    return request<UserGroupDto[]>(`/it-admin/user-groups${qs(params)}`);
  }

  async createUserGroup(data: Partial<UserGroupDto>): Promise<UserGroupDto> {
    return request<UserGroupDto>('/it-admin/user-groups', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateUserGroup(
    id: string,
    data: Partial<UserGroupDto>,
  ): Promise<UserGroupDto> {
    return request<UserGroupDto>(`/it-admin/user-groups/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteUserGroup(id: string): Promise<void> {
    return request<void>(`/it-admin/user-groups/${id}`, { method: 'DELETE' });
  }

  // --- License Features ---
  async getLicenseFeatures(params?: {
    companyId?: string;
    category?: string;
  }): Promise<LicenseFeatureDto[]> {
    return request<LicenseFeatureDto[]>(
      `/it-admin/license-features${qs(params)}`,
    );
  }

  async updateLicenseFeature(
    id: string,
    data: Partial<LicenseFeatureDto>,
  ): Promise<LicenseFeatureDto> {
    return request<LicenseFeatureDto>(`/it-admin/license-features/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // --- License Users ---
  async getLicenseUsers(params?: {
    companyId?: string;
    status?: string;
    licenseType?: string;
  }): Promise<LicenseUserDto[]> {
    return request<LicenseUserDto[]>(`/it-admin/license-users${qs(params)}`);
  }

  async createLicenseUser(data: Partial<LicenseUserDto>): Promise<LicenseUserDto> {
    return request<LicenseUserDto>('/it-admin/license-users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateLicenseUser(
    id: string,
    data: Partial<LicenseUserDto>,
  ): Promise<LicenseUserDto> {
    return request<LicenseUserDto>(`/it-admin/license-users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async renewLicenseUser(
    id: string,
    months = 12,
  ): Promise<LicenseUserDto> {
    return request<LicenseUserDto>(`/it-admin/license-users/${id}/renew`, {
      method: 'POST',
      body: JSON.stringify({ months }),
    });
  }

  // --- Security Policies ---
  async getSecurityPolicies(params?: {
    companyId?: string;
    type?: string;
  }): Promise<SecurityPolicyDto[]> {
    return request<SecurityPolicyDto[]>(
      `/it-admin/security-policies${qs(params)}`,
    );
  }

  async createSecurityPolicy(
    data: Partial<SecurityPolicyDto>,
  ): Promise<SecurityPolicyDto> {
    return request<SecurityPolicyDto>('/it-admin/security-policies', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateSecurityPolicy(
    id: string,
    data: Partial<SecurityPolicyDto>,
  ): Promise<SecurityPolicyDto> {
    return request<SecurityPolicyDto>(`/it-admin/security-policies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // --- Webhook Endpoints ---
  async getWebhookEndpoints(params?: {
    companyId?: string;
    status?: string;
  }): Promise<WebhookEndpointDto[]> {
    return request<WebhookEndpointDto[]>(
      `/it-admin/webhook-endpoints${qs(params)}`,
    );
  }

  async createWebhookEndpoint(
    data: Partial<WebhookEndpointDto>,
  ): Promise<WebhookEndpointDto> {
    return request<WebhookEndpointDto>('/it-admin/webhook-endpoints', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateWebhookEndpoint(
    id: string,
    data: Partial<WebhookEndpointDto>,
  ): Promise<WebhookEndpointDto> {
    return request<WebhookEndpointDto>(`/it-admin/webhook-endpoints/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteWebhookEndpoint(id: string): Promise<void> {
    await request<void>(`/it-admin/webhook-endpoints/${id}`, { method: 'DELETE' });
  }

  async getWebhookEventTypes(): Promise<Array<{ value: string; group: string }>> {
    return request<Array<{ value: string; group: string }>>('/it-admin/webhook-endpoints/event-types');
  }

  async getWebhookDeliveries(id: string): Promise<WebhookDeliveryDto[]> {
    return request<WebhookDeliveryDto[]>(`/it-admin/webhook-endpoints/${id}/deliveries`);
  }

  async testWebhookEndpoint(id: string): Promise<WebhookDeliveryDto> {
    return request<WebhookDeliveryDto>(`/it-admin/webhook-endpoints/${id}/test`, { method: 'POST' });
  }

  async rotateWebhookSecret(id: string): Promise<WebhookEndpointDto> {
    return request<WebhookEndpointDto>(`/it-admin/webhook-endpoints/${id}/rotate-secret`, { method: 'POST' });
  }

  async retryWebhookDelivery(deliveryId: string): Promise<WebhookDeliveryDto> {
    return request<WebhookDeliveryDto>(`/it-admin/webhook-endpoints/deliveries/${deliveryId}/retry`, { method: 'POST' });
  }

  // --- API Endpoints ---
  async getApiEndpoints(params?: {
    companyId?: string;
    category?: string;
  }): Promise<ApiEndpointDto[]> {
    return request<ApiEndpointDto[]>(`/it-admin/api-endpoints${qs(params)}`);
  }

  async updateApiEndpoint(
    id: string,
    data: Partial<ApiEndpointDto>,
  ): Promise<ApiEndpointDto> {
    return request<ApiEndpointDto>(`/it-admin/api-endpoints/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // --- Backup Records ---
  async getBackupRecords(params?: {
    companyId?: string;
    type?: string;
    status?: string;
  }): Promise<BackupRecordDto[]> {
    return request<BackupRecordDto[]>(`/it-admin/backup-records${qs(params)}`);
  }

  async createBackupRecord(
    data: Partial<BackupRecordDto>,
  ): Promise<BackupRecordDto> {
    return request<BackupRecordDto>('/it-admin/backup-records', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Downloads every row the signed-in company owns as newline-delimited JSON
   * (credential columns masked). Returns the file and its suggested name.
   */
  async downloadCompanyExport(): Promise<{ blob: Blob; filename: string }> {
    return downloadFile(`${API_BASE_URL}/it-admin/company-export`, 'company-export.ndjson');
  }

  /** Tables where the signed-in company has rows, with counts. */
  async getCompanyExportTables(): Promise<Array<{ table: string; rows: number }>> {
    return request<Array<{ table: string; rows: number }>>('/it-admin/company-export/tables');
  }

  /** One table of the company's data as CSV. */
  async downloadCompanyTableCsv(table: string): Promise<{ blob: Blob; filename: string }> {
    return downloadFile(`${API_BASE_URL}/it-admin/company-export/tables/${encodeURIComponent(table)}`, `${table}.csv`);
  }




  // --- Master data import (database/import page) ---
  async getImportDatasets(): Promise<ImportDatasetDto[]> {
    return request<ImportDatasetDto[]>('/it-admin/data-import/datasets');
  }

  async downloadImportTemplate(dataset: string): Promise<{ blob: Blob; filename: string }> {
    return downloadFile(`${API_BASE_URL}/it-admin/data-import/${encodeURIComponent(dataset)}/template`, `${dataset}-template.csv`);
  }

  /** Validates a file without importing it. */
  async previewImport(dataset: string, file: File): Promise<ImportPreviewDto> {
    return uploadImport<ImportPreviewDto>(`${API_BASE_URL}/it-admin/data-import/${encodeURIComponent(dataset)}/preview`, file);
  }

  /** Imports a file; the server refuses it while any row is invalid. */
  async commitImport(dataset: string, file: File): Promise<ImportResultDto> {
    return uploadImport<ImportResultDto>(`${API_BASE_URL}/it-admin/data-import/${encodeURIComponent(dataset)}/commit`, file);
  }

  async deleteBackupRecord(id: string): Promise<void> {
    return request<void>(`/it-admin/backup-records/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Export Datasets ---
  async getExportDatasets(params?: {
    companyId?: string;
    category?: string;
  }): Promise<ExportDatasetDto[]> {
    return request<ExportDatasetDto[]>(`/it-admin/export-datasets${qs(params)}`);
  }

  // --- Audit Logs ---
  async getAuditLogs(params?: {
    userId?: string;
    module?: string;
    action?: string;
    page?: string;
    limit?: string;
  }): Promise<AuditLogPageDto> {
    return request<AuditLogPageDto>(`/it-admin/audit-logs${qs(params)}`);
  }

  async createExportDataset(
    data: Partial<ExportDatasetDto>,
  ): Promise<ExportDatasetDto> {
    return request<ExportDatasetDto>('/it-admin/export-datasets', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // --- Error tracking (system administrators) ---
  async getErrorGroups(params?: { status?: string; source?: string; q?: string; days?: number }): Promise<ErrorGroupDto[]> {
    const query = qs({ ...params, days: params?.days ? String(params.days) : undefined });
    return request<ErrorGroupDto[]>(`/it-admin/errors${query}`);
  }

  async getErrorStats(): Promise<ErrorStatsDto> {
    return request<ErrorStatsDto>('/it-admin/errors/stats');
  }

  async getErrorGroup(id: string): Promise<ErrorGroupDetailDto> {
    return request<ErrorGroupDetailDto>(`/it-admin/errors/${id}`);
  }

  async setErrorGroupStatus(id: string, status: 'open' | 'resolved' | 'ignored', note?: string): Promise<ErrorGroupDto> {
    return request<ErrorGroupDto>(`/it-admin/errors/${id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status, note }),
    });
  }

  async getComplianceRequirements(params?: {
    companyId?: string;
    standard?: string;
    category?: string;
    status?: string;
    severity?: string;
  }): Promise<ComplianceRequirementDto[]> {
    return request<ComplianceRequirementDto[]>(
      `/it-admin/compliance-requirements${qs(params)}`,
    );
  }

  async generateComplianceReport(
    companyId?: string,
  ): Promise<ComplianceReportDto> {
    return request<ComplianceReportDto>(
      `/it-admin/compliance-requirements/report${qs({ companyId })}`,
    );
  }

  // --- Single sign-on (OpenID Connect) for the signed-in company ---
  async getSsoSettings(): Promise<SsoSettingsDto> {
    return request<SsoSettingsDto>('/it-admin/sso');
  }

  async saveSsoSettings(input: SsoSettingsInput): Promise<SsoSettingsDto> {
    return request<SsoSettingsDto>('/it-admin/sso', { method: 'PUT', body: JSON.stringify(input) });
  }

  async testSsoSettings(input: SsoSettingsInput): Promise<{ ok: boolean; message: string; endpoints?: Record<string, string> }> {
    return request('/it-admin/sso/test', { method: 'POST', body: JSON.stringify(input) });
  }

  // --- Personal settings (preferences.*), stored for the signed-in user ---
  async getMySetting(key: string): Promise<SystemConfigValueDto> {
    return request<SystemConfigValueDto>(`/user/preferences/settings/${encodeURIComponent(key)}`);
  }

  async setMySetting(key: string, value: any): Promise<SystemConfigValueDto> {
    return request<SystemConfigValueDto>(`/user/preferences/settings/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    });
  }

  // --- Config key/value: company settings (branding, sessions, ...) are kept per
  // company; other keys are platform-wide and only system admins change them ---
  async getConfigValue(key: string): Promise<SystemConfigValueDto> {
    return request<SystemConfigValueDto>(
      `/it-admin/system-config/value/${encodeURIComponent(key)}`,
    );
  }

  async setConfigValue(
    key: string,
    value: any,
  ): Promise<SystemConfigValueDto> {
    return request<SystemConfigValueDto>(
      `/it-admin/system-config/value/${encodeURIComponent(key)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ value }),
      },
    );
  }

  // --- Roles ---
  async getRoles(params?: {
    status?: string;
    roleType?: string;
  }): Promise<RoleDto[]> {
    return request<RoleDto[]>(`/it-admin/roles${qs(params)}`);
  }

  async getRoleHierarchy(): Promise<RoleDto[]> {
    return request<RoleDto[]>('/it-admin/roles/hierarchy');
  }

  async createRole(data: Partial<RoleDto>): Promise<RoleDto> {
    return request<RoleDto>('/it-admin/roles', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateRole(id: string, data: Partial<RoleDto>): Promise<RoleDto> {
    return request<RoleDto>(`/it-admin/roles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteRole(id: string): Promise<void> {
    return request<void>(`/it-admin/roles/${id}`, {
      method: 'DELETE',
    });
  }

  async assignRolePermissions(
    id: string,
    permissionIds: string[],
  ): Promise<RoleDto> {
    return request<RoleDto>(`/it-admin/roles/${id}/assign-permissions`, {
      method: 'PATCH',
      body: JSON.stringify({ permissionIds }),
    });
  }

  // --- Integrations ---
  async getIntegrations(params?: {
    companyId?: string;
    category?: string;
  }): Promise<IntegrationConfigDto[]> {
    return request<IntegrationConfigDto[]>(`/it-admin/integrations${qs(params)}`);
  }

  async createIntegration(data: Partial<IntegrationConfigDto>): Promise<IntegrationConfigDto> {
    return request<IntegrationConfigDto>('/it-admin/integrations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateIntegration(
    id: string,
    data: Partial<IntegrationConfigDto>,
  ): Promise<IntegrationConfigDto> {
    return request<IntegrationConfigDto>(`/it-admin/integrations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // --- User Sessions (security/sessions console) ---
  async getSessions(params?: {
    status?: string;
    device?: string;
  }): Promise<UserSessionDto[]> {
    return request<UserSessionDto[]>(`/it-admin/sessions${qs(params)}`);
  }

  async getSessionStats(): Promise<UserSessionStatsDto> {
    return request<UserSessionStatsDto>('/it-admin/sessions/stats');
  }

  async terminateSession(
    id: string,
    body?: { terminatedBy?: string; reason?: string },
  ): Promise<{ message: string }> {
    return request<{ message: string }>(`/it-admin/sessions/${id}/terminate`, {
      method: 'POST',
      body: JSON.stringify({
        terminatedBy: body?.terminatedBy ?? 'admin',
        reason: body?.reason ?? 'Manual termination from console',
      }),
    });
  }

  async terminateAllUserSessions(
    userId: string,
    body?: { terminatedBy?: string; reason?: string },
  ): Promise<{ message: string }> {
    return request<{ message: string }>(
      `/it-admin/sessions/user/${userId}/terminate-all`,
      {
        method: 'POST',
        body: JSON.stringify({
          terminatedBy: body?.terminatedBy ?? 'admin',
          reason: body?.reason ?? 'Manual termination from console',
        }),
      },
    );
  }

  // --- Custom Fields ---
  async getCustomFields(params?: {
    companyId?: string;
    module?: string;
  }): Promise<CustomFieldDto[]> {
    return request<CustomFieldDto[]>(`/it-admin/custom-fields${qs(params)}`);
  }

  async createCustomField(
    data: Partial<CustomFieldDto>,
  ): Promise<CustomFieldDto> {
    return request<CustomFieldDto>('/it-admin/custom-fields', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateCustomField(
    id: string,
    data: Partial<CustomFieldDto>,
  ): Promise<CustomFieldDto> {
    return request<CustomFieldDto>(`/it-admin/custom-fields/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteCustomField(id: string): Promise<void> {
    return request<void>(`/it-admin/custom-fields/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Document Templates ---
  async getTemplates(params?: {
    companyId?: string;
    type?: string;
  }): Promise<DocumentTemplateDto[]> {
    return request<DocumentTemplateDto[]>(`/it-admin/templates${qs(params)}`);
  }

  async createTemplate(
    data: Partial<DocumentTemplateDto>,
  ): Promise<DocumentTemplateDto> {
    return request<DocumentTemplateDto>('/it-admin/templates', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async updateTemplate(
    id: string,
    data: Partial<DocumentTemplateDto>,
  ): Promise<DocumentTemplateDto> {
    return request<DocumentTemplateDto>(`/it-admin/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteTemplate(id: string): Promise<void> {
    return request<void>(`/it-admin/templates/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Two-Factor Authentication (2FA) ---
  async getTwoFactorSettings(
    companyId?: string,
  ): Promise<TwoFactorSettingDto> {
    return request<TwoFactorSettingDto>(
      `/it-admin/two-factor/settings${qs({ companyId })}`,
    );
  }

  async saveTwoFactorSettings(
    data: Partial<TwoFactorSettingDto>,
    companyId?: string,
  ): Promise<TwoFactorSettingDto> {
    return request<TwoFactorSettingDto>(
      `/it-admin/two-factor/settings${qs({ companyId })}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      },
    );
  }

  async getTwoFactorEnrollments(
    companyId?: string,
  ): Promise<TwoFactorEnrollmentStatusDto[]> {
    return request<TwoFactorEnrollmentStatusDto[]>(
      `/it-admin/two-factor/enrollments${qs({ companyId })}`,
    );
  }

  async sendTwoFactorReminder(
    userId: string,
    companyId?: string,
  ): Promise<{ message: string; sentAt: string }> {
    return request<{ message: string; sentAt: string }>(
      `/it-admin/two-factor/enrollments/${userId}/reminder${qs({ companyId })}`,
      { method: 'POST' },
    );
  }

  async resetTwoFactor(
    userId: string,
    companyId?: string,
  ): Promise<TwoFactorEnrollmentStatusDto> {
    return request<TwoFactorEnrollmentStatusDto>(
      `/it-admin/two-factor/enrollments/${userId}/reset${qs({ companyId })}`,
      { method: 'POST' },
    );
  }

  async generateTwoFactorBackupCodes(
    userId: string,
    count?: number,
    companyId?: string,
  ): Promise<{ codes: string[]; generatedAt: string }> {
    return request<{ codes: string[]; generatedAt: string }>(
      `/it-admin/two-factor/enrollments/${userId}/backup-codes${qs({ companyId })}`,
      {
        method: 'POST',
        body: JSON.stringify({ count }),
      },
    );
  }

  // --- Email Settings (system/email page) ---
  async getEmailSettings(): Promise<EmailSettingsDto> {
    return request<EmailSettingsDto>('/it-admin/email/settings');
  }

  async saveEmailSettings(input: EmailSettingsInput): Promise<EmailSettingsDto> {
    return request<EmailSettingsDto>('/it-admin/email/settings', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  }

  async getEmailStats(): Promise<EmailStatsDto> {
    return request<EmailStatsDto>('/it-admin/email/stats');
  }

  async getEmailLog(params: { status?: string; limit?: number } = {}): Promise<EmailLogDto[]> {
    const query = qs({ status: params.status, limit: params.limit?.toString() });
    return request<EmailLogDto[]>(`/it-admin/email/log${query}`);
  }

  /** Really sends a test email; `settings` lets unsaved changes be tried first. */
  async sendTestEmail(body: {
    toAddress: string;
    settings?: EmailSettingsInput;
  }): Promise<EmailTestResultDto> {
    return request<EmailTestResultDto>('/it-admin/email/test', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  // --- Notification metrics (system/notifications page) ---
  async getNotificationMetrics(
    companyId?: string,
  ): Promise<NotificationMetricsDto> {
    return request<NotificationMetricsDto>(
      `/it-admin/notification-settings/metrics${qs({ companyId })}`,
    );
  }

  // --- Compliance Violations (audit/compliance page) ---
  async getComplianceViolations(params?: {
    companyId?: string;
    category?: string;
    severity?: string;
    status?: string;
  }): Promise<ComplianceViolationDto[]> {
    return request<ComplianceViolationDto[]>(
      `/it-admin/compliance-violations${qs(params)}`,
    );
  }

  async createComplianceViolation(
    data: Partial<ComplianceViolationDto>,
  ): Promise<ComplianceViolationDto> {
    return request<ComplianceViolationDto>('/it-admin/compliance-violations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async resolveComplianceViolation(
    id: string,
    resolvedBy?: string,
  ): Promise<ComplianceViolationDto> {
    return request<ComplianceViolationDto>(
      `/it-admin/compliance-violations/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ status: 'Resolved', resolvedBy }),
      },
    );
  }

  async updateComplianceViolation(
    id: string,
    data: Partial<ComplianceViolationDto>,
  ): Promise<ComplianceViolationDto> {
    return request<ComplianceViolationDto>(
      `/it-admin/compliance-violations/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      },
    );
  }

  // --- Cleanup Tasks (database/cleanup page) ---
  async getCleanupTasks(params?: { category?: string }): Promise<CleanupTaskDto[]> {
    return request<CleanupTaskDto[]>(`/it-admin/cleanup-tasks${qs(params)}`);
  }

  async runCleanupTask(id: string): Promise<CleanupRunResultDto> {
    return request<CleanupRunResultDto>(`/it-admin/cleanup-tasks/run/${id}`, {
      method: 'POST',
    });
  }

  async setCleanupTaskEnabled(id: string, enabled: boolean): Promise<CleanupTaskDto> {
    return request<CleanupTaskDto>(`/it-admin/cleanup-tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    });
  }

  async getCleanupReport(id: string): Promise<{ task: CleanupTaskDto; groups: CleanupDuplicateGroupDto[] }> {
    return request<{ task: CleanupTaskDto; groups: CleanupDuplicateGroupDto[] }>(`/it-admin/cleanup-tasks/${id}/report`);
  }

  // --- Export Templates (database/export page) ---
  async getExportTemplates(params?: {
    companyId?: string;
    dataset?: string;
  }): Promise<ExportTemplateDto[]> {
    return request<ExportTemplateDto[]>(
      `/it-admin/export-templates${qs(params)}`,
    );
  }

  async applyExportTemplate(id: string): Promise<ExportTemplateDto> {
    return request<ExportTemplateDto>(
      `/it-admin/export-templates/${id}/apply`,
      { method: 'POST' },
    );
  }

  async createExportTemplate(
    data: Partial<ExportTemplateDto>,
  ): Promise<ExportTemplateDto> {
    return request<ExportTemplateDto>('/it-admin/export-templates', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }


  // --- Platform health (backend readiness checks) ---
  /**
   * The backend's own readiness checks (database, Redis when configured) and
   * process uptime. /health answers 503 with the same body when a check is
   * down, so the body is read whatever the status.
   */
  async getPlatformHealth(): Promise<PlatformHealth> {
    const checkedAt = new Date().toISOString();
    const [ready, live] = await Promise.all([
      fetch(`${API_BASE_URL}/health/ready`, { credentials: 'include' })
        .then(async (r) => (await r.json().catch(() => ({}))) as {
          status?: string;
          details?: Record<string, { status?: string; message?: string; latencyMs?: number }>;
        })
        .catch(() => null),
      fetch(`${API_BASE_URL}/health/live`, { credentials: 'include' })
        .then(async (r) => (r.ok ? ((await r.json()) as { uptimeSeconds?: number }) : null))
        .catch(() => null),
    ]);
    const checks: PlatformHealthCheck[] = ready
      ? Object.entries(ready.details ?? {}).map(([name, d]) => ({
          name,
          up: d?.status === 'up',
          detail: d?.message ?? (d?.latencyMs != null ? `${d.latencyMs} ms` : undefined),
        }))
      : [];
    return {
      reachable: ready !== null,
      uptimeSeconds: live?.uptimeSeconds ?? null,
      checks,
      checkedAt,
    };
  }

  // --- Platform health and telemetry (system administrators) ---
  async getSystemHealth(): Promise<SystemHealthDto> {
    return request<SystemHealthDto>('/it-admin/monitoring/health');
  }

  async getServerInstances(): Promise<ServerInstanceDto[]> {
    return request<ServerInstanceDto[]>('/it-admin/monitoring/instances');
  }

  async getPerformance(hours: number): Promise<PerformanceDto> {
    const query = qs({ hours: String(hours) });
    return request<PerformanceDto>(`/it-admin/monitoring/performance${query}`);
  }
}

export const ItAdminService = new ItAdminServiceClass();
