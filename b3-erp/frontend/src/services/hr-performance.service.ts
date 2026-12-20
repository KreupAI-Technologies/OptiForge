/**
 * Performance management over the NestJS backend: review cycles
 * (/hr/review-cycles) and the review workflow (/hr/performance/*: launch a
 * cycle, self-assessment, manager review, HR finalisation, acknowledgement),
 * goals and feedback (/hr/performance-goals records), recognitions,
 * KPI masters and performance improvement plans.
 */
import apiClient from '@/lib/api-client';

export interface ReviewCycleRow {
  id: string;
  cycleCode: string;
  cycleName: string;
  description?: string | null;
  cycleType: string;
  fiscalYear: string;
  startDate: string;
  endDate: string;
  selfAppraisalEnd?: string | null;
  selfAppraisalWeightage?: number | string | null;
  managerReviewWeightage?: number | string | null;
  status: string;
}

export interface ReviewRow {
  id: string;
  reviewNumber?: string | null;
  reviewCycleId?: string | null;
  employeeId: string;
  employeeName?: string | null;
  employeeCode?: string | null;
  department?: string | null;
  reviewerName?: string | null;
  status: string;
  selfRating?: number | string | null;
  selfComments?: string | null;
  achievements?: string | null;
  managerRating?: number | string | null;
  managerComments?: string | null;
  strengths?: string[] | null;
  areasOfImprovement?: string[] | null;
  finalRating?: number | string | null;
  overallRating?: string | null;
  calibrationNotes?: string | null;
  isEmployeeAcknowledged?: boolean;
  employeeRemarks?: string | null;
  reviewPeriodFrom?: string | null;
  reviewPeriodTo?: string | null;
  scheduledDate?: string | null;
}

export interface GoalRecord {
  id: string;
  recordType: string;
  title?: string | null;
  status?: string | null;
  data?: Record<string, any> | null;
  createdAt?: string;
}

/** GET /hr/performance/goals?scope= — a goal with its derived health. */
export interface GoalView {
  id: string;
  recordType: string;
  level: 'individual' | 'team' | 'department';
  title: string;
  description: string;
  owner: string | null;
  employeeId: string | null;
  department: string | null;
  priority: string;
  weight: number | null;
  target: string | null;
  startDate: string | null;
  dueDate: string | null;
  progress: number;
  status: string;
  health: 'completed' | 'draft' | 'cancelled' | 'overdue' | 'at_risk' | 'on_track';
  parentGoalId: string | null;
  updates: number;
  lastUpdate: string | null;
}

export type GoalScope = 'mine' | 'team' | 'department' | 'all';

export interface RecognitionRow {
  id: string;
  fromEmployeeName?: string | null;
  toEmployeeName?: string | null;
  recognitionType?: string | null;
  category?: string | null;
  title?: string | null;
  message?: string | null;
  likes?: number;
  likedByMe?: boolean;
  /** Sent by the signed-in user (they may remove it). */
  mine?: boolean;
  visibility?: 'public' | 'private' | string | null;
  fromEmployeeId?: string | null;
  toEmployeeId?: string | null;
  createdAt?: string;
}

export const RECOGNITION_CATEGORIES = ['teamwork', 'innovation', 'excellence', 'customer_focus', 'integrity', 'ownership', 'safety', 'quality'] as const;
export type RecognitionCategory = (typeof RECOGNITION_CATEGORIES)[number];

export interface RecognitionCommentRow {
  id: string;
  authorName?: string | null;
  body: string;
  createdAt?: string;
}

export interface KpiRow {
  id: string;
  kpiCode?: string;
  kpiName: string;
  description?: string | null;
  category: string;
  kpiType: string;
  measurementUnit?: string | null;
  measurementFrequency?: string | null;
  defaultTarget?: number | string | null;
  isActive?: boolean;
}

export interface PipRow {
  id: string;
  employeeName?: string | null;
  role?: string | null;
  managerName?: string | null;
  reason?: string | null;
  goals?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  status: string;
  progress?: number;
  reviewNotes?: string | null;
  outcome?: string | null;
}

