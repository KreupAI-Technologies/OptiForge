/**
 * Performance Management Service
 * Handles all performance management operations including goals, reviews,
 * feedback, KPIs, PIPs, and performance analytics
 */

/**
 * NestJS domain backend base URL (b3-erp HR module). Performance goals & reviews
 * target the real NestJS controllers under `${API_BASE_URL}/hr/...`.
 */
const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

/** Default tenant scope; siblings (hr-self-service) send the same header. */
const COMPANY_ID = 'company-1';

/**
 * Central fetch wrapper: prefixes the NestJS base URL, attaches `credentials: 'include'`
 * for the Keycloak JWT cookie, the signed-in company (the server resolves it) (mirroring the other HR services).
 */
function perfFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init.headers ?? {}),
    },
  });
}

async function perfAction(path: string, body: unknown): Promise<Response> {
  const response = await perfFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    const msg = Array.isArray(err?.message) ? err.message.join('; ') : err?.message;
    throw new Error(msg || `Request failed (${response.status})`);
  }
  return response;
}

// ============================================================================
// Enums
// ============================================================================

export enum GoalStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  ACTIVE = 'active',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  DEFERRED = 'deferred',
}

export enum GoalType {
  INDIVIDUAL = 'individual',
  TEAM = 'team',
  DEPARTMENT = 'department',
  COMPANY = 'company',
}

export enum GoalCategory {
  PERFORMANCE = 'performance',
  DEVELOPMENT = 'development',
  PROJECT = 'project',
  BEHAVIOR = 'behavior',
  STRATEGIC = 'strategic',
}

export enum GoalPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ReviewCycleStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  IN_PROGRESS = 'in_progress',
  CALIBRATION = 'calibration',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum ReviewStatus {
  NOT_STARTED = 'not_started',
  SELF_APPRAISAL_PENDING = 'self_appraisal_pending',
  SELF_APPRAISAL_SUBMITTED = 'self_appraisal_submitted',
  MANAGER_REVIEW_PENDING = 'manager_review_pending',
  MANAGER_REVIEW_SUBMITTED = 'manager_review_submitted',
  PEER_REVIEW_PENDING = 'peer_review_pending',
  CALIBRATION = 'calibration',
  FINAL_RATING_PENDING = 'final_rating_pending',
  COMPLETED = 'completed',
  ACKNOWLEDGED = 'acknowledged',
}

export enum FeedbackType {
  PRAISE = 'praise',
  CONSTRUCTIVE = 'constructive',
  SUGGESTION = 'suggestion',
  RECOGNITION = 'recognition',
}

export enum FeedbackVisibility {
  PUBLIC = 'public',
  PRIVATE = 'private',
  MANAGER_ONLY = 'manager_only',
}

export enum KPIType {
  QUANTITATIVE = 'quantitative',
  QUALITATIVE = 'qualitative',
  BINARY = 'binary',
}

export enum KPIMeasurement {
  NUMBER = 'number',
  PERCENTAGE = 'percentage',
  CURRENCY = 'currency',
  RATING = 'rating',
  YES_NO = 'yes_no',
}

export enum PIPStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  EXTENDED = 'extended',
  COMPLETED_SUCCESS = 'completed_success',
  COMPLETED_FAILURE = 'completed_failure',
  TERMINATED = 'terminated',
}

// ============================================================================
// Interfaces
// ============================================================================

export interface Goal {
  id: string;
  goalCode: string;
  title: string;
  description?: string;
  goalType: GoalType;
  category: GoalCategory;
  priority: GoalPriority;
  status: GoalStatus;
  employeeId: string;
  employeeName?: string;
  department?: string;
  parentGoalId?: string;
  parentGoal?: Goal;
  childGoals?: Goal[];
  targetValue?: number;
  currentValue?: number;
  progress: number;
  weightage: number;
  startDate: string;
  dueDate: string;
  completedDate?: string;
  measurementUnit?: string;
  keyResults?: KeyResult[];
  milestones?: Milestone[];
  alignedGoals?: GoalAlignment[];
  createdBy?: string;
  approvedBy?: string;
  approvedAt?: string;
}

export interface KeyResult {
  id: string;
  title: string;
  targetValue: number;
  currentValue: number;
  progress: number;
  status: string;
  dueDate?: string;
}

export interface Milestone {
  id: string;
  title: string;
  description?: string;
  dueDate: string;
  completedDate?: string;
  status: string;
}

export interface GoalAlignment {
  id: string;
  sourceGoalId: string;
  targetGoalId: string;
  targetGoal?: Goal;
  alignmentType: string;
  contributionPercentage?: number;
}

export interface PerformanceReviewCycle {
  id: string;
  cycleCode: string;
  cycleName: string;
  description?: string;
  cycleType: string;
  status: ReviewCycleStatus;
  startDate: string;
  endDate: string;
  selfAppraisalStartDate?: string;
  selfAppraisalEndDate?: string;
  managerReviewStartDate?: string;
  managerReviewEndDate?: string;
  peerReviewStartDate?: string;
  peerReviewEndDate?: string;
  calibrationStartDate?: string;
  calibrationEndDate?: string;
  goalsWeightage: number;
  competenciesWeightage: number;
  includeGoals: boolean;
  includePeerReview: boolean;
  include360Review: boolean;
  ratingScale?: RatingScale;
  totalReviews?: number;
  completedReviews?: number;
}

