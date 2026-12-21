/**
 * Talent pool for succession: an HR potential assessment per employee
 * (hr_succession_plans recordType 'talent', data.employeeId) joined with the
 * employee's latest completed performance review (final rating 1-5).
 *
 * 9-box: performance band (rating 4+ high, 3+ medium, below 3 low) x assessed
 * potential (low / medium / high). Employees with no completed review sit
 * outside the grid as "not reviewed".
 */

export type Band = 'low' | 'medium' | 'high';
export const BANDS: Band[] = ['low', 'medium', 'high'];

export const NINE_BOX: Record<
  `${Band}/${Band}`,
  {
    label: string;
    classification: 'star' | 'high_potential' | 'core_player' | 'solid_performer' | 'at_risk';
  }
> = {
  // performance/potential
  'high/high': { label: 'Star', classification: 'star' },
  'medium/high': { label: 'High potential', classification: 'high_potential' },
  'low/high': { label: 'Rough diamond', classification: 'high_potential' },
  'high/medium': { label: 'High performer', classification: 'core_player' },
  'medium/medium': { label: 'Core player', classification: 'core_player' },
  'low/medium': { label: 'Inconsistent', classification: 'at_risk' },
  'high/low': { label: 'Trusted professional', classification: 'solid_performer' },
  'medium/low': { label: 'Effective', classification: 'solid_performer' },
  'low/low': { label: 'Under-performer', classification: 'at_risk' },
};

export function performanceBand(rating: number | null | undefined): Band | null {
  const r = Number(rating);
  if (rating === null || rating === undefined || !Number.isFinite(r) || r <= 0) return null;
  if (r >= 4) return 'high';
  if (r >= 3) return 'medium';
  return 'low';
}

export interface TalentEmployee {
  id: string;
  employeeCode: string;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  joiningDate?: Date | string | null;
  department?: { name?: string | null } | null;
  designation?: { title?: string | null } | null;
}

export interface ReviewLike {
  employeeId: string;
  finalRating?: number | string | null;
  managerRating?: number | string | null;
  status?: string | null;
  reviewPeriodTo?: Date | string | null;
  updatedAt?: Date | string | null;
}

export interface AssessmentRow {
  id: string;
  recordType?: string | null;
  data?: Record<string, any> | null;
  updatedAt?: Date | string | null;
}

export interface PlanRow {
  id: string;
  recordType?: string | null;
  title?: string | null;
  data?: Record<string, any> | null;
}

const nameOf = (e: TalentEmployee) =>
  e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode;
const time = (v: unknown) => (v ? new Date(v as any).getTime() || 0 : 0);

/** Latest completed review per employee: its final rating (else the manager's). */
export function latestRatings(
  reviews: ReviewLike[],
): Map<string, { rating: number; period: string | null }> {
  const out = new Map<string, { rating: number; period: string | null; at: number }>();
  for (const r of reviews) {
    if (String(r.status ?? '').toLowerCase() !== 'completed') continue;
    const rating = Number(r.finalRating ?? r.managerRating);
    if (!Number.isFinite(rating) || rating <= 0) continue;
    const at = time(r.reviewPeriodTo) || time(r.updatedAt);
    const prev = out.get(r.employeeId);
    if (!prev || at > prev.at) {
      out.set(r.employeeId, {
        rating,
        period: r.reviewPeriodTo
          ? new Date(r.reviewPeriodTo as any).toISOString().slice(0, 10)
          : null,
        at,
      });
    }
  }
  return new Map(
    Array.from(out.entries()).map(([k, v]) => [k, { rating: v.rating, period: v.period }]),
  );
}

/** Plans that name this employee as a successor (by employee code, else by name). */
export function successorFor(e: TalentEmployee, plans: PlanRow[]) {
  const name = nameOf(e).toLowerCase();
  const out: Array<{ planId: string; position: string; readiness: string }> = [];
  for (const p of plans) {
    if (p.recordType && !['plan', 'critical-position', 'position-profile'].includes(p.recordType))
      continue;
    const successors: any[] = Array.isArray(p.data?.successors) ? p.data!.successors : [];
    const hit = successors.find((s) =>
      s?.employeeCode
        ? String(s.employeeCode) === e.employeeCode
        : String(s?.employeeName ?? '')
            .trim()
            .toLowerCase() === name,
    );
    if (hit)
      out.push({
        planId: p.id,
        position: String(p.data?.positionTitle ?? p.title ?? ''),
        readiness: String(hit.readiness ?? ''),
      });
  }
  return out;
}

export function talentRows(
  employees: TalentEmployee[],
  assessments: AssessmentRow[],
  ratings: Map<string, { rating: number; period: string | null }>,
  plans: PlanRow[],
  now: Date = new Date(),
) {
  const byId = new Map(employees.map((e) => [e.id, e]));
  return assessments
    .filter((a) => a.recordType === 'talent' && byId.has(String(a.data?.employeeId)))
    .map((a) => {
      const e = byId.get(String(a.data!.employeeId))!;
      const d = a.data ?? {};
      const review = ratings.get(e.id) ?? null;
      const performance = performanceBand(review?.rating);
      const potential: Band = BANDS.includes(d.potential) ? d.potential : 'medium';
      const box = performance ? NINE_BOX[`${performance}/${potential}`] : null;
      const joined = e.joiningDate ? new Date(e.joiningDate as any) : null;
      const years =
        joined && !Number.isNaN(joined.getTime())
          ? Math.max(0, Math.floor((now.getTime() - joined.getTime()) / (365.25 * 86_400_000)))
          : null;
      return {
        id: a.id,
        employeeId: e.id,
        employeeCode: e.employeeCode,
        name: nameOf(e),
        position: e.designation?.title ?? '',
        department: e.department?.name ?? '',
        yearsInCompany: years,
        rating: review?.rating ?? null,
        ratingPeriod: review?.period ?? null,
        performance,
        potential,
        box: box?.label ?? 'Not reviewed',
        classification: box?.classification ?? 'not_reviewed',
        strengths: Array.isArray(d.strengths) ? d.strengths : [],
        developmentAreas: Array.isArray(d.developmentAreas) ? d.developmentAreas : [],
        careerAspirations: Array.isArray(d.careerAspirations) ? d.careerAspirations : [],
        notes: String(d.notes ?? ''),
        assessedBy: d.assessedBy ?? null,
        assessedAt: d.assessedAt ?? null,
        successorFor: successorFor(e, plans),
      };
    })
    .sort((x, y) => x.name.localeCompare(y.name));
}

export type TalentRow = ReturnType<typeof talentRows>[number];
