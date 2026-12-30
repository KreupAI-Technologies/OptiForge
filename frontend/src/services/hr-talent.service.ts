// HR Talent Service
// Backs the previously mock-only pages under /hr/succession and
// /hr/performance against the NestJS domain backend (port 3001, /api/v1).
//
// Backend uses three flexible tables keyed by a `recordType` discriminator with
// a jsonb `data` column that mirrors each page's row shape. Each GET returns
// records for a given recordType; the frontend reads `record.data` (falling
// back to the record itself) to obtain the row it renders.

import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export interface HrTalentRecord<T = Record<string, any>> {
  id: string;
  companyId: string;
  recordType: string;
  title?: string;
  status?: string;
  employeeCode?: string;
  data?: T;
  createdAt?: string;
  updatedAt?: string;
}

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

/**
 * Fetch records of a given recordType and unwrap the jsonb `data` payload
 * (which mirrors the page's row model). Records without `data` are returned
 * as-is so callers still get a usable object.
 */
async function getRows<T = Record<string, any>>(
  base: string,
  recordType: string,
  companyId: string,
): Promise<T[]> {
  const raw = await getJson<HrTalentRecord<T>[]>(
    `${base}?companyId=${encodeURIComponent(companyId)}&recordType=${encodeURIComponent(recordType)}`,
  );
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => ({
    id: r.id,
    ...(r.data ?? {}),
  })) as unknown as T[];
}

export type SuccessionCriticality = 'critical' | 'high' | 'medium' | 'low' | 'unspecified';
export type SuccessionReadiness = 'ready_now' | '1_year' | '2_3_years' | '3_5_years';

/** GET /hr/succession-plans/analytics — computed from succession plans. */
export interface SuccessionAnalytics {
  overview: {
    totalCriticalPositions: number;
    positionsWithSuccessors: number;
    coverageRate: number;
    readyNowPositions: number;
    totalSuccessors: number;
    /** Only plans carrying a numeric readiness score; null when none do. */
    avgReadinessScore: number | null;
    highPotentialTalent: number;
    activeDevelopmentPlans: number;
    atRisk: number;
  };
  byDepartment: Array<{
    department: string;
    critical: number;
    covered: number;
    coverage: number;
    readyNow: number;
    avgReadiness: number | null;
    highPotential: number;
  }>;
  readinessDistribution: Array<{ level: string; count: number; percentage: number }>;
  riskLevels: Array<{ risk: string; count: number; percentage: number }>;
  pipeline: Array<{
    criticality: SuccessionCriticality;
    total: number;
    covered: number;
    readyNow: number;
    inDevelopment: number;
  }>;
}

/** GET /hr/succession-plans/coverage — one row per department. */
export interface SuccessionCoverageRow {
  department: string;
  totalPositions: number;
  criticalPositions: number;
  coveredPositions: number;
  uncoveredPositions: number;
  coverageRatio: number;
  totalSuccessors: number;
  avgSuccessorsPerPosition: number;
  readyNow: number;
  inDevelopment: number;
}

/** GET /hr/succession-plans/bench-strength — one row per plan. */
export interface SuccessionBenchRow {
  id?: string;
  position: string;
  department: string;
  currentHolder: string;
  criticality: SuccessionCriticality;
  successors: Record<SuccessionReadiness, number>;
  totalSuccessors: number;
  benchDepth: 'strong' | 'adequate' | 'weak' | 'critical';
  retirementRisk: boolean;
}

export interface SuccessorEntry {
  employeeName: string;
  employeeCode: string;
  readiness: SuccessionReadiness;
  risk: 'low' | 'medium' | 'high';
  priority: number;
}

/** GET /hr/succession-plans/positions — one row per succession plan. */
export interface SuccessionPosition {
  id: string;
  positionTitle: string;
  department: string;
  currentHolder: string;
  currentHolderCode: string;
  location: string;
  criticality: SuccessionCriticality;
  reason: string;
  retirementDate: string | null;
  retirementRisk: boolean;
  timeline: string;
  notes: string;
  successors: SuccessorEntry[];
  readySuccessors: number;
  bestReadiness: SuccessionReadiness | null;
  developmentNeeds: string[];
  status: 'no_successor' | 'covered' | 'on_track' | 'developing';
  risk: {
    score: number;
    level: 'critical' | 'high' | 'medium' | 'low';
    components: { successorGap: number; criticality: number; retirement: number; replacement: number };
    actions: string[];
  };
  businessImpact: 'low' | 'medium' | 'high' | 'critical' | null;
  replacementDifficulty: 'easy' | 'moderate' | 'difficult' | 'very_difficult' | null;
  timeToFill: number | null;
  keyResponsibilities: string[];
  profile: {
    requiredEducation: string[];
    requiredExperience: number | null;
    requiredSkills: string[];
    preferredCertifications: string[];
    keyCompetencies: string[];
    reportingTo: string;
    directReports: number | null;
  };
  updatedAt: string | null;
}