export const STAGES = ['Self Assessment', 'Manager Review', 'HR Review', 'Completed'] as const;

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

const list = <T>(path: string, params?: Record<string, string | undefined>) =>
  call<T[]>(() => apiClient.get(path, { params }), 'Failed to load').then((r) => (Array.isArray(r) ? r : []));

export const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export type FeedbackType = 'praise' | 'constructive' | 'suggestion';
export const FEEDBACK_CATEGORIES = ['general', 'teamwork', 'communication', 'technical', 'leadership', 'delivery', 'customer_focus'] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];

/** Feedback as its recipient sees it (anonymous senders hidden). */
export interface FeedbackItem {
  id: string;
  type: FeedbackType;
  category: FeedbackCategory;
  message: string;
  anonymous: boolean;
  fromName: string | null;
  fromRole: string | null;
  requestId: string | null;
  date: string;
  toEmployeeId?: string;
  toName?: string;
}

export interface FeedbackRequestItem {
  id: string;
  status: 'pending' | 'answered' | 'declined' | 'withdrawn';
  overdue: boolean;
  requesterId: string;
  requesterName: string;
  responderId: string;
  responderName: string;
  topics: FeedbackCategory[];
  message: string;
  dueDate: string | null;
  requestedAt: string;
  answeredAt: string | null;
  declineReason: string | null;
}

