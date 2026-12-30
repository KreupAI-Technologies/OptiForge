/**
 * Read-side view of an hr_performance_reviews row (GET /hr/performance-reviews)
 * for the review list, view and edit screens. Ratings come from the review
 * workflow (self -> manager -> HR); nothing here is invented.
 */

export type ReviewStage = 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';
export type ReviewKind = 'annual' | 'mid_year' | 'probation' | 'quarterly';

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const day = (v: unknown): string => (v ? String(v).slice(0, 10) : '');
const list = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v.trim() ? v.split('\n').map((s) => s.trim()).filter(Boolean) : [];

/** Workflow status -> list stage. Open reviews past their scheduled date are overdue. */
export function reviewStage(status: unknown, scheduledDate?: unknown, today = new Date()): ReviewStage {
  const s = String(status ?? '');
  if (s === 'Completed') return 'completed';
  if (s === 'Cancelled') return 'cancelled';
  const due = scheduledDate ? new Date(String(scheduledDate)) : null;
  if (due && Number.isFinite(due.getTime()) && due.getTime() < new Date(today.toDateString()).getTime()) return 'overdue';
  if (s === 'Scheduled' || !s) return 'pending';
  return 'in_progress';
}

/** Review cycle / type -> list kind. */
export function reviewKind(reviewType: unknown, cycle: unknown): ReviewKind {
  if (String(reviewType ?? '') === 'Probation Review') return 'probation';
  const c = String(cycle ?? '');
  if (c === 'Half Yearly') return 'mid_year';
  if (c === 'Quarterly' || c === 'Monthly') return 'quarterly';
  return 'annual';
}

/** The rating that currently stands: calibrated, final, manager, then self. */
export function currentRating(r: any): number | null {
  return num(r?.calibratedRating) ?? num(r?.finalRating) ?? num(r?.managerRating) ?? num(r?.selfRating);
}

export function periodLabel(from: unknown, to: unknown): string {
  const a = day(from);
  const b = day(to);
  return a && b ? `${a} to ${b}` : a || b || '';
}

export interface ReviewActivity {
  at: string;
  action: string;
  details: string;
}

