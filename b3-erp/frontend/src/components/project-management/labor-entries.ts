import { apiClient } from '@/services/api/client';

export const LABOR_CATEGORIES = ['Skilled', 'Semi-Skilled', 'Unskilled', 'Supervisor', 'Engineer'] as const;
export const LABOR_SHIFTS = ['Day', 'Night', 'General'] as const;

export type LaborStatus = 'pending' | 'approved' | 'rejected';

/** A pm_labor_entries row with numeric columns as numbers (Postgres numeric arrives as text). */
export interface LaborEntry {
  id: string;
  date: string;
  projectId: string;
  projectName: string;
  workPackage: string;
  laborCategory: string;
  shift: string;
  workersDeployed: number;
  hoursWorked: number;
  overtimeHours: number;
  plannedManhours: number;
  hourlyRate: number;
  overtimeRate: number;
  totalManhours: number;
  variance: number;
  totalCost: number;
  efficiency: number;
  workDescription: string;
  supervisor: string;
  remarks: string;
  status: LaborStatus;
  createdBy: string;
  approvedBy: string;
  approvedAt: string;
  rejectedBy: string;
  rejectedAt: string;
  decisionNotes: string;
}

const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

export function normalizeLaborEntry(r: Record<string, unknown>): LaborEntry {
  return {
    id: s(r.id),
    date: s(r.date).slice(0, 10),
    projectId: s(r.projectId),
    projectName: s(r.projectName),
    workPackage: s(r.workPackage),
    laborCategory: s(r.laborCategory) || 'Skilled',
    shift: s(r.shift) || 'Day',
    workersDeployed: n(r.workersDeployed),
    hoursWorked: n(r.hoursWorked),
    overtimeHours: n(r.overtimeHours),
    plannedManhours: n(r.plannedManhours),
    hourlyRate: n(r.hourlyRate),
    overtimeRate: n(r.overtimeRate),
    totalManhours: n(r.totalManhours),
    variance: n(r.variance),
    totalCost: n(r.totalCost),
    efficiency: n(r.efficiency),
    workDescription: s(r.workDescription),
    supervisor: s(r.supervisor),
    remarks: s(r.remarks),
    status: (['approved', 'rejected'].includes(s(r.status)) ? s(r.status) : 'pending') as LaborStatus,
    createdBy: s(r.createdBy),
    approvedBy: s(r.approvedBy),
    approvedAt: s(r.approvedAt),
    rejectedBy: s(r.rejectedBy),
    rejectedAt: s(r.rejectedAt),
    decisionNotes: s(r.decisionNotes),
  };
}

export interface LaborStats {
  entries: number;
  workerDays: number;
  manhours: number;
  overtimeHours: number;
  cost: number;
  variance: number;
  /** Planned / actual over entries that have a plan; null when none do. */
  efficiency: number | null;
  pending: number;
}

export function laborStats(rows: LaborEntry[]): LaborStats {
  const planned = rows.filter((r) => r.plannedManhours > 0);
  const plannedSum = planned.reduce((a, r) => a + r.plannedManhours, 0);
  const actualSum = planned.reduce((a, r) => a + r.totalManhours, 0);
  const round = (x: number) => Math.round(x * 100) / 100;
  return {
    entries: rows.length,
    workerDays: rows.reduce((a, r) => a + r.workersDeployed, 0),
    manhours: round(rows.reduce((a, r) => a + r.totalManhours, 0)),
    overtimeHours: round(rows.reduce((a, r) => a + r.workersDeployed * r.overtimeHours, 0)),
    cost: round(rows.reduce((a, r) => a + r.totalCost, 0)),
    variance: round(rows.reduce((a, r) => a + r.variance, 0)),
    efficiency: actualSum > 0 ? Math.round((plannedSum / actualSum) * 1000) / 10 : null,
    pending: rows.filter((r) => r.status === 'pending').length,
  };
}

/** Headers the import accepts; the template is this header row plus one example. */
export const LABOR_TEMPLATE_HEADERS = [
  'Date', 'Project', 'Work Package', 'Category', 'Shift', 'Workers', 'Hours', 'Overtime',
  'Planned Manhours', 'Hourly Rate', 'Overtime Rate', 'Supervisor', 'Description', 'Remarks',
];

export function laborTemplateRows(projectCode = 'PRJ-0001'): string[][] {
  return [
    LABOR_TEMPLATE_HEADERS,
    ['2026-12-20', projectCode, 'Hood installation', 'Skilled', 'Day', '4', '8', '1', '32', '120', '180', 'Site supervisor', 'Hood frame fixing', ''],
  ];
}

/** Message from a Nest error response (string, list, or import row errors). */
export function laborErrorMessage(err: unknown, fallback: string): string {
  type Body = { message?: unknown; errors?: Array<{ row: number; problems: string[] }> };
  const e = err as { body?: Body; response?: { data?: Body } };
  const data = e?.body ?? e?.response?.data;
  if (data?.errors?.length) {
    return [String(data.message ?? fallback), ...data.errors.slice(0, 20).map((e) => `Row ${e.row}: ${e.problems.join('; ')}`)]
      .concat(data.errors.length > 20 ? [`…and ${data.errors.length - 20} more rows`] : [])
      .join('\n');
  }
  const msg = data?.message ?? (err instanceof Error ? err.message : undefined);
  if (Array.isArray(msg)) return msg.join(', ');
  return msg ? String(msg) : fallback;
}

const BASE = '/project-management/labor-tracking';
const body = <T,>(res: unknown) => ((res as { data?: T })?.data ?? res) as T;

export const laborApi = {
  async list(): Promise<LaborEntry[]> {
    const res = await apiClient.get<unknown[]>(BASE);
    const rows = body<unknown[]>(res);
    return Array.isArray(rows) ? rows.map((r) => normalizeLaborEntry(r as Record<string, unknown>)) : [];
  },
  async create(data: Record<string, unknown>) {
    return body(await apiClient.post(BASE, data));
  },
  async update(id: string, data: Record<string, unknown>) {
    return body(await apiClient.put(`${BASE}/${id}`, data));
  },
  async remove(id: string) {
    await apiClient.delete(`${BASE}/${id}`);
  },
  async approve(id: string, notes?: string) {
    return body(await apiClient.post(`${BASE}/${id}/approve`, notes ? { notes } : {}));
  },
  async reject(id: string, reason: string) {
    return body(await apiClient.post(`${BASE}/${id}/reject`, { notes: reason }));
  },
  async importRows(rows: Record<string, string>[]): Promise<{ created: number }> {
    return body(await apiClient.post(`${BASE}/import`, { rows }));
  },
};