export interface RatingScale {
  id: string;
  name: string;
  levels: RatingLevel[];
}

export interface RatingLevel {
  value: number;
  label: string;
  description?: string;
  color?: string;
}

export interface PerformanceReview {
  id: string;
  reviewCode: string;
  cycleId: string;
  cycle?: PerformanceReviewCycle;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  designation?: string;
  managerId?: string;
  managerName?: string;
  status: ReviewStatus;
  selfRating?: number;
  selfComments?: string;
  selfAppraisalDate?: string;
  managerRating?: number;
  managerComments?: string;
  managerReviewDate?: string;
  peerRatings?: PeerRating[];
  averagePeerRating?: number;
  finalRating?: number;
  finalComments?: string;
  finalizedBy?: string;
  finalizedAt?: string;
  acknowledgedAt?: string;
  acknowledgmentComments?: string;
  goalsAchievement?: number;
  competencyScores?: CompetencyScore[];
  strengths?: string[];
  areasForImprovement?: string[];
  developmentPlan?: string;
}

export interface PeerRating {
  peerId: string;
  peerName: string;
  rating: number;
  comments?: string;
  submittedAt?: string;
}

export interface CompetencyScore {
  competencyId: string;
  competencyName: string;
  selfRating?: number;
  managerRating?: number;
  finalRating?: number;
}

export interface ReviewMeeting {
  id: string;
  reviewId: string;
  review?: PerformanceReview;
  meetingType: string;
  scheduledDate: string;
  scheduledTime?: string;
  duration?: number;
  location?: string;
  meetingLink?: string;
  status: string;
  agenda?: string;
  notes?: string;
  actionItems?: string[];
  attendees?: string[];
}

export interface ContinuousFeedback {
  id: string;
  feedbackCode: string;
  fromEmployeeId: string;
  fromEmployeeName: string;
  toEmployeeId: string;
  toEmployeeName: string;
  feedbackType: FeedbackType;
  visibility: FeedbackVisibility;
  subject: string;
  content: string;
  tags?: string[];
  relatedGoalId?: string;
  relatedProjectId?: string;
  createdAt: string;
  isAnonymous: boolean;
  reactions?: FeedbackReaction[];
}

export interface FeedbackReaction {
  employeeId: string;
  reactionType: string;
  createdAt: string;
}

export interface FeedbackRequest {
  id: string;
  requestCode: string;
  requesterId: string;
  requesterName: string;
  respondentId: string;
  respondentName: string;
  requestType: string;
  context?: string;
  questions?: string[];
  status: string;
  requestedAt: string;
  dueDate?: string;
  response?: string;
  respondedAt?: string;
}

export interface Recognition {
  id: string;
  recognitionCode: string;
  fromEmployeeId: string;
  fromEmployeeName: string;
  toEmployeeId: string;
  toEmployeeName: string;
  recognitionType: string;
  category?: string;
  title: string;
  message: string;
  badges?: string[];
  points?: number;
  visibility: string;
  createdAt: string;
  likes?: number;
  likedBy?: string[];
  comments?: RecognitionComment[];
}

export interface RecognitionComment {
  id: string;
  employeeId: string;
  employeeName: string;
  comment: string;
  createdAt: string;
}

export interface KPIMaster {
  id: string;
  kpiCode: string;
  kpiName: string;
  description?: string;
  category: string;
  kpiType: KPIType;
  measurementUnit: KPIMeasurement;
  targetType: string;
  defaultTarget?: number;
  minValue?: number;
  maxValue?: number;
  frequency: string;
  applicableTo: string;
  department?: string;
  designation?: string;
  isActive: boolean;
  weightage?: number;
  formula?: string;
}

export interface KPIAssignment {
  id: string;
  assignmentCode: string;
  kpiId: string;
  kpi?: KPIMaster;
  employeeId?: string;
  employeeName?: string;
  teamId?: string;
  teamName?: string;
  departmentId?: string;
  departmentName?: string;
  targetValue: number;
  currentValue: number;
  achievement: number;
  variance: number;
  periodStart: string;
  periodEnd: string;
  status: string;
  lastUpdated?: string;
  history?: KPIHistory[];
}

export interface KPIHistory {
  id: string;
  date: string;
  value: number;
  notes?: string;
  updatedBy?: string;
}

export interface KPITracking {
  id: string;
  assignmentId: string;
  assignment?: KPIAssignment;
  trackingDate: string;
  actualValue: number;
  targetValue: number;
  achievement: number;
  variance: number;
  notes?: string;
  evidence?: string[];
  updatedBy: string;
}

