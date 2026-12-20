/**
 * Succession reports computed from succession plans (hr_succession_plans rows
 * whose recordType is a position: 'plan', 'critical-position',
 * 'position-profile' or none).
 *
 * The plan form (app/hr/succession/plans/create) stores in `data`:
 *   positionTitle, department, currentHolder, criticality (low..critical),
 *   reason (retirement, ...), retirementDate, successors[{ employeeName,
 *   employeeCode, readiness: ready_now|1_year|2_3_years|3_5_years, risk }],
 *   developmentNeeds[].
 * Older rows may carry a numeric readinessScore instead of successor
 * readiness; that score is mapped onto the same readiness bands.
 *
 * A position's readiness is its nearest successor's; its succession risk
 * follows from that (no successor = critical).
 */

export const READINESS_BANDS = [
  { key: 'ready_now', label: 'Ready Now' },
  { key: '1_year', label: 'Ready in 1 Year' },
  { key: '2_3_years', label: 'Ready in 2-3 Years' },
  { key: '3_5_years', label: 'Ready in 3-5 Years' },
] as const;

export type ReadinessKey = (typeof READINESS_BANDS)[number]['key'];
export type Criticality = 'critical' | 'high' | 'medium' | 'low' | 'unspecified';
export type BenchDepth = 'strong' | 'adequate' | 'weak' | 'critical';

export interface SuccessionRow {
  id?: string;
  recordType?: string | null;
  title?: string | null;
  data?: Record<string, any> | null;
}

const POSITION_TYPES = new Set(['plan', 'critical-position', 'position-profile']);
const CRITICALITIES: Criticality[] = ['critical', 'high', 'medium', 'low'];
const RISK_LABELS = ['Critical Risk', 'High Risk', 'Medium Risk', 'Low Risk'] as const;

export function isPosition(row: SuccessionRow): boolean {
  return !row.recordType || POSITION_TYPES.has(row.recordType);
}

export function readinessFromScore(score: number): ReadinessKey {
  if (score >= 90) return 'ready_now';
  if (score >= 60) return '1_year';
  if (score >= 40) return '2_3_years';
  return '3_5_years';
}

function normaliseReadiness(value: unknown): ReadinessKey | null {
  const v = String(value ?? '').trim().toLowerCase();
  return (READINESS_BANDS.find((b) => b.key === v)?.key as ReadinessKey) ?? null;
}

function numberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

const rank = (k: ReadinessKey) => READINESS_BANDS.findIndex((b) => b.key === k);

export interface PlanView {
  id?: string;
  position: string;
  department: string;
  currentHolder: string;
  criticality: Criticality;
  successorReadiness: ReadinessKey[];
  /** Nearest successor's readiness; null when the position has no successor. */
  readiness: ReadinessKey | null;
  readinessScore: number | null;
  highPotential: boolean;
  inDevelopment: boolean;
  retirementRisk: boolean;
}

export function viewPlan(row: SuccessionRow, now: Date = new Date()): PlanView {
  const d = row.data ?? {};
  const successors: any[] = Array.isArray(d.successors) ? d.successors : [];
  const readinessScore = numberOrNull(d.readinessScore ?? d.avgReadiness);
  const successorReadiness = successors
    .map((s) => normaliseReadiness(s?.readiness))
    .filter((k): k is ReadinessKey => k !== null);
  // A named successor with no readiness recorded still counts as a successor,
  // but at the farthest band.
  while (successorReadiness.length < successors.length) successorReadiness.push('3_5_years');
  const legacyNamed = successors.length === 0 && Boolean(d.hasSuccessor || d.successorId || d.successorName);
  if (legacyNamed) {
    successorReadiness.push(readinessScore !== null ? readinessFromScore(readinessScore) : '3_5_years');
  }
  const readiness = successorReadiness.length
    ? successorReadiness.reduce((best, k) => (rank(k) < rank(best) ? k : best))
    : null;

  const crit = String(d.criticality ?? '').toLowerCase() as Criticality;
  const retirementDate = d.retirementDate ? new Date(d.retirementDate) : null;
  const twoYears = new Date(now);
  twoYears.setFullYear(twoYears.getFullYear() + 2);
  return {
    id: row.id,
    position: String(d.positionTitle ?? row.title ?? d.position ?? 'Untitled position'),
    department: String(d.department ?? d.departmentName ?? 'Unassigned'),
    currentHolder: String(d.currentHolder ?? ''),
    criticality: CRITICALITIES.includes(crit) ? crit : 'unspecified',
    successorReadiness,
    readiness,
    readinessScore,
    highPotential: Boolean(d.highPotential || d.isHighPotential || d.talentTier === 'high'),
    inDevelopment: Boolean(
      (Array.isArray(d.developmentNeeds) && d.developmentNeeds.length > 0) ||
        d.developmentPlan ||
        d.hasDevelopmentPlan ||
        d.status === 'in_development',
    ),
    retirementRisk:
      d.reason === 'retirement' ||
      (retirementDate !== null && !Number.isNaN(retirementDate.getTime()) && retirementDate <= twoYears),
  };
}

/** Index into RISK_LABELS: 0 = critical ... 3 = low. */
export function riskIndex(p: PlanView): number {
  if (!p.readiness || p.readiness === '3_5_years') return 0;
  if (p.readiness === '2_3_years') return 1;
  if (p.readiness === '1_year') return 2;
  return 3;
}

