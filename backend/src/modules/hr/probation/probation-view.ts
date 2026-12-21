/**
 * Probation, computed from the employee master plus hr_probation_reviews rows:
 *   recordType 'review'        a scheduled probation review (data.employeeId)
 *   recordType 'feedback'      a feedback request / submitted feedback
 *   recordType 'confirmation'  a confirm / extend / terminate recommendation
 *                              waiting for (or given) an HR decision
 *
 * Probationers are employees with status On Probation. The probation end is
 * the employee's probationEndDate, else joining date + PROBATION_DEFAULT_MONTHS
 * (default 6).
 */

export const REVIEW_TYPES = ['1_month', '3_month', '6_month', 'final'] as const;
export type ReviewType = (typeof REVIEW_TYPES)[number];
export const RECOMMENDATIONS = ['confirm', 'extend', 'terminate'] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

/** A probation is "due soon" this many days before it ends. */
export const DUE_SOON_DAYS = 30;

const DAY = 86_400_000;

export function isoDay(v: unknown): string | null {
  if (!v) return null;
  const d = new Date(v as any);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

export function addMonths(day: string, months: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return target.toISOString().slice(0, 10);
}

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY);

export interface ProbationEmployeeLike {
  id: string;
  employeeCode: string;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
  joiningDate?: Date | string | null;
  probationEndDate?: Date | string | null;
  reportingManagerName?: string | null;
  workLocation?: string | null;
  department?: { name?: string | null } | null;
  designation?: { title?: string | null } | null;
}

export interface ProbationRecord {
  id: string;
  recordType: string;
  status?: string | null;
  employeeCode?: string | null;
  data?: Record<string, any> | null;
  createdAt?: Date | string | null;
}

export const employeeName = (e: ProbationEmployeeLike) =>
  e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode;

export function probationWindow(e: ProbationEmployeeLike, defaultMonths: number) {
  const joining = isoDay(e.joiningDate);
  const end = isoDay(e.probationEndDate) ?? (joining ? addMonths(joining, defaultMonths) : null);
  return { joining, end };
}

/** When each standard review falls for a probation window (never after its end). */
export function standardSchedule(
  joining: string,
  end: string,
): Array<{ reviewType: ReviewType; scheduledDate: string }> {
  const at = (months: number) => {
    const d = addMonths(joining, months);
    return d < end ? d : end;
  };
  const plan: Array<{ reviewType: ReviewType; scheduledDate: string }> = [
    { reviewType: '1_month', scheduledDate: at(1) },
    { reviewType: '3_month', scheduledDate: at(3) },
    { reviewType: '6_month', scheduledDate: at(6) },
    { reviewType: 'final', scheduledDate: addMonths(end, 0) },
  ];
  // Drop interim reviews that would land on (or after) the final one.
  return plan.filter((p) => p.reviewType === 'final' || p.scheduledDate < end);
}

export function reviewStatus(
  r: ProbationRecord,
  today: string,
): 'scheduled' | 'rescheduled' | 'missed' | 'completed' | 'cancelled' {
  const s = String(r.status ?? r.data?.status ?? '').toLowerCase();
  if (s === 'completed' || s === 'cancelled') return s;
  const date = isoDay(r.data?.scheduledDate);
  if (date && date < today) return 'missed';
  return s === 'rescheduled' ? 'rescheduled' : 'scheduled';
}

const of = (rows: ProbationRecord[], employeeId: string) =>
  rows.filter((r) => r.data?.employeeId === employeeId);

export function trackingRow(
  e: ProbationEmployeeLike,
  records: ProbationRecord[],
  today: string,
  defaultMonths: number,
) {
  const { joining, end } = probationWindow(e, defaultMonths);
  const reviews = of(
    records.filter((r) => r.recordType === 'review'),
    e.id,
  );
  const feedback = of(
    records.filter((r) => r.recordType === 'feedback'),
    e.id,
  );
  const confirmations = of(
    records.filter((r) => r.recordType === 'confirmation'),
    e.id,
  );
  const completed = reviews.filter((r) => reviewStatus(r, today) === 'completed');
  const ratings = completed
    .map((r) => Number(r.data?.performanceRating))
    .filter((n) => Number.isFinite(n) && n > 0);
  const avgRating = ratings.length
    ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
    : 0;
  const open = reviews
    .filter((r) => ['scheduled', 'rescheduled', 'missed'].includes(reviewStatus(r, today)))
    .map((r) => isoDay(r.data?.scheduledDate))
    .filter((d): d is string => Boolean(d))
    .sort();
  const lastCompleted = completed
    .map((r) => isoDay(r.data?.completedDate))
    .filter((d): d is string => Boolean(d))
    .sort()
    .pop();
  const latestRecommendation = completed
    .slice()
    .sort((a, b) =>
      String(a.data?.completedDate ?? '').localeCompare(String(b.data?.completedDate ?? '')),
    )
    .pop()?.data?.recommendation;
  const extensions = confirmations.filter(
    (c) => c.status === 'approved' && c.data?.recommendation === 'extend',
  ).length;
  const pendingConfirmation = confirmations.find((c) => c.status === 'pending');

  const daysRemaining = end ? daysBetween(today, end) : null;
  const total = joining && end ? Math.max(daysBetween(joining, end), 1) : null;
  const completion =
    joining && total
      ? Math.min(Math.max(Math.round((daysBetween(joining, today) / total) * 100), 0), 100)
      : 0;
  const status =
    daysRemaining === null
      ? 'ongoing'
      : daysRemaining < 0
        ? 'overdue'
        : daysRemaining <= DUE_SOON_DAYS
          ? 'due_soon'
          : extensions > 0
            ? 'extended'
            : 'ongoing';
  const name = employeeName(e);
  return {
    id: e.id,
    employeeId: e.id,
    employeeCode: e.employeeCode,
    name,
    employeeName: name,
    designation: e.designation?.title ?? '',
    department: e.department?.name ?? '',
    location: e.workLocation ?? '',
    reportingManager: e.reportingManagerName ?? '',
    joiningDate: joining ?? '',
    probationEndDate: end ?? '',
    probationPeriod:
      joining && end ? Math.max(Math.round(daysBetween(joining, end) / 30.44), 0) : defaultMonths,
    daysRemaining: daysRemaining ?? 0,
    completionPercentage: completion,
    status,
    probationStatus: status,
    extensions,
    reviewsCompleted: completed.length,
    totalReviews: reviews.filter((r) => reviewStatus(r, today) !== 'cancelled').length,
    reviewsRequired: reviews.filter((r) => reviewStatus(r, today) !== 'cancelled').length,
    overallRating: avgRating,
    performanceScore: Math.round(avgRating * 20),
    feedbackReceived: feedback.filter((f) => f.status === 'submitted').length,
    feedbackPending: feedback.filter((f) => f.status === 'requested').length,
    lastReviewDate: lastCompleted ?? null,
    nextReviewDate: open[0] ?? null,
    recommendation: (latestRecommendation as Recommendation | undefined) ?? 'pending',
    pendingConfirmationId: pendingConfirmation?.id ?? null,
  };
}

export type TrackingRow = ReturnType<typeof trackingRow>;