export interface PerformanceImprovementPlan {
  id: string;
  pipCode: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  designation?: string;
  managerId: string;
  managerName: string;
  hrPartnerId?: string;
  hrPartnerName?: string;
  status: PIPStatus;
  reason: string;
  areasOfImprovement: string[];
  objectives: PIPObjective[];
  supportProvided?: string;
  resources?: string;
  startDate: string;
  originalEndDate: string;
  currentEndDate: string;
  extensionCount: number;
  reviews?: PIPReview[];
  outcome?: string;
  outcomeDate?: string;
  outcomeNotes?: string;
}

export interface PIPObjective {
  id: string;
  objective: string;
  targetDate: string;
  status: string;
  progress: number;
  evidence?: string;
  managerComments?: string;
}

export interface PIPReview {
  id: string;
  pipId: string;
  reviewDate: string;
  reviewType: string;
  overallProgress: number;
  objectiveProgress: PIPObjectiveProgress[];
  employeeComments?: string;
  managerComments?: string;
  hrComments?: string;
  recommendation?: string;
  nextReviewDate?: string;
}

export interface PIPObjectiveProgress {
  objectiveId: string;
  progress: number;
  status: string;
  comments?: string;
}

export interface PerformanceDashboard {
  goalsOverview: {
    totalGoals: number;
    completedGoals: number;
    inProgressGoals: number;
    overdueGoals: number;
    averageProgress: number;
  };
  reviewsOverview: {
    totalReviews: number;
    completedReviews: number;
    pendingReviews: number;
    averageRating: number;
  };
  feedbackStats: {
    givenCount: number;
    receivedCount: number;
    pendingRequests: number;
  };
  kpiStats: {
    totalKPIs: number;
    onTrack: number;
    atRisk: number;
    offTrack: number;
  };
  recentActivity: ActivityItem[];
}

export interface ActivityItem {
  id: string;
  type: string;
  title: string;
  description?: string;
  timestamp: string;
  actorName?: string;
}

export interface RatingDistribution {
  rating: number;
  label: string;
  count: number;
  percentage: number;
}

export interface DepartmentPerformance {
  departmentId: string;
  departmentName: string;
  employeeCount: number;
  averageRating: number;
  goalsCompletion: number;
  kpiAchievement: number;
  ratingDistribution: RatingDistribution[];
}

// ============================================================================
// Service Class
// ============================================================================

export class PerformanceManagementService {
  // ========== Performance Reviews (NestJS HR backend) ==========