export function benchDepth(p: PlanView): BenchDepth {
  if (p.successorReadiness.length === 0) return 'critical';
  const withinYear = p.successorReadiness.filter((k) => k === 'ready_now' || k === '1_year').length;
  if (withinYear >= 2) return 'strong';
  if (withinYear === 1) return 'adequate';
  return 'weak';
}

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

export function successionAnalytics(rows: SuccessionRow[], now: Date = new Date()) {
  const plans = rows.filter(isPosition).map((r) => viewPlan(r, now));
  const covered = plans.filter((p) => p.readiness !== null);
  const scores = plans.map((p) => p.readinessScore).filter((n): n is number => n !== null);
  const talentRows = rows.filter((r) => r.recordType === 'talent' || (r.data && (r.data.highPotential || r.data.isHighPotential || r.data.talentTier === 'high')));
  const developmentRows = rows.filter(
    (r) => r.recordType === 'talent-development' || (isPosition(r) && viewPlan(r, now).inDevelopment),
  );
  const riskCounts = [0, 0, 0, 0];
  for (const p of plans) riskCounts[riskIndex(p)] += 1;

  const deptMap = new Map<string, PlanView[]>();
  for (const p of plans) deptMap.set(p.department, [...(deptMap.get(p.department) ?? []), p]);

  const pipelineKeys: Criticality[] = [...CRITICALITIES];
  if (plans.some((p) => p.criticality === 'unspecified')) pipelineKeys.push('unspecified');

  return {
    overview: {
      totalCriticalPositions: plans.length,
      positionsWithSuccessors: covered.length,
      coverageRate: pct(covered.length, plans.length),
      readyNowPositions: plans.filter((p) => p.readiness === 'ready_now').length,
      totalSuccessors: plans.reduce((s, p) => s + p.successorReadiness.length, 0),
      avgReadinessScore: avg(scores),
      highPotentialTalent: talentRows.length,
      activeDevelopmentPlans: developmentRows.length,
      atRisk: riskCounts[0] + riskCounts[1],
    },
    byDepartment: Array.from(deptMap.entries())
      .map(([department, ps]) => ({
        department,
        critical: ps.length,
        covered: ps.filter((p) => p.readiness !== null).length,
        coverage: pct(ps.filter((p) => p.readiness !== null).length, ps.length),
        readyNow: ps.filter((p) => p.readiness === 'ready_now').length,
        avgReadiness: avg(ps.map((p) => p.readinessScore).filter((n): n is number => n !== null)),
        highPotential: ps.filter((p) => p.highPotential).length,
      }))
      .sort((a, b) => a.department.localeCompare(b.department)),
    readinessDistribution: [
      ...READINESS_BANDS.map((b) => {
        const count = plans.filter((p) => p.readiness === b.key).length;
        return { level: b.label, count, percentage: pct(count, plans.length) };
      }),
      {
        level: 'No Successor',
        count: plans.length - covered.length,
        percentage: pct(plans.length - covered.length, plans.length),
      },
    ],
    riskLevels: RISK_LABELS.map((risk, i) => ({
      risk,
      count: riskCounts[i],
      percentage: pct(riskCounts[i], plans.length),
    })),
    pipeline: pipelineKeys.map((criticality) => {
      const ps = plans.filter((p) => p.criticality === criticality);
      return {
        criticality,
        total: ps.length,
        covered: ps.filter((p) => p.readiness !== null).length,
        readyNow: ps.filter((p) => p.readiness === 'ready_now').length,
        inDevelopment: ps.filter((p) => p.inDevelopment).length,
      };
    }),
  };
}

export function successionCoverage(rows: SuccessionRow[], now: Date = new Date()) {
  const plans = rows.filter(isPosition).map((r) => viewPlan(r, now));
  const deptMap = new Map<string, PlanView[]>();
  for (const p of plans) deptMap.set(p.department, [...(deptMap.get(p.department) ?? []), p]);
  return Array.from(deptMap.entries())
    .map(([department, ps]) => {
      const coveredPositions = ps.filter((p) => p.readiness !== null).length;
      const successors = ps.flatMap((p) => p.successorReadiness);
      return {
        department,
        totalPositions: ps.length,
        criticalPositions: ps.filter((p) => p.criticality === 'critical' || p.criticality === 'high').length,
        coveredPositions,
        uncoveredPositions: ps.length - coveredPositions,
        coverageRatio: pct(coveredPositions, ps.length),
        totalSuccessors: successors.length,
        avgSuccessorsPerPosition: ps.length ? Math.round((successors.length / ps.length) * 10) / 10 : 0,
        readyNow: successors.filter((k) => k === 'ready_now').length,
        inDevelopment: successors.filter((k) => k !== 'ready_now').length,
      };
    })
    .sort((a, b) => a.department.localeCompare(b.department));
}

export function successionBench(rows: SuccessionRow[], now: Date = new Date()) {
  return rows
    .filter(isPosition)
    .map((r) => viewPlan(r, now))
    .map((p) => {
      const successors = Object.fromEntries(
        READINESS_BANDS.map((b) => [b.key, p.successorReadiness.filter((k) => k === b.key).length]),
      ) as Record<ReadinessKey, number>;
      return {
        id: p.id,
        position: p.position,
        department: p.department,
        currentHolder: p.currentHolder,
        criticality: p.criticality,
        successors,
        totalSuccessors: p.successorReadiness.length,
        benchDepth: benchDepth(p),
        retirementRisk: p.retirementRisk,
      };
    });
}
