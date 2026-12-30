import { sessionFetch } from '@/lib/session';
import { neutralizeCsvFormulas } from '@/lib/csv';
// HR Safety Service
// Wires the orphan (previously mock-only) pages under /hr/safety/* to the
// NestJS domain backend. Plain fetch, mirrors hr-compliance-docs.service.ts.
// Shared discriminator tables: recordType groups related pages.

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function getJson<T>(path: string): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

async function sendJson<T>(
  method: 'POST' | 'PUT',
  path: string,
  body: unknown,
): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

async function deleteJson(path: string): Promise<void> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
}

const qs = (companyId: string, extra?: Record<string, string | undefined>) => {
  const params = new URLSearchParams({ companyId });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
  }
  return params.toString();
};

export interface SafetyIncident {
  id: string;
  companyId: string;
  incidentNumber?: string;
  reportedDate?: string;
  incidentDate?: string;
  incidentTime?: string;
  location?: string;
  department?: string;
  severity?: string;
  type?: string;
  description?: string;
  reportedBy?: string;
  employeeInvolved?: string;
  witnessCount?: number;
  status?: string;
  investigator?: string;
  rootCause?: string;
  daysLost?: number;
  medicalAttention?: boolean;
  meta?: any;
}

export interface SafetyHazard {
  id: string;
  companyId: string;
  recordType?: string;
  code?: string;
  title?: string;
  category?: string;
  location?: string;
  department?: string;
  identifiedBy?: string;
  date?: string;
  severity?: string;
  likelihood?: string;
  riskLevel?: string;
  riskScore?: number;
  owner?: string;
  controlMeasures?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyInspection {
  id: string;
  companyId: string;
  recordType?: string;
  code?: string;
  title?: string;
  auditType?: string;
  area?: string;
  department?: string;
  auditor?: string;
  scheduledDate?: string;
  completedDate?: string;
  frequency?: string;
  severity?: string;
  priority?: string;
  assignedTo?: string;
  dueDate?: string;
  score?: number;
  findingsCount?: number;
  description?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyPpe {
  id: string;
  companyId: string;
  recordType?: string;
  itemCode?: string;
  itemName?: string;
  category?: string;
  size?: string;
  quantity?: number;
  inStock?: number;
  reorderLevel?: number;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  issuedDate?: string;
  expiryDate?: string;
  nextReplacement?: string;
  condition?: string;
  supplier?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyDrill {
  id: string;
  companyId: string;
  recordType?: string;
  code?: string;
  name?: string;
  drillType?: string;
  location?: string;
  department?: string;
  conductedDate?: string;
  scheduledDate?: string;
  participants?: number;
  duration?: string;
  coordinator?: string;
  contactName?: string;
  role?: string;
  phone?: string;
  serviceType?: string;
  effectiveness?: string;
  description?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyTraining {
  id: string;
  companyId: string;
  recordType?: string;
  code?: string;
  title?: string;
  category?: string;
  trainer?: string;
  department?: string;
  scheduledDate?: string;
  completedDate?: string;
  participants?: number;
  duration?: string;
  memberName?: string;
  role?: string;
  version?: string;
  effectiveDate?: string;
  reviewDate?: string;
  owner?: string;
  compliancePercent?: number;
  description?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyWellness {
  id: string;
  companyId: string;
  recordType?: string;
  code?: string;
  title?: string;
  category?: string;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  scheduledDate?: string;
  completedDate?: string;
  provider?: string;
  result?: string;
  riskLevel?: string;
  participants?: number;
  score?: number;
  exposureType?: string;
  nextDue?: string;
  description?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyReport {
  id: string;
  companyId: string;
  recordType?: string;
  metricKey?: string;
  label?: string;
  category?: string;
  period?: string;
  department?: string;
  value?: number;
  target?: number;
  unit?: string;
  trend?: string;
  framework?: string;
  dueDate?: string;
  severity?: string;
  description?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface SafetyTrendMonth {
  month: string;
  monthKey: string;
  incidents: number;
  nearMisses: number;
  lostDays: number;
  recordable: number;
  lostTime: number;
  /** Attendance hours worked in the month; rates are null when 0. */
  hoursWorked: number;
  trir: number | null;
  ltir: number | null;
  target: number;
}

export interface SafetyTrends {
  monthlyTrends: SafetyTrendMonth[];
  summary: {
    totalIncidents: number;
    totalNearMisses: number;
    totalLostDays: number;
    hoursWorked: number;
    trir: number | null;
    ltir: number | null;
  };
}

// --- Report/analytics breakdown shapes (server-aggregated) ------------------

export interface IncidentShiftBucket {
  shift: string;
  count: number;
  percentage: number;
}

export interface IncidentRootCause {
  cause: string;
  count: number;
  percentage: number;
}

export interface SafetyIncidentBreakdowns {
  incidentsByShift: IncidentShiftBucket[];
  rootCauses: IncidentRootCause[];
}

export interface RegulatoryFramework {
  name: string;
  total: number;
  compliant: number;
  score: number;
  status: string;
}

export interface ComplianceCategory {
  category: string;
  compliant: number;
}

export interface ComplianceDeadline {
  id: string;
  requirement: string;
  framework: string;
  dueDate: string;
  daysLeft: number;
  priority: string;
}

export interface AuditHistoryRow {
  date: string;
  type: string;
  scope: string;
  score: number;
  findings: number;
  status: string;
}

export interface ComplianceBreakdown {
  regulatoryFrameworks: RegulatoryFramework[];
  complianceByCategory: ComplianceCategory[];
  upcomingDeadlines: ComplianceDeadline[];
  auditHistory: AuditHistoryRow[];
}

export interface KpiCard {
  /** null = not measurable in the window (e.g. no hours worked recorded). */
  value: number | null;
  target: number;
  /** % change vs the previous window; null when not comparable. */
  trend: number | null;
  status: string;
}

export interface DepartmentScore {
  dept: string;
  score: number;
  target: number;
}

export interface KpiBreakdown {
  kpiData: Record<string, KpiCard>;
  departmentScores: DepartmentScore[];
}

export interface ExposureMetric {
  label: string;
  value: string;
  limit: string;
  status: string;
  icon: string;
  color: string;
}

export interface OccupationalBreakdown {
  exposureMetrics: ExposureMetric[];
}

/**
 * Build a CSV string from an array of objects. Columns default to the union of
 * keys across rows. Values are stringified and RFC-4180 quoted. Pure client-side
 * transform of already-fetched data — no network, no mock.
 */
export function rowsToCsv(
  rows: Array<Record<string, unknown>>,
  columns?: string[],
): string {
  const cols =
    columns ??
    Array.from(
      rows.reduce<Set<string>>((set, r) => {
        Object.keys(r).forEach((k) => set.add(k));
        return set;
      }, new Set<string>()),
    );
  const escape = (val: unknown): string => {
    const s =
      val === null || val === undefined
        ? ''
        : typeof val === 'object'
          ? JSON.stringify(val)
          : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = cols.map(escape).join(',');
  const body = rows.map((r) => cols.map((c) => escape(r[c])).join(',')).join('\n');
  return `${header}\n${body}`;
}

/**
 * Trigger a browser download of the given text as a file. Client-side blob —
 * safe to call only in the browser (guards on `document`).
 */
export function downloadTextFile(
  filename: string,
  content: string,
  mime = 'text/csv;charset=utf-8;',
): void {
  if (typeof document === 'undefined') return;
  const safe = mime.startsWith('text/csv') ? neutralizeCsvFormulas(content) : content;
  const blob = new Blob([safe], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export class HrSafetyService {
  /**
   * Time-series safety analytics computed server-side from incident rows.
   * Supplies monthlyTrends + TRIR/LTIR series the flat list cannot provide.
   * Empty-safe: monthlyTrends still spans the window with zeroed metrics.
   */
  static async getTrends(
    monthsBack = 6,
    companyId = 'company-1',
  ): Promise<SafetyTrends> {
    const data = await getJson<SafetyTrends>(
      `/hr/safety-incidents/analytics/trends?${qs(companyId, {
        monthsBack: String(monthsBack),
      })}`,
    );
    return {
      monthlyTrends: Array.isArray(data?.monthlyTrends) ? data.monthlyTrends : [],
      summary: data?.summary ?? {
        totalIncidents: 0,
        totalNearMisses: 0,
        totalLostDays: 0,
        hoursWorked: 0,
        trir: null,
        ltir: null,
      },
    };
  }

  /**
   * Incident breakdowns (by shift, by root cause) aggregated server-side from
   * the incident rows. Empty-safe: arrays default to [] on a malformed body.
   */
  static async getIncidentBreakdowns(
    companyId = 'company-1',
  ): Promise<SafetyIncidentBreakdowns> {
    const data = await getJson<SafetyIncidentBreakdowns>(
      `/hr/safety-incidents/analytics/breakdowns?${qs(companyId)}`,
    );
    return {
      incidentsByShift: Array.isArray(data?.incidentsByShift)
        ? data.incidentsByShift
        : [],
      rootCauses: Array.isArray(data?.rootCauses) ? data.rootCauses : [],
    };
  }

  /**
   * Report/dashboard breakdown shapes (compliance | kpi | occupational)
   * aggregated server-side from inspection/training/incident rows plus
   * reference config. Returned raw; callers narrow by `kind`.
   */
  static async getReportBreakdowns(
    kind: 'compliance',
    companyId?: string,
  ): Promise<ComplianceBreakdown>;
  static async getReportBreakdowns(
    kind: 'kpi',
    companyId?: string,
    months?: number,
  ): Promise<KpiBreakdown>;
  static async getReportBreakdowns(
    kind: 'occupational',
    companyId?: string,
  ): Promise<OccupationalBreakdown>;
  static async getReportBreakdowns(
    kind: 'compliance' | 'kpi' | 'occupational',
    companyId = 'company-1',
    months?: number,
  ): Promise<ComplianceBreakdown | KpiBreakdown | OccupationalBreakdown> {
    return getJson<ComplianceBreakdown | KpiBreakdown | OccupationalBreakdown>(
      `/hr/safety-reports/analytics/breakdowns?${qs(companyId, months ? { kind, months: String(months) } : { kind })}`,
    );
  }

  static async getIncidents(
    status?: string,
    companyId = 'company-1',
  ): Promise<SafetyIncident[]> {
    const data = await getJson<SafetyIncident[]>(
      `/hr/safety-incidents?${qs(companyId, { status })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getHazards(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyHazard[]> {
    const data = await getJson<SafetyHazard[]>(
      `/hr/safety-hazards?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getInspections(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyInspection[]> {
    const data = await getJson<SafetyInspection[]>(
      `/hr/safety-inspections?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getPpe(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyPpe[]> {
    const data = await getJson<SafetyPpe[]>(
      `/hr/safety-ppe?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getDrills(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyDrill[]> {
    const data = await getJson<SafetyDrill[]>(
      `/hr/safety-drills?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getTrainings(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyTraining[]> {
    const data = await getJson<SafetyTraining[]>(
      `/hr/safety-trainings?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getWellness(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyWellness[]> {
    const data = await getJson<SafetyWellness[]>(
      `/hr/safety-wellness?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getReports(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<SafetyReport[]> {
    const data = await getJson<SafetyReport[]>(
      `/hr/safety-reports?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  // --- Writes (POST/PUT/DELETE) --------------------------------------------

  static createIncident(
    body: Partial<SafetyIncident> & { companyId?: string },
  ): Promise<SafetyIncident> {
    return sendJson<SafetyIncident>('POST', '/hr/safety-incidents', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateIncident(
    id: string,
    body: Partial<SafetyIncident>,
  ): Promise<SafetyIncident> {
    return sendJson<SafetyIncident>('PUT', `/hr/safety-incidents/${id}`, body);
  }

  static deleteIncident(id: string): Promise<void> {
    return deleteJson(`/hr/safety-incidents/${id}`);
  }

  static createHazard(
    body: Partial<SafetyHazard> & { companyId?: string },
  ): Promise<SafetyHazard> {
    return sendJson<SafetyHazard>('POST', '/hr/safety-hazards', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateHazard(
    id: string,
    body: Partial<SafetyHazard>,
  ): Promise<SafetyHazard> {
    return sendJson<SafetyHazard>('PUT', `/hr/safety-hazards/${id}`, body);
  }

  static deleteHazard(id: string): Promise<void> {
    return deleteJson(`/hr/safety-hazards/${id}`);
  }

  static createInspection(
    body: Partial<SafetyInspection> & { companyId?: string },
  ): Promise<SafetyInspection> {
    return sendJson<SafetyInspection>('POST', '/hr/safety-inspections', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateInspection(
    id: string,
    body: Partial<SafetyInspection>,
  ): Promise<SafetyInspection> {
    return sendJson<SafetyInspection>(
      'PUT',
      `/hr/safety-inspections/${id}`,
      body,
    );
  }

  static deleteInspection(id: string): Promise<void> {
    return deleteJson(`/hr/safety-inspections/${id}`);
  }

  static createPpe(
    body: Partial<SafetyPpe> & { companyId?: string },
  ): Promise<SafetyPpe> {
    return sendJson<SafetyPpe>('POST', '/hr/safety-ppe', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updatePpe(id: string, body: Partial<SafetyPpe>): Promise<SafetyPpe> {
    return sendJson<SafetyPpe>('PUT', `/hr/safety-ppe/${id}`, body);
  }

  static deletePpe(id: string): Promise<void> {
    return deleteJson(`/hr/safety-ppe/${id}`);
  }

  static createDrill(
    body: Partial<SafetyDrill> & { companyId?: string },
  ): Promise<SafetyDrill> {
    return sendJson<SafetyDrill>('POST', '/hr/safety-drills', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateDrill(
    id: string,
    body: Partial<SafetyDrill>,
  ): Promise<SafetyDrill> {
    return sendJson<SafetyDrill>('PUT', `/hr/safety-drills/${id}`, body);
  }

  static deleteDrill(id: string): Promise<void> {
    return deleteJson(`/hr/safety-drills/${id}`);
  }

  static createTraining(
    body: Partial<SafetyTraining> & { companyId?: string },
  ): Promise<SafetyTraining> {
    return sendJson<SafetyTraining>('POST', '/hr/safety-trainings', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateTraining(
    id: string,
    body: Partial<SafetyTraining>,
  ): Promise<SafetyTraining> {
    return sendJson<SafetyTraining>('PUT', `/hr/safety-trainings/${id}`, body);
  }

  static deleteTraining(id: string): Promise<void> {
    return deleteJson(`/hr/safety-trainings/${id}`);
  }

  static createWellness(
    body: Partial<SafetyWellness> & { companyId?: string },
  ): Promise<SafetyWellness> {
    return sendJson<SafetyWellness>('POST', '/hr/safety-wellness', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateWellness(
    id: string,
    body: Partial<SafetyWellness>,
  ): Promise<SafetyWellness> {
    return sendJson<SafetyWellness>('PUT', `/hr/safety-wellness/${id}`, body);
  }

  static deleteWellness(id: string): Promise<void> {
    return deleteJson(`/hr/safety-wellness/${id}`);
  }

  static createReport(
    body: Partial<SafetyReport> & { companyId?: string },
  ): Promise<SafetyReport> {
    return sendJson<SafetyReport>('POST', '/hr/safety-reports', {
      companyId: 'company-1',
      ...body,
    });
  }

  static updateReport(
    id: string,
    body: Partial<SafetyReport>,
  ): Promise<SafetyReport> {
    return sendJson<SafetyReport>('PUT', `/hr/safety-reports/${id}`, body);
  }

  static deleteReport(id: string): Promise<void> {
    return deleteJson(`/hr/safety-reports/${id}`);
  }
}
