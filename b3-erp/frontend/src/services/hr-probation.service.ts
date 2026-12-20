// Probation workflow (NestJS hr/probation): probationers come from the
// employee master (status On Probation); reviews, feedback and confirm /
// extend / terminate recommendations are recorded per employee and decided
// by HR. Approving a confirmation makes the employee Active.
import apiClient from '@/lib/api-client';

export type ProbationStatus = 'ongoing' | 'due_soon' | 'overdue' | 'extended';
export type ProbationRecommendation = 'confirm' | 'extend' | 'terminate';
export type ProbationReviewType = '1_month' | '3_month' | '6_month' | 'final';

export interface Probationer {
  id: string;
  employeeId: string;
  employeeCode: string;
  name: string;
  employeeName: string;
  designation: string;
  department: string;
  location: string;
  reportingManager: string;
  joiningDate: string;
  probationEndDate: string;
  probationPeriod: number;
  daysRemaining: number;
  completionPercentage: number;
  status: ProbationStatus;
  probationStatus: ProbationStatus;
  extensions: number;
  reviewsCompleted: number;
  totalReviews: number;
  reviewsRequired: number;
  overallRating: number;
  performanceScore: number;
  feedbackReceived: number;
  feedbackPending: number;
  lastReviewDate: string | null;
  nextReviewDate: string | null;
  recommendation: ProbationRecommendation | 'pending';
  pendingConfirmationId: string | null;
}

export interface ProbationReviewRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  department: string;
  reviewType: ProbationReviewType;
  scheduledDate: string;
  reviewer: string | null;
  status: 'scheduled' | 'rescheduled' | 'missed' | 'completed' | 'cancelled';
  reviewNumber: number;
  totalReviews: number;
  performanceRating?: number;
  areasStrength?: string[];
  areasImprovement?: string[];
  recommendation?: ProbationRecommendation;
  comments?: string | null;
  completedDate?: string;
  completedBy?: string;
}

export interface FeedbackCategories {
  technicalSkills: number;
  communication: number;
  teamwork: number;
  initiative: number;
  attendance: number;
}

export interface ProbationFeedbackRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  designation: string;
  department: string;
  feedbackFrom: string;
  feedbackType: 'manager' | 'peer' | 'self';
  dueDate: string | null;
  message: string | null;
  status: 'requested' | 'submitted';
  requestedDate: string | null;
  submittedDate?: string;
  overallRating: number;
  categories?: FeedbackCategories;
  strengths?: string;
  improvements?: string;
  recommendation?: ProbationRecommendation;
}

export interface ConfirmationRow {
  id: string;
  employeeId: string;
  employeeCode: string;
  name: string;
  employeeName: string;
  designation: string;
  department: string;
  joiningDate: string;
  probationEndDate: string;
  reviewScore: number;
  reviewsCompleted: number;
  recommendation: ProbationRecommendation;
  extendMonths: number | null;
  remarks: string;
  recommender: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedDate: string | null;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string | null;
  confirmationDate?: string | null;
}

function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

const list = <T>(path: string) => call<T[]>(() => apiClient.get(path), 'Failed to load').then((r) => (Array.isArray(r) ? r : []));

export const HrProbationService = {
  probationers: () => list<Probationer>('/hr/probation/probationers'),

  reviews: () => list<ProbationReviewRow>('/hr/probation/reviews'),
  scheduleReview: (employeeId: string, body: { reviewType: ProbationReviewType; scheduledDate: string; reviewer?: string }) =>
    call(() => apiClient.post(`/hr/probation/employees/${employeeId}/reviews`, body), 'Failed to schedule the review'),
  scheduleStandardReviews: (employeeId: string) =>
    call<{ created: number }>(() => apiClient.post(`/hr/probation/employees/${employeeId}/reviews/standard`, {}), 'Failed to schedule the reviews'),
  rescheduleReview: (id: string, body: { scheduledDate: string; reason: string }) =>
    call(() => apiClient.post(`/hr/probation/reviews/${id}/reschedule`, body), 'Failed to reschedule the review'),
  completeReview: (
    id: string,
    body: { performanceRating: number; areasStrength: string[]; areasImprovement: string[]; recommendation: ProbationRecommendation; comments?: string },
  ) => call(() => apiClient.post(`/hr/probation/reviews/${id}/complete`, body), 'Failed to submit the review'),

  feedback: () => list<ProbationFeedbackRow>('/hr/probation/feedback'),
  requestFeedback: (body: { employeeId: string; feedbackFrom: string; feedbackType: 'manager' | 'peer' | 'self'; dueDate?: string; message?: string }) =>
    call(() => apiClient.post('/hr/probation/feedback', body), 'Failed to request feedback'),
  submitFeedback: (id: string, body: { categories: FeedbackCategories; strengths?: string; improvements?: string; recommendation: ProbationRecommendation }) =>
    call(() => apiClient.post(`/hr/probation/feedback/${id}/submit`, body), 'Failed to submit feedback'),

  confirmations: () => list<ConfirmationRow>('/hr/probation/confirmations'),
  recommend: (employeeId: string, body: { recommendation: ProbationRecommendation; extendMonths?: number; remarks: string }) =>
    call(() => apiClient.post(`/hr/probation/employees/${employeeId}/recommendation`, body), 'Failed to save the recommendation'),
  approve: (id: string, body: { effectiveDate?: string; remarks?: string }) =>
    call<{ outcome: string }>(() => apiClient.post(`/hr/probation/confirmations/${id}/approve`, body), 'Failed to approve'),
  reject: (id: string, reason: string) => call(() => apiClient.post(`/hr/probation/confirmations/${id}/reject`, { reason }), 'Failed to reject'),
};
