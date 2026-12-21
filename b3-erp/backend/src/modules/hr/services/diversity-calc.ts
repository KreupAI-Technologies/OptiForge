/**
 * Diversity figures computed from HR records (employees, movements, training
 * enrollments, schedules). Pure so they can be unit tested.
 */

export type Sex = 'male' | 'female' | 'other';

/** Female and Other as recorded; Male or not recorded count as male (as on the EEO report). */
export const sexOf = (gender: string | null | undefined): Sex =>
  gender === 'Female' ? 'female' : gender === 'Other' ? 'other' : 'male';

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number, d: number) => (d > 0 ? round1((n / d) * 100) : 0);

/** Change of a share (percentage points) against a year ago. */
export function trendOf(
  now: number,
  then: number | null,
): { trend: 'up' | 'down' | 'stable'; trendValue: number } {
  if (then == null) return { trend: 'stable', trendValue: 0 };
  const d = round1(now - then);
  return { trend: d > 0 ? 'up' : d < 0 ? 'down' : 'stable', trendValue: Math.abs(d) };
}

export interface CalcEmployee {
  id?: string;
  employeeCode?: string | null;
  gender?: string | null;
  joiningDate?: Date | string | null;
  relievingDate?: Date | string | null;
  isExited?: boolean | null;
}

const ms = (v: Date | string | null | undefined) => {
  if (!v) return null;
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? t : null;
};

/** Employees on the payroll at `at` (joined by then, not relieved by then). */
export function employedAt<T extends CalcEmployee>(employees: T[], at: Date): T[] {
  const t = at.getTime();
  return employees.filter((e) => {
    const j = ms(e.joiningDate);
    if (j != null && j > t) return false;
    const r = ms(e.relievingDate);
    if (r != null) return r > t;
    return !e.isExited;
  });
}

export interface CalcMovement {
  employeeCode?: string | null;
  type?: string | null;
  status?: string | null;
  effectiveDate?: string | null;
}

/** Approved or implemented promotions effective since `since`, split by sex (rates = share of promotions). */
export function promotionStats(
  movements: CalcMovement[],
  sexByCode: Map<string, Sex>,
  since: Date,
) {
  const from = since.toISOString().slice(0, 10);
  const promoted = movements.filter(
    (m) =>
      (m.type === 'promotion' || m.type === 'both') &&
      (m.status === 'approved' || m.status === 'implemented') &&
      !!m.effectiveDate &&
      m.effectiveDate >= from,
  );
  const female = promoted.filter((m) => sexByCode.get(m.employeeCode ?? '') === 'female').length;
  const male = promoted.length - female;
  return {
    totalPromotions: promoted.length,
    malePromoted: male,
    femalePromoted: female,
    malePromotionRate: pct(male, promoted.length),
    femalePromotionRate: pct(female, promoted.length),
  };
}

export interface CalcEnrollment {
  employeeId?: string | null;
  status?: string | null;
  duration?: number | string | null;
  category?: string | null;
  programTitle?: string | null;
}

const DIVERSITY_TOPIC = /diversity|inclusion|posh|harass|gender|equal opportunit/i;

/** Completed training hours by sex, and how many active employees completed a diversity/POSH course. */
export function trainingStats(
  enrollments: CalcEnrollment[],
  sexById: Map<string, Sex>,
  activeMale: number,
  activeFemale: number,
) {
  const done = enrollments.filter((e) => e.status === 'completed');
  let maleHours = 0;
  let femaleHours = 0;
  const diversityDone = new Set<string>();
  for (const e of done) {
    const id = e.employeeId ?? '';
    const sex = sexById.get(id);
    if (!sex) continue;
    const h = Number(e.duration) || 0;
    if (sex === 'female') femaleHours += h;
    else maleHours += h;
    if (DIVERSITY_TOPIC.test(`${e.category ?? ''} ${e.programTitle ?? ''}`)) diversityDone.add(id);
  }
  return {
    totalTrainingHours: round1(maleHours + femaleHours),
    maleTrainingHours: round1(maleHours),
    femaleTrainingHours: round1(femaleHours),
    avgMaleTraining: activeMale ? round1(maleHours / activeMale) : 0,
    avgFemaleTraining: activeFemale ? round1(femaleHours / activeFemale) : 0,
    diversityTrainingCompleted: diversityDone.size,
    diversityTrainingTarget: sexById.size,
  };
}

/** Joiners in calendar year `year`; diverse = female or other. */
export function hiringStats(employees: CalcEmployee[], year: number) {
  const hired = employees.filter((e) => {
    const j = ms(e.joiningDate);
    return j != null && new Date(j).getUTCFullYear() === year;
  });
  const female = hired.filter((e) => sexOf(e.gender) === 'female').length;
  const other = hired.filter((e) => sexOf(e.gender) === 'other').length;
  const male = hired.length - female - other;
  return {
    year,
    totalHired2025: hired.length,
    maleHired: male,
    femaleHired: female,
    maleHiredPercentage: pct(male, hired.length),
    femaleHiredPercentage: pct(female, hired.length),
    diverseHires: female + other,
    diverseHiresPercentage: pct(female + other, hired.length),
  };
}

export const POSH_TOPIC =
  /posh|sexual harass|harassment|internal committee|icc\b|respectful workplace|bystander/i;