/** GET /hr/succession-plans/talent — an assessed employee on the 9-box. */
export interface TalentRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  name: string;
  position: string;
  department: string;
  yearsInCompany: number | null;
  rating: number | null;
  ratingPeriod: string | null;
  performance: 'low' | 'medium' | 'high' | null;
  potential: 'low' | 'medium' | 'high';
  box: string;
  classification: 'star' | 'high_potential' | 'core_player' | 'solid_performer' | 'at_risk' | 'not_reviewed';
  strengths: string[];
  developmentAreas: string[];
  careerAspirations: string[];
  notes: string;
  assessedBy: string | null;
  assessedAt: string | null;
  successorFor: Array<{ planId: string; position: string; readiness: string }>;
}

export class HrTalentService {
  static getTalent(): Promise<TalentRow[]> {
    return getJson<TalentRow[]>('/hr/succession-plans/talent');
  }

  static async assessTalent(body: {
    employeeId: string;
    potential: 'low' | 'medium' | 'high';
    strengths?: string[];
    developmentAreas?: string[];
    careerAspirations?: string[];
    notes?: string;
  }): Promise<TalentRow> {
    const res = await sessionFetch(`${API_BASE_URL}/hr/succession-plans/talent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      const msg = Array.isArray(err?.message) ? err.message.join('; ') : err?.message;
      throw new Error(msg || `Request failed (${res.status})`);
    }
    return res.json();
  }


  static getSuccessionPositions(): Promise<SuccessionPosition[]> {
    return getJson<SuccessionPosition[]>('/hr/succession-plans/positions');
  }

  /** Validated partial update of a plan (merged server-side). */
  static async patchSuccessionPlan(id: string, patch: Record<string, unknown>): Promise<SuccessionPosition> {
    const res = await sessionFetch(`${API_BASE_URL}/hr/succession-plans/${id}/plan`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      const msg = Array.isArray(body?.message) ? body.message.join('; ') : body?.message;
      throw new Error(msg || `Request failed (${res.status})`);
    }
    return res.json();
  }


  // --- Succession reports (computed by the backend from succession plans) ---
  static getSuccessionAnalytics(): Promise<SuccessionAnalytics> {
    return getJson<SuccessionAnalytics>('/hr/succession-plans/analytics');
  }

  static getSuccessionCoverage(): Promise<SuccessionCoverageRow[]> {
    return getJson<SuccessionCoverageRow[]>('/hr/succession-plans/coverage');
  }

  static getSuccessionBenchStrength(): Promise<SuccessionBenchRow[]> {
    return getJson<SuccessionBenchRow[]>('/hr/succession-plans/bench-strength');
  }

  // --- Succession (/hr/succession/*) ---
  static getSuccession<T = Record<string, any>>(
    recordType: string,
    companyId = 'company-1',
  ): Promise<T[]> {
    return getRows<T>('/hr/succession-plans', recordType, companyId);
  }

  // --- Succession fetch-by-id (GET /hr/succession-plans/:id) ---
  static getSuccessionById(id: string): Promise<HrTalentRecord> {
    return getJson<HrTalentRecord>(`/hr/succession-plans/${id}`);
  }

  // --- Succession update (PUT /hr/succession-plans/:id) ---
  // Generic update over the single succession_plans table. `getSuccession`
  // returns { id, ...data }, so the row's `id` is the DB row id used here.
  // Callers pass the new row model in `data` (merged into the jsonb column).
  static async updateSuccession<T = Record<string, any>>(
    id: string,
    payload: { data?: Partial<T>; title?: string; status?: string },
  ): Promise<HrTalentRecord<T>> {
    const res = await sessionFetch(`${API_BASE_URL}/hr/succession-plans/${id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    return res.json();
  }

  // --- Performance goals / KPI / feedback (/hr/performance/*) ---
  static getPerformance<T = Record<string, any>>(
    recordType: string,
    companyId = 'company-1',
  ): Promise<T[]> {
    return getRows<T>('/hr/performance-goals', recordType, companyId);
  }

  // --- Succession create (POST /hr/succession-plans) ---
  // The backend stores each row as { companyId, recordType, title, status, data }
  // where `data` is the full page row shape. Callers pass the row model in `data`.
  static async createSuccession<T = Record<string, any>>(
    data: T,
    opts: { recordType?: string; companyId?: string; title?: string; status?: string } = {},
  ): Promise<HrTalentRecord<T>> {
    const res = await sessionFetch(`${API_BASE_URL}/hr/succession-plans`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: opts.companyId ?? 'company-1',
        recordType: opts.recordType ?? 'plan',
        title: opts.title,
        status: opts.status,
        data,
      }),
    });
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    return res.json();
  }

  // --- Performance goals create/update (POST/PUT /hr/performance-goals[/:id]) ---
  static async createPerformance<T = Record<string, any>>(
    data: T,
    opts: { recordType?: string; companyId?: string; employeeCode?: string; status?: string } = {},
  ): Promise<HrTalentRecord<T>> {
    const res = await sessionFetch(`${API_BASE_URL}/hr/performance-goals`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: opts.companyId ?? 'company-1',
        recordType: opts.recordType ?? 'my-goal',
        employeeCode: opts.employeeCode,
        status: opts.status,
        data,
      }),
    });
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    return res.json();
  }

  static async updatePerformance<T = Record<string, any>>(
    id: string,
    payload: { data?: Partial<T>; status?: string; employeeCode?: string },
  ): Promise<HrTalentRecord<T>> {
    const res = await sessionFetch(`${API_BASE_URL}/hr/performance-goals/${id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(`Request failed (${res.status})`);
    }
    return res.json();
  }
}