  /**
   * Fetch performance reviews directly from the NestJS HR backend
   * (GET /hr/performance-reviews). Returns the raw ORM rows as-is;
   * callers should defensively map to their view model.
   */
  static async getHrPerformanceReviews(filters?: Record<string, string>): Promise<any[]> {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const params = new URLSearchParams(filters ?? {});
    const qs = params.toString();
    const response = await fetch(`${base}/hr/performance-reviews${qs ? `?${qs}` : ''}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch performance reviews (${response.status})`);
    }
    const data = await response.json();
    return Array.isArray(data) ? data : (data?.data ?? []);
  }

  /**
   * Fetch a single performance review directly from the NestJS HR backend
   * (GET /hr/performance-reviews/:id). Returns the raw ORM row; callers should
   * defensively map to their view model.
   */
  static async getHrPerformanceReviewById(id: string): Promise<any> {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const response = await fetch(`${base}/hr/performance-reviews/${id}`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch performance review (${response.status})`);
    }
    return response.json();
  }

  /**
   * Update a performance review directly on the NestJS HR backend
   * (PUT /hr/performance-reviews/:id). Accepts a partial payload.
   */
  static async updateHrPerformanceReview(id: string, data: Record<string, any>): Promise<any> {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const response = await fetch(`${base}/hr/performance-reviews/${id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error(`Failed to update performance review (${response.status})`);
    }
    return response.json();
  }

  /**
   * Create a performance review directly on the NestJS HR backend
   * (POST /hr/performance-reviews). Accepts an arbitrary payload; the backend
   * persists it as-is.
   */
  static async createHrPerformanceReview(data: Record<string, any>): Promise<any> {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const response = await fetch(`${base}/hr/performance-reviews`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      throw new Error(`Failed to create performance review (${response.status})`);
    }
    return response.json();
  }

  // ========== Goals ==========

  static async getGoals(options?: {
    employeeId?: string;
    goalType?: GoalType;
    status?: GoalStatus;
    category?: GoalCategory;
    parentGoalId?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: Goal[]; total: number }> {
    // NestJS: GET /hr/performance-goals?companyId&recordType -> bare PerformanceGoal[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    const response = await perfFetch(`/hr/performance-goals?${params.toString()}`);
    const rows = await response.json();
    let arr: Goal[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    // Controller supports companyId/recordType only; apply the FE filters client-side.
    if (options?.employeeId) arr = arr.filter(g => g.employeeId === options.employeeId);
    if (options?.goalType) arr = arr.filter(g => g.goalType === options.goalType);
    if (options?.status) arr = arr.filter(g => g.status === options.status);
    if (options?.category) arr = arr.filter(g => g.category === options.category);
    return { data: arr, total: arr.length };
  }

  static async getGoalById(id: string): Promise<Goal> {
    // NestJS: GET /hr/performance-goals/:id
    const response = await perfFetch(`/hr/performance-goals/${id}`);
    return response.json();
  }

  static async createGoal(data: Partial<Goal>): Promise<Goal> {
    // NestJS: POST /hr/performance-goals (companyId + recordType in body).
    const response = await perfFetch('/hr/performance-goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, recordType: 'my-goal', ...data }),
    });
    return response.json();
  }

  static async updateGoal(id: string, data: Partial<Goal>): Promise<Goal> {
    // NestJS: PUT /hr/performance-goals/:id
    const response = await perfFetch(`/hr/performance-goals/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async updateGoalProgress(id: string, progress: number, notes?: string): Promise<Goal> {
    // NestJS performance-goals has no /progress action route; model it as a PUT update.
    const response = await perfFetch(`/hr/performance-goals/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ progress, notes }),
    });
    return response.json();
  }

  static async submitGoalForApproval(id: string): Promise<Goal> {
    return this.updateGoal(id, { status: GoalStatus.PENDING_APPROVAL });
  }

  static async approveGoal(id: string, approvedBy: string): Promise<Goal> {
    return this.updateGoal(id, {
      status: GoalStatus.ACTIVE,
      approvedBy,
      approvedAt: new Date().toISOString()
    });
  }

  static async completeGoal(id: string): Promise<Goal> {
    return this.updateGoal(id, {
      status: GoalStatus.COMPLETED,
      completedDate: new Date().toISOString().split('T')[0],
      progress: 100
    });
  }

  // ========== Review Cycles ==========

  static async getReviewCycles(options?: {
    status?: ReviewCycleStatus;
    cycleType?: string;
  }): Promise<PerformanceReviewCycle[]> {
    // NestJS: GET /hr/review-cycles?companyId&status&cycleType -> bare ReviewCycle[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.status) params.append('status', options.status);
    if (options?.cycleType) params.append('cycleType', options.cycleType);
    const response = await perfFetch(`/hr/review-cycles?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as PerformanceReviewCycle[];
  }

  static async getReviewCycleById(id: string): Promise<PerformanceReviewCycle> {
    // NestJS: GET /hr/review-cycles/:id
    const response = await perfFetch(`/hr/review-cycles/${id}`);
    return response.json();
  }

  static async createReviewCycle(data: Partial<PerformanceReviewCycle>): Promise<PerformanceReviewCycle> {
    // NestJS: POST /hr/review-cycles (companyId in body).
    const response = await perfFetch('/hr/review-cycles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateReviewCycle(id: string, data: Partial<PerformanceReviewCycle>): Promise<PerformanceReviewCycle> {
    // NestJS: PUT /hr/review-cycles/:id
    const response = await perfFetch(`/hr/review-cycles/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  // ========== Performance Reviews ==========

  static async getPerformanceReviews(options?: {
    cycleId?: string;
    employeeId?: string;
    managerId?: string;
    status?: ReviewStatus;
    department?: string;
  }): Promise<{ data: PerformanceReview[]; total: number }> {
    // NestJS: GET /hr/performance-reviews?<filters> -> bare array (findAll passes @Query() through).
    const params = new URLSearchParams();
    if (options?.cycleId) params.append('cycleId', options.cycleId);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.managerId) params.append('managerId', options.managerId);
    if (options?.status) params.append('status', options.status);
    const response = await perfFetch(`/hr/performance-reviews?${params.toString()}`);
    const rows = await response.json();
    const arr: PerformanceReview[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async getPerformanceReviewById(id: string): Promise<PerformanceReview> {
    // NestJS: GET /hr/performance-reviews/:id
    const response = await perfFetch(`/hr/performance-reviews/${id}`);
    return response.json();
  }

  static async submitSelfAppraisal(id: string, data: {
    selfRating: number;
    selfComments: string;
    competencyScores?: CompetencyScore[];
    strengths?: string[];
    areasForImprovement?: string[];
  }): Promise<PerformanceReview> {
    // Stage changes go through the review workflow (/hr/performance/reviews/:id/*).
    const response = await perfAction(`/hr/performance/reviews/${id}/self-assessment`, {
      rating: data.selfRating,
      comments: data.selfComments,
    });
    return response.json();
  }

  static async submitManagerReview(id: string, data: {
    managerRating: number;
    managerComments: string;
    competencyScores?: CompetencyScore[];
  }): Promise<PerformanceReview> {
    const response = await perfAction(`/hr/performance/reviews/${id}/manager-review`, {
      rating: data.managerRating,
      comments: data.managerComments,
    });
    return response.json();
  }

  static async submitFinalRating(id: string, data: {
    finalRating: number;
    finalComments: string;
    developmentPlan?: string;
  }): Promise<PerformanceReview> {
    const response = await perfAction(`/hr/performance/reviews/${id}/finalize`, {
      calibratedRating: data.finalRating,
      notes: [data.finalComments, data.developmentPlan].filter(Boolean).join('\n') || undefined,
    });
    return response.json();
  }

  static async acknowledgeReview(id: string, comments?: string): Promise<PerformanceReview> {
    const response = await perfAction(`/hr/performance/reviews/${id}/acknowledge`, { remarks: comments });
    return response.json();
  }

  // ========== Review Meetings ==========

  static async getReviewMeetings(options?: {
    reviewId?: string;
    employeeId?: string;
    status?: string;
  }): Promise<ReviewMeeting[]> {
    // NestJS: GET /hr/review-meetings?companyId&reviewId&employeeId&status -> bare ReviewMeeting[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.reviewId) params.append('reviewId', options.reviewId);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.status) params.append('status', options.status);
    const response = await perfFetch(`/hr/review-meetings?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as ReviewMeeting[];
  }

  static async scheduleReviewMeeting(data: Partial<ReviewMeeting>): Promise<ReviewMeeting> {
    // NestJS: POST /hr/review-meetings (companyId in body).
    const response = await perfFetch('/hr/review-meetings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async rescheduleReviewMeeting(
    id: string,
    data: { scheduledDate?: string; scheduledTime?: string; location?: string },
  ): Promise<ReviewMeeting> {
    // NestJS: POST /hr/review-meetings/:id/reschedule
    const response = await perfFetch(`/hr/review-meetings/${id}/reschedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async updateReviewMeeting(id: string, data: Partial<ReviewMeeting>): Promise<ReviewMeeting> {
    // NestJS: PUT /hr/review-meetings/:id
    const response = await perfFetch(`/hr/review-meetings/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  // ========== Continuous Feedback ==========

  static async getFeedback(options?: {
    toEmployeeId?: string;
    fromEmployeeId?: string;
    feedbackType?: FeedbackType;
    visibility?: FeedbackVisibility;
  }): Promise<{ data: ContinuousFeedback[]; total: number }> {
    const params = new URLSearchParams();
    if (options?.toEmployeeId) params.append('toEmployeeId', options.toEmployeeId);
    if (options?.fromEmployeeId) params.append('fromEmployeeId', options.fromEmployeeId);
    if (options?.feedbackType) params.append('feedbackType', options.feedbackType);
    // Feedback is kept as /hr/performance-goals records of type 'feedback-given'.
    const response = await perfFetch(`/hr/performance-goals?recordType=feedback-given`);
    const rows: any[] = await response.json().catch(() => []);
    const data: ContinuousFeedback[] = (Array.isArray(rows) ? rows : [])
      .map((r) => ({ id: r.id, feedbackCode: r.id, ...(r.data ?? {}), createdAt: r.createdAt } as ContinuousFeedback))
      .filter((f) => (!options?.toEmployeeId || f.toEmployeeId === options.toEmployeeId) && (!options?.fromEmployeeId || f.fromEmployeeId === options.fromEmployeeId) && (!options?.feedbackType || f.feedbackType === options.feedbackType));
    return { data, total: data.length };
  }

  static async createFeedback(data: Partial<ContinuousFeedback>): Promise<ContinuousFeedback> {
    const response = await perfFetch('/hr/performance-goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recordType: 'feedback-given', title: data.subject ?? 'Feedback', status: 'submitted', data }),
    });
    if (!response.ok) throw new Error(`Failed to send feedback (${response.status})`);
    const row = await response.json();
    return { id: row.id, feedbackCode: row.id, ...(row.data ?? {}), createdAt: row.createdAt } as ContinuousFeedback;
  }

  // ========== Feedback Requests ==========

  static async getFeedbackRequests(options?: {
    requesterId?: string;
    respondentId?: string;
    status?: string;
  }): Promise<FeedbackRequest[]> {
    const params = new URLSearchParams();
    if (options?.requesterId) params.append('requesterId', options.requesterId);
    if (options?.respondentId) params.append('respondentId', options.respondentId);
    if (options?.status) params.append('status', options.status);
    const response = await perfFetch(`/hr/performance-goals?recordType=feedback-request`);
    const rows: any[] = await response.json().catch(() => []);
    return (Array.isArray(rows) ? rows : [])
      .map((r) => ({ id: r.id, requestCode: r.id, status: r.status ?? 'pending', ...(r.data ?? {}) } as FeedbackRequest))
      .filter((f) => (!options?.requesterId || f.requesterId === options.requesterId) && (!options?.respondentId || f.respondentId === options.respondentId) && (!options?.status || f.status === options.status));
  }

  static async createFeedbackRequest(data: Partial<FeedbackRequest>): Promise<FeedbackRequest> {
    const response = await perfFetch('/hr/performance-goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recordType: 'feedback-request', title: 'Feedback request', status: 'pending', data }),
    });
    if (!response.ok) throw new Error(`Failed to request feedback (${response.status})`);
    const row = await response.json();
    return { id: row.id, requestCode: row.id, status: row.status, ...(row.data ?? {}) } as FeedbackRequest;
  }

  // ========== Recognition ==========

  static async getRecognitions(options?: {
    toEmployeeId?: string;
    fromEmployeeId?: string;
    recognitionType?: string;
  }): Promise<{ data: Recognition[]; total: number }> {
    // NestJS: GET /hr/recognitions?companyId&toEmployeeId&fromEmployeeId -> bare Recognition[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.toEmployeeId) params.append('toEmployeeId', options.toEmployeeId);
    if (options?.fromEmployeeId) params.append('fromEmployeeId', options.fromEmployeeId);
    const response = await perfFetch(`/hr/recognitions?${params.toString()}`);
    const rows = await response.json();
    const arr: Recognition[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async createRecognition(data: Partial<Recognition>): Promise<Recognition> {
    // NestJS: POST /hr/recognitions (companyId in body).
    const response = await perfFetch('/hr/recognitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async likeRecognition(id: string, employeeId: string): Promise<Recognition> {
    // NestJS: POST /hr/recognitions/:id/like
    const response = await perfFetch(`/hr/recognitions/${id}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ employeeId }),
    });
    return response.json();
  }

  static async getRecognitionComments(id: string): Promise<RecognitionComment[]> {
    // NestJS: GET /hr/recognitions/:id/comments
    const response = await perfFetch(`/hr/recognitions/${id}/comments`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as RecognitionComment[];
  }

  static async createRecognitionComment(
    id: string,
    data: { authorId?: string; authorName?: string; body: string },
  ): Promise<RecognitionComment> {
    // NestJS: POST /hr/recognitions/:id/comments
    const response = await perfFetch(`/hr/recognitions/${id}/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  // ========== KPI Management ==========

  static async getKPIMasters(options?: {
    category?: string;
    kpiType?: KPIType;
    applicableTo?: string;
    isActive?: boolean;
  }): Promise<KPIMaster[]> {
    // NestJS: GET /hr/kpi-masters?companyId&category&kpiType -> bare KPIMaster[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.category) params.append('category', options.category);
    if (options?.kpiType) params.append('kpiType', options.kpiType);
    const response = await perfFetch(`/hr/kpi-masters?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as KPIMaster[];
  }

  static async createKPIMaster(data: Partial<KPIMaster>): Promise<KPIMaster> {
    // NestJS: POST /hr/kpi-masters (companyId in body).
    const response = await perfFetch('/hr/kpi-masters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateKPIMaster(id: string, data: Partial<KPIMaster>): Promise<KPIMaster> {
    // NestJS: PUT /hr/kpi-masters/:id
    const response = await perfFetch(`/hr/kpi-masters/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async deleteKPIMaster(id: string): Promise<{ success: boolean }> {
    // NestJS: DELETE /hr/kpi-masters/:id
    const response = await perfFetch(`/hr/kpi-masters/${id}`, { method: 'DELETE' });
    return response.json();
  }

  static async getKpiAssignments(options?: {
    kpiId?: string;
    employeeId?: string;
    departmentId?: string;
    status?: string;
  }): Promise<{ data: KPIAssignment[]; total: number }> {
    // NestJS: GET /hr/kpi-assignments?companyId&employeeId&status -> bare KpiAssignment[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.kpiId) params.append('kpiMasterId', options.kpiId);
    if (options?.status) params.append('status', options.status);
    const response = await perfFetch(`/hr/kpi-assignments?${params.toString()}`);
    const rows = await response.json();
    let arr: KPIAssignment[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    // Controller filters by employeeId/kpiMasterId/status; apply remaining FE filters client-side.
    if (options?.departmentId) arr = arr.filter((a) => a.departmentId === options.departmentId);
    return { data: arr, total: arr.length };
  }

  /** Alias used by KPI assignment pages. */
  static async getKPIAssignments(options?: {
    kpiId?: string;
    employeeId?: string;
    departmentId?: string;
    status?: string;
  }): Promise<{ data: KPIAssignment[]; total: number }> {
    return this.getKpiAssignments(options);
  }

  static async createKPIAssignment(data: Partial<KPIAssignment>): Promise<KPIAssignment> {
    return this.assignKPI(data);
  }

  static async deleteKPIAssignment(id: string): Promise<{ success: boolean }> {
    // NestJS: DELETE /hr/kpi-assignments/:id
    const response = await perfFetch(`/hr/kpi-assignments/${id}`, { method: 'DELETE' });
    return response.json();
  }

  static async assignKPI(data: Partial<KPIAssignment>): Promise<KPIAssignment> {
    // NestJS: POST /hr/kpi-assignments (companyId in body).
    const response = await perfFetch('/hr/kpi-assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async trackKPI(assignmentId: string, data: {
    actualValue: number;
    notes?: string;
    evidence?: string[];
  }): Promise<KPITracking> {
    // NestJS kpi-assignments has no /track action route; model it as a PUT update.
    const achievement =
      data.actualValue != null ? data.actualValue : 0;
    const response = await perfFetch(`/hr/kpi-assignments/${assignmentId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentValue: data.actualValue, notes: data.notes }),
    });
    const row = await response.json();
    return {
      id: String(row?.id ?? assignmentId),
      assignmentId,
      trackingDate: new Date().toISOString().split('T')[0],
      actualValue: data.actualValue,
      targetValue: Number(row?.target ?? 0),
      achievement,
      variance: 0,
      notes: data.notes,
      updatedBy: 'current_user',
    } as KPITracking;
  }

  // ========== Performance Improvement Plan ==========

  static async getPIPs(options?: {
    employeeId?: string;
    managerId?: string;
    status?: PIPStatus;
  }): Promise<{ data: PerformanceImprovementPlan[]; total: number }> {
    // NestJS: GET /hr/performance-pips?companyId&employeeId&managerId&status -> bare array.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.managerId) params.append('managerId', options.managerId);
    if (options?.status) params.append('status', options.status);
    const response = await perfFetch(`/hr/performance-pips?${params.toString()}`);
    const rows = await response.json();
    const arr: PerformanceImprovementPlan[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async getPIPById(id: string): Promise<PerformanceImprovementPlan> {
    // NestJS: GET /hr/performance-pips/:id
    const response = await perfFetch(`/hr/performance-pips/${id}`);
    return response.json();
  }

  static async createPIP(data: Partial<PerformanceImprovementPlan>): Promise<PerformanceImprovementPlan> {
    // NestJS: POST /hr/performance-pips (companyId in body).
    const response = await perfFetch('/hr/performance-pips', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updatePIP(id: string, data: Partial<PerformanceImprovementPlan>): Promise<PerformanceImprovementPlan> {
    // NestJS: PUT /hr/performance-pips/:id
    const response = await perfFetch(`/hr/performance-pips/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async transitionPIP(id: string, status: string, reviewNotes?: string): Promise<PerformanceImprovementPlan> {
    // NestJS: POST /hr/performance-pips/:id/transition
    const response = await perfFetch(`/hr/performance-pips/${id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, reviewNotes }),
    });
    return response.json();
  }

  static async updatePIPObjective(pipId: string, objectiveId: string, data: {
    progress: number;
    status: string;
    evidence?: string;
    comments?: string;
  }): Promise<PerformanceImprovementPlan> {
    // NestJS performance-pips has no per-objective route; persist via a PUT that
    // merges the objective progress into the PIP's actionItems payload.
    const response = await perfFetch(`/hr/performance-pips/${pipId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ objectives: [{ id: objectiveId, ...data }] }),
    });
    return response.json();
  }

  static async extendPIP(id: string, newEndDate: string, reason: string): Promise<PerformanceImprovementPlan> {
    // NestJS: POST /hr/performance-pips/:id/transition (status=extended) + PUT endDate.
    await perfFetch(`/hr/performance-pips/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endDate: newEndDate }),
    });
    const response = await perfFetch(`/hr/performance-pips/${id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'extended', reviewNotes: reason }),
    });
    return response.json();
  }

  static async concludePIP(id: string, outcome: 'success' | 'failure', notes: string): Promise<PerformanceImprovementPlan> {
    // NestJS: POST /hr/performance-pips/:id/transition (status passed/failed).
    const response = await perfFetch(`/hr/performance-pips/${id}/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: outcome === 'success' ? 'passed' : 'failed',
        reviewNotes: notes,
      }),
    });
    return response.json();
  }

  // ========== Dashboard & Reports ==========

  static async getDashboard(employeeId?: string): Promise<PerformanceDashboard> {
    // Aggregated client-side from the live goal, review, feedback and KPI records.
    const get = async (path: string) => {
      const r = await perfFetch(path);
      const j = await r.json().catch(() => []);
      return Array.isArray(j) ? j : [];
    };
    const [records, reviews, kpis] = await Promise.all([get('/hr/performance-goals'), get('/hr/performance-reviews'), get('/hr/kpi-assignments')]);
    const mine = (r: any) => !employeeId || r.employeeId === employeeId || r.data?.employeeId === employeeId;
    const goals = records.filter((g: any) => ['my-goal', 'team-goal', 'department-goal', 'set-goal'].includes(g.recordType) && mine(g));
    const today = new Date().toISOString().slice(0, 10);
    const rated = reviews.filter((r: any) => mine(r) && r.finalRating != null);
    const fb = records.filter((g: any) => g.recordType === 'feedback-given');
    return {
      goalsOverview: {
        totalGoals: goals.length,
        completedGoals: goals.filter((g: any) => g.status === 'completed').length,
        inProgressGoals: goals.filter((g: any) => g.status === 'in_progress').length,
        overdueGoals: goals.filter((g: any) => g.status !== 'completed' && g.data?.dueDate && g.data.dueDate < today).length,
        averageProgress: goals.length ? Math.round(goals.reduce((s: number, g: any) => s + Number(g.data?.progress ?? 0), 0) / goals.length) : 0,
      },
      reviewsOverview: {
        totalReviews: reviews.filter(mine).length,
        completedReviews: reviews.filter((r: any) => mine(r) && r.status === 'Completed').length,
        pendingReviews: reviews.filter((r: any) => mine(r) && !['Completed', 'Cancelled'].includes(r.status)).length,
        averageRating: rated.length ? Math.round((rated.reduce((s: number, r: any) => s + Number(r.finalRating), 0) / rated.length) * 100) / 100 : 0,
      },
      feedbackStats: {
        givenCount: fb.filter((f: any) => !employeeId || f.data?.fromEmployeeId === employeeId).length,
        receivedCount: fb.filter((f: any) => !employeeId || f.data?.toEmployeeId === employeeId || f.data?.employeeId === employeeId).length,
        pendingRequests: records.filter((g: any) => g.recordType === 'feedback-request' && g.status === 'pending').length,
      },
      kpiStats: {
        totalKPIs: kpis.filter(mine).length,
        onTrack: kpis.filter((k: any) => mine(k) && ['on_track', 'achieved', 'completed'].includes(k.status)).length,
        atRisk: kpis.filter((k: any) => mine(k) && k.status === 'at_risk').length,
        offTrack: kpis.filter((k: any) => mine(k) && ['off_track', 'missed'].includes(k.status)).length,
      },
      recentActivity: [],
    } as unknown as PerformanceDashboard;
  }

  static async getRatingDistribution(cycleId: string): Promise<RatingDistribution[]> {
    // Computed from the finalised reviews of the cycle.
    const response = await perfFetch(`/hr/performance-reviews?reviewCycleId=${encodeURIComponent(cycleId)}`);
    const rows: any[] = await response.json().catch(() => []);
    const rated = (Array.isArray(rows) ? rows : []).filter((r) => r.finalRating != null);
    const labels: Record<number, string> = { 5: 'Outstanding', 4: 'Exceeds Expectations', 3: 'Meets Expectations', 2: 'Needs Improvement', 1: 'Unsatisfactory' };
    return [5, 4, 3, 2, 1].map((rating) => {
      const count = rated.filter((r) => Math.min(5, Math.max(1, Math.round(Number(r.finalRating)))) === rating).length;
      return { rating, label: labels[rating], count, percentage: rated.length ? Math.round((count / rated.length) * 1000) / 10 : 0 } as RatingDistribution;
    });
  }

  static async getDepartmentPerformance(): Promise<DepartmentPerformance[]> {
    // Aggregated from the finalised reviews, grouped by department.
    const response = await perfFetch('/hr/performance-reviews');
    const rows: any[] = await response.json().catch(() => []);
    const by = new Map<string, any[]>();
    (Array.isArray(rows) ? rows : []).forEach((r) => {
      const d = r.department || 'Unassigned';
      by.set(d, [...(by.get(d) ?? []), r]);
    });
    return Array.from(by.entries()).map(([name, list]) => {
      const rated = list.filter((r) => r.finalRating != null);
      return {
        departmentId: name,
        departmentName: name,
        employeeCount: new Set(list.map((r) => r.employeeId)).size,
        averageRating: rated.length ? Math.round((rated.reduce((s, r) => s + Number(r.finalRating), 0) / rated.length) * 100) / 100 : 0,
        goalsCompletion: list.length ? Math.round((list.filter((r) => r.status === 'Completed').length / list.length) * 100) : 0,
        kpiAchievement: 0,
        ratingDistribution: [],
      };
    });
  }

  static async getPerformanceTrendAnalysis(options?: {
    employeeId?: string;
    departmentId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<{ period: string; averageRating: number; goalsCompletion: number }[]> {
    const params = new URLSearchParams();
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.departmentId) params.append('departmentId', options.departmentId);
    if (options?.fromDate) params.append('fromDate', options.fromDate);
    if (options?.toDate) params.append('toDate', options.toDate);
    // Average final rating per review period (from the reviews themselves).
    const response = await perfFetch('/hr/performance-reviews');
    const rows: any[] = await response.json().catch(() => []);
    const by = new Map<string, any[]>();
    (Array.isArray(rows) ? rows : [])
      .filter((r) => (!options?.employeeId || r.employeeId === options.employeeId) && (!options?.departmentId || r.department === options.departmentId))
      .filter((r) => (!options?.fromDate || String(r.reviewPeriodTo ?? '') >= options.fromDate) && (!options?.toDate || String(r.reviewPeriodTo ?? '') <= options.toDate))
      .forEach((r) => {
        const k = String(r.reviewPeriodTo ?? r.createdAt ?? '').slice(0, 7) || 'unknown';
        by.set(k, [...(by.get(k) ?? []), r]);
      });
    return Array.from(by.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([period, list]) => {
      const rated = list.filter((r) => r.finalRating != null);
      return {
        period,
        averageRating: rated.length ? Math.round((rated.reduce((s, r) => s + Number(r.finalRating), 0) / rated.length) * 100) / 100 : 0,
        goalsCompletion: list.length ? Math.round((list.filter((r) => r.status === 'Completed').length / list.length) * 100) : 0,
      };
    });
  }
}