/** Steps the review has recorded, newest first. */
export function reviewActivity(r: any): ReviewActivity[] {
  const out: ReviewActivity[] = [];
  if (r?.createdAt) out.push({ at: String(r.createdAt), action: 'Review created', details: r.createdBy ? `By ${r.createdBy}` : '' });
  if (r?.selfAssessmentDate) out.push({ at: String(r.selfAssessmentDate), action: 'Self-assessment submitted', details: num(r.selfRating) !== null ? `Self rating ${num(r.selfRating)}` : '' });
  if (r?.managerReviewDate) out.push({ at: String(r.managerReviewDate), action: 'Manager review submitted', details: [r.reviewerName, num(r.managerRating) !== null ? `rating ${num(r.managerRating)}` : ''].filter(Boolean).join(', ') });
  if (r?.hrReviewDate) out.push({ at: String(r.hrReviewDate), action: 'HR review completed', details: num(r.finalRating) !== null ? `Final rating ${num(r.finalRating)}` : '' });
  if (r?.completedDate) out.push({ at: String(r.completedDate), action: 'Review completed', details: r.overallRating ? String(r.overallRating) : '' });
  if (r?.employeeAcknowledgementDate) out.push({ at: String(r.employeeAcknowledgementDate), action: 'Acknowledged by employee', details: r.employeeRemarks ? String(r.employeeRemarks) : '' });
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

export interface ReviewView {
  id: string;
  reviewNumber: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  reviewer: string;
  reviewType: string;
  cycle: string;
  kind: ReviewKind;
  period: string;
  scheduledDate: string;
  reviewDate: string;
  nextReviewDate: string;
  status: string;
  stage: ReviewStage;
  rating: number | null;
  ratingLabel: string;
  selfRating: number | null;
  managerRating: number | null;
  finalRating: number | null;
  selfComments: string;
  managerComments: string;
  hrComments: string;
  employeeRemarks: string;
  strengths: string[];
  areasOfImprovement: string[];
  achievements: string;
  developmentNeeds: string;
  careerAspirations: string;
  careerDevelopmentPlan: string;
  goals: { description: string; targetDate: string; achievement: number | null; rating: number | null; comments: string }[];
  kpis: { name: string; target: number | null; actual: number | null; unit: string; score: number | null }[];
  competencies: { name: string; category: string; selfRating: number | null; managerRating: number | null; rating: number | null }[];
  attendance: { workingDays: number | null; present: number | null; absent: number | null; late: number | null; leaves: number | null };
  promotionRecommended: boolean;
  acknowledged: boolean;
}

export function toReviewView(r: any, today = new Date()): ReviewView {
  return {
    id: String(r?.id ?? ''),
    reviewNumber: r?.reviewNumber ?? '',
    employeeCode: r?.employeeCode ?? r?.employee?.employeeCode ?? '',
    employeeName: r?.employeeName ?? r?.employee?.fullName ?? '',
    department: typeof r?.department === 'string' ? r.department : r?.employee?.department?.name ?? '',
    reviewer: r?.reviewerName ?? '',
    reviewType: r?.reviewType ?? '',
    cycle: r?.cycle ?? '',
    kind: reviewKind(r?.reviewType, r?.cycle),
    period: periodLabel(r?.reviewPeriodFrom, r?.reviewPeriodTo) || (r?.reviewPeriod ?? ''),
    scheduledDate: day(r?.scheduledDate),
    reviewDate: day(r?.completedDate ?? r?.reviewDate),
    nextReviewDate: day(r?.nextReviewDate),
    status: r?.status ?? '',
    stage: reviewStage(r?.status, r?.scheduledDate, today),
    rating: currentRating(r),
    ratingLabel: r?.overallRating ?? '',
    selfRating: num(r?.selfRating),
    managerRating: num(r?.managerRating),
    finalRating: num(r?.calibratedRating) ?? num(r?.finalRating),
    selfComments: r?.selfComments ?? '',
    managerComments: r?.managerComments ?? '',
    hrComments: r?.hrComments ?? r?.calibrationNotes ?? '',
    employeeRemarks: r?.employeeRemarks ?? '',
    strengths: list(r?.strengths),
    areasOfImprovement: list(r?.areasOfImprovement),
    achievements: r?.achievements ?? '',
    developmentNeeds: r?.developmentNeeds ?? '',
    careerAspirations: r?.careerAspirations ?? '',
    careerDevelopmentPlan: r?.careerDevelopmentPlan ?? '',
    goals: (Array.isArray(r?.goals) ? r.goals : []).map((g: any) => ({
      description: g?.description ?? '',
      targetDate: day(g?.targetDate),
      achievement: num(g?.achievement),
      rating: num(g?.rating),
      comments: g?.comments ?? '',
    })),
    kpis: (Array.isArray(r?.kpis) ? r.kpis : []).map((k: any) => ({
      name: k?.name ?? '',
      target: num(k?.target),
      actual: num(k?.actual),
      unit: k?.unit ?? '',
      score: num(k?.score),
    })),
    competencies: (Array.isArray(r?.competencies) ? r.competencies : []).map((c: any) => ({
      name: c?.name ?? '',
      category: c?.category ?? '',
      selfRating: num(c?.selfRating),
      managerRating: num(c?.managerRating),
      rating: num(c?.rating),
    })),
    attendance: {
      workingDays: num(r?.totalWorkingDays),
      present: num(r?.presentDays),
      absent: num(r?.absentDays),
      late: num(r?.lateDays),
      leaves: num(r?.leavesTaken),
    },
    promotionRecommended: !!r?.isPromotionRecommended,
    acknowledged: !!r?.isEmployeeAcknowledged,
  };
}

/** Goals counted as achieved: achievement at or above 100%. */
export function goalCounts(view: Pick<ReviewView, 'goals'>) {
  return {
    set: view.goals.length,
    achieved: view.goals.filter((g) => (g.achievement ?? 0) >= 100).length,
  };
}

export interface NewReviewForm {
  reviewPeriod: string;
  reviewDate: string;
  reviewerName: string;
  reviewerPosition: string;
  strengths: string;
  areasForImprovement: string;
  comments: string;
  nextReviewDate: string;
  ratings: { name: string; category: string; rating: number }[];
  achievements: string[];
  goals: string[];
  trainingNeeds: string[];
}

export function ratingLabel(rating: number): string {
  if (rating >= 4.5) return 'Outstanding';
  if (rating >= 3.5) return 'Exceeds Expectations';
  if (rating >= 2.5) return 'Meets Expectations';
  if (rating >= 1.5) return 'Needs Improvement';
  return 'Unsatisfactory';
}

/** The manager's rating and remarks. The API takes these as a step of the review, not as fields. */
export function toManagerReview(form: Pick<NewReviewForm, 'ratings' | 'comments' | 'strengths' | 'areasForImprovement'>) {
  const rated = form.ratings.filter((r) => r.rating > 0);
  const overall = rated.reduce((sum, r) => sum + r.rating, 0) / (rated.length || 1);
  return {
    rating: Math.round(overall * 100) / 100,
    comments: form.comments,
    strengths: list(form.strengths),
    areasOfImprovement: list(form.areasForImprovement),
  };
}

/** A review written by the manager, as the record the API keeps. HR still has to close it. */
export function toReviewBody(
  employee: { id: string; code: string; name: string; department: string },
  form: NewReviewForm
) {
  const rated = form.ratings.filter((r) => r.rating > 0);
  return {
    employeeId: employee.id,
    employeeCode: employee.code,
    employeeName: employee.name,
    department: employee.department,
    reviewerName: form.reviewerName,
    reviewerPosition: form.reviewerPosition,
    reviewPeriod: form.reviewPeriod,
    reviewDate: form.reviewDate,
    nextReviewDate: form.nextReviewDate || undefined,
    competencies: rated.map((r, i) => ({ id: String(i + 1), ...r, managerRating: r.rating })),
    strengths: list(form.strengths),
    areasOfImprovement: list(form.areasForImprovement),
    achievements: form.achievements.join('\n'),
    goals: form.goals.map((description, i) => ({ id: String(i + 1), description })),
    developmentNeeds: form.trainingNeeds.join('\n'),
    trainingRecommendations: form.trainingNeeds.map((trainingName) => ({ trainingName })),
  };
}