export const HrPerformanceService = {
  cycles: () => list<ReviewCycleRow>('/hr/review-cycles'),
  createCycle: (body: Partial<ReviewCycleRow>) =>
    call<ReviewCycleRow>(() => apiClient.post('/hr/review-cycles', body), 'Failed to save the cycle'),
  launchCycle: (id: string, employeeIds?: string[]) =>
    call<{ created: number; skipped: number }>(() => apiClient.post(`/hr/performance/cycles/${id}/launch`, { employeeIds }), 'Failed to launch the cycle'),
  closeCycle: (id: string) => call<ReviewCycleRow>(() => apiClient.post(`/hr/performance/cycles/${id}/close`, {}), 'Failed to close the cycle'),

  reviews: () => list<ReviewRow>('/hr/performance-reviews'),
  /** The signed-in employee's own reviews. */
  myReviews: () => list<ReviewRow>('/hr/performance/my-reviews'),
  /** Reviews at Manager Review assigned to the signed-in manager. */
  managerQueue: () => list<ReviewRow>('/hr/performance/manager-queue'),
  /** Colleagues' open reviews the signed-in user can give feedback on. */
  peerRequests: () => list<ReviewRow & { feedbackGiven: boolean }>('/hr/performance/peer-requests'),
  peerFeedback: (id: string, body: { teamwork: number; technical: number; communication: number; reliability: number; comments: string }) =>
    call<GoalRecord>(() => apiClient.post(`/hr/performance/reviews/${id}/peer-feedback`, body), 'Failed to submit feedback'),
  reviewPeerFeedback: (id: string) => list<GoalRecord>(`/hr/performance/reviews/${id}/peer-feedback`),
  selfAssessment: (id: string, body: { rating: number; comments: string; achievements?: string }) =>
    call<ReviewRow>(() => apiClient.post(`/hr/performance/reviews/${id}/self-assessment`, body), 'Failed to submit the self-assessment'),
  managerReview: (id: string, body: { rating: number; comments: string; strengths?: string[]; areasOfImprovement?: string[]; promotionRecommended?: boolean }) =>
    call<ReviewRow>(() => apiClient.post(`/hr/performance/reviews/${id}/manager-review`, body), 'Failed to submit the manager review'),
  finalize: (id: string, body: { calibratedRating?: number; notes?: string }) =>
    call<ReviewRow>(() => apiClient.post(`/hr/performance/reviews/${id}/finalize`, body), 'Failed to finalise the review'),
  acknowledge: (id: string, remarks?: string) =>
    call<ReviewRow>(() => apiClient.post(`/hr/performance/reviews/${id}/acknowledge`, { remarks }), 'Failed to acknowledge'),
  cancelReview: (id: string, reason: string) =>
    call<ReviewRow>(() => apiClient.post(`/hr/performance/reviews/${id}/cancel`, { reason }), 'Failed to cancel the review'),

  records: (recordType?: string) => list<GoalRecord>('/hr/performance-goals', { recordType }),
  createRecord: (body: { recordType: string; title?: string; status?: string; data?: Record<string, any> }) =>
    call<GoalRecord>(() => apiClient.post('/hr/performance-goals', body), 'Failed to save'),
  /** Goals only (not feedback rows), with health derived by the backend. */
  goals: (scope: GoalScope) => list<GoalView>('/hr/performance/goals', { scope }),
  goalProgress: (id: string, body: { progress: number; note?: string }) =>
    call<GoalRecord>(() => apiClient.post(`/hr/performance/goals/${id}/progress`, body), 'Failed to update progress'),

  /** Continuous feedback: the signed-in employee's received / given feedback and requests. */
  feedbackReceived: () => list<FeedbackItem>('/hr/performance/feedback/received'),
  feedbackGiven: () => list<FeedbackItem>('/hr/performance/feedback/given'),
  giveFeedback: (body: { toEmployeeId: string; type: FeedbackType; category?: FeedbackCategory; message: string; anonymous?: boolean; requestId?: string }) =>
    call<FeedbackItem>(() => apiClient.post('/hr/performance/feedback', body), 'Failed to send feedback'),
  feedbackRequests: () =>
    call<{ sent: FeedbackRequestItem[]; inbox: FeedbackRequestItem[] }>(() => apiClient.get('/hr/performance/feedback/requests'), 'Failed to load requests'),
  requestFeedback: (body: { fromEmployeeIds: string[]; topics?: FeedbackCategory[]; message?: string; dueDate?: string }) =>
    call<FeedbackRequestItem[]>(() => apiClient.post('/hr/performance/feedback/requests', body), 'Failed to send the request'),
  declineFeedbackRequest: (id: string, reason?: string) =>
    call<FeedbackRequestItem>(() => apiClient.post(`/hr/performance/feedback/requests/${id}/decline`, { reason }), 'Failed to decline'),
  withdrawFeedbackRequest: (id: string) =>
    call<{ id: string; status: string }>(() => apiClient.post(`/hr/performance/feedback/requests/${id}/withdraw`, {}), 'Failed to withdraw'),

  recognitions: () => list<RecognitionRow>('/hr/recognitions'),
  /** The sender is the signed-in user. */
  createRecognition: (body: { toEmployeeId: string; category: RecognitionCategory; title: string; message: string; recognitionType?: string; visibility?: 'public' | 'private' }) =>
    call<RecognitionRow>(() => apiClient.post('/hr/recognitions', body), 'Failed to send the recognition'),
  /** Toggles the signed-in user's like. */
  likeRecognition: (id: string) => call<RecognitionRow>(() => apiClient.post(`/hr/recognitions/${id}/like`, {}), 'Failed to like'),
  recognitionComments: (id: string) => list<RecognitionCommentRow>(`/hr/recognitions/${id}/comments`),
  addRecognitionComment: (id: string, body: string) =>
    call<RecognitionCommentRow>(() => apiClient.post(`/hr/recognitions/${id}/comments`, { body }), 'Failed to post the comment'),
  removeRecognition: (id: string) => call<{ success: boolean }>(() => apiClient.delete(`/hr/recognitions/${id}`), 'Failed to remove'),

  kpis: () => list<KpiRow>('/hr/kpi-masters'),
  createKpi: (body: Partial<KpiRow>) => call<KpiRow>(() => apiClient.post('/hr/kpi-masters', body), 'Failed to save the KPI'),

  pips: () => list<PipRow>('/hr/performance-pips'),
  createPip: (body: Partial<PipRow>) => call<PipRow>(() => apiClient.post('/hr/performance-pips', body), 'Failed to save the PIP'),
  transitionPip: (id: string, status: string, reviewNotes?: string) =>
    call<PipRow>(() => apiClient.post(`/hr/performance-pips/${id}/transition`, { status, reviewNotes }), 'Failed to update the PIP'),
};
