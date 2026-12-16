/**
 * Performance Management Service
 * Handles all performance management operations including goals, reviews,
 * feedback, KPIs, PIPs, and performance analytics
 */

const USE_MOCK_DATA = false;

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
 * for the Keycloak JWT cookie, and sends `x-company-id` (mirroring the other HR services).
 */
function perfFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      'x-company-id': COMPANY_ID,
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
// Mock Data
// ============================================================================

const mockGoals: Goal[] = [
  {
    id: '1',
    goalCode: 'GOAL-001',
    title: 'Increase Sales Revenue by 20%',
    description: 'Achieve 20% growth in quarterly sales revenue',
    goalType: GoalType.INDIVIDUAL,
    category: GoalCategory.PERFORMANCE,
    priority: GoalPriority.HIGH,
    status: GoalStatus.IN_PROGRESS,
    employeeId: 'E001',
    employeeName: 'John Doe',
    department: 'Sales',
    targetValue: 20,
    currentValue: 15,
    progress: 75,
    weightage: 30,
    startDate: '2024-01-01',
    dueDate: '2024-12-31',
    keyResults: [
      { id: 'kr1', title: 'Close 50 new deals', targetValue: 50, currentValue: 38, progress: 76, status: 'in_progress' },
      { id: 'kr2', title: 'Upsell to 20 existing clients', targetValue: 20, currentValue: 15, progress: 75, status: 'in_progress' },
    ],
  },
  {
    id: '2',
    goalCode: 'GOAL-002',
    title: 'Complete Leadership Training',
    description: 'Complete the emerging leaders program',
    goalType: GoalType.INDIVIDUAL,
    category: GoalCategory.DEVELOPMENT,
    priority: GoalPriority.MEDIUM,
    status: GoalStatus.ACTIVE,
    employeeId: 'E001',
    employeeName: 'John Doe',
    department: 'Sales',
    progress: 40,
    weightage: 15,
    startDate: '2024-02-01',
    dueDate: '2024-06-30',
    milestones: [
      { id: 'm1', title: 'Module 1 - Self Awareness', dueDate: '2024-02-28', completedDate: '2024-02-25', status: 'completed' },
      { id: 'm2', title: 'Module 2 - Team Leadership', dueDate: '2024-03-31', completedDate: '2024-03-28', status: 'completed' },
      { id: 'm3', title: 'Module 3 - Strategic Thinking', dueDate: '2024-04-30', status: 'in_progress' },
    ],
  },
  {
    id: '3',
    goalCode: 'GOAL-003',
    title: 'Improve Customer Satisfaction Score',
    description: 'Achieve NPS score of 80+',
    goalType: GoalType.TEAM,
    category: GoalCategory.PERFORMANCE,
    priority: GoalPriority.HIGH,
    status: GoalStatus.IN_PROGRESS,
    employeeId: 'E002',
    employeeName: 'Jane Smith',
    department: 'Customer Success',
    targetValue: 80,
    currentValue: 72,
    progress: 90,
    weightage: 25,
    startDate: '2024-01-01',
    dueDate: '2024-12-31',
  },
];

const mockReviewCycles: PerformanceReviewCycle[] = [
  {
    id: '1',
    cycleCode: 'CYCLE-2024-Q4',
    cycleName: 'Q4 2024 Performance Review',
    description: 'Annual performance review cycle for Q4 2024',
    cycleType: 'quarterly',
    status: ReviewCycleStatus.IN_PROGRESS,
    startDate: '2024-10-01',
    endDate: '2024-12-31',
    selfAppraisalStartDate: '2024-11-01',
    selfAppraisalEndDate: '2024-11-15',
    managerReviewStartDate: '2024-11-16',
    managerReviewEndDate: '2024-11-30',
    calibrationStartDate: '2024-12-01',
    calibrationEndDate: '2024-12-15',
    goalsWeightage: 60,
    competenciesWeightage: 40,
    includeGoals: true,
    includePeerReview: true,
    include360Review: false,
    totalReviews: 150,
    completedReviews: 85,
    ratingScale: {
      id: 'rs1',
      name: '5-Point Scale',
      levels: [
        { value: 5, label: 'Exceptional', description: 'Consistently exceeds expectations', color: '#22c55e' },
        { value: 4, label: 'Exceeds Expectations', description: 'Frequently exceeds expectations', color: '#84cc16' },
        { value: 3, label: 'Meets Expectations', description: 'Meets all expectations', color: '#eab308' },
        { value: 2, label: 'Needs Improvement', description: 'Partially meets expectations', color: '#f97316' },
        { value: 1, label: 'Unsatisfactory', description: 'Does not meet expectations', color: '#ef4444' },
      ],
    },
  },
];

const mockReviews: PerformanceReview[] = [
  {
    id: '1',
    reviewCode: 'REV-2024-001',
    cycleId: '1',
    employeeId: 'E001',
    employeeName: 'John Doe',
    employeeCode: 'EMP001',
    department: 'Sales',
    designation: 'Senior Sales Executive',
    managerId: 'M001',
    managerName: 'Robert Wilson',
    status: ReviewStatus.MANAGER_REVIEW_PENDING,
    selfRating: 4,
    selfComments: 'I have achieved most of my targets and exceeded in customer acquisition.',
    selfAppraisalDate: '2024-11-10',
    goalsAchievement: 85,
    competencyScores: [
      { competencyId: 'c1', competencyName: 'Communication', selfRating: 4 },
      { competencyId: 'c2', competencyName: 'Leadership', selfRating: 3 },
      { competencyId: 'c3', competencyName: 'Problem Solving', selfRating: 4 },
    ],
    strengths: ['Customer relationship building', 'Product knowledge', 'Negotiation skills'],
    areasForImprovement: ['Documentation', 'Time management'],
  },
  {
    id: '2',
    reviewCode: 'REV-2024-002',
    cycleId: '1',
    employeeId: 'E002',
    employeeName: 'Jane Smith',
    employeeCode: 'EMP002',
    department: 'Customer Success',
    designation: 'Customer Success Manager',
    managerId: 'M002',
    managerName: 'Sarah Johnson',
    status: ReviewStatus.COMPLETED,
    selfRating: 4,
    managerRating: 4,
    finalRating: 4,
    finalComments: 'Jane has shown excellent performance in customer retention.',
    acknowledgedAt: '2024-11-28',
    goalsAchievement: 92,
  },
];

const mockFeedback: ContinuousFeedback[] = [
  {
    id: '1',
    feedbackCode: 'FB-001',
    fromEmployeeId: 'E003',
    fromEmployeeName: 'Mike Johnson',
    toEmployeeId: 'E001',
    toEmployeeName: 'John Doe',
    feedbackType: FeedbackType.PRAISE,
    visibility: FeedbackVisibility.PUBLIC,
    subject: 'Great presentation skills',
    content: 'Your presentation at the client meeting was excellent. You handled all the tough questions with confidence.',
    tags: ['presentation', 'client-meeting'],
    createdAt: '2024-11-05T10:30:00Z',
    isAnonymous: false,
    reactions: [{ employeeId: 'E004', reactionType: '👏', createdAt: '2024-11-05T11:00:00Z' }],
  },
  {
    id: '2',
    feedbackCode: 'FB-002',
    fromEmployeeId: 'E001',
    fromEmployeeName: 'John Doe',
    toEmployeeId: 'E002',
    toEmployeeName: 'Jane Smith',
    feedbackType: FeedbackType.RECOGNITION,
    visibility: FeedbackVisibility.PUBLIC,
    subject: 'Outstanding customer handling',
    content: 'Thank you for going above and beyond to help the customer resolve their issue. Your patience was admirable.',
    tags: ['customer-service', 'teamwork'],
    createdAt: '2024-11-03T14:20:00Z',
    isAnonymous: false,
  },
];

const mockRecognitions: Recognition[] = [
  {
    id: '1',
    recognitionCode: 'REC-001',
    fromEmployeeId: 'M001',
    fromEmployeeName: 'Robert Wilson',
    toEmployeeId: 'E001',
    toEmployeeName: 'John Doe',
    recognitionType: 'spot_award',
    category: 'Sales Excellence',
    title: 'Top Performer of the Month',
    message: 'Congratulations on closing the biggest deal of the quarter! Your dedication and hard work truly paid off.',
    badges: ['star_performer', 'deal_closer'],
    points: 500,
    visibility: 'public',
    createdAt: '2024-11-01T09:00:00Z',
    likes: 25,
    likedBy: ['E002', 'E003', 'E004'],
  },
];

const mockKPIs: KPIMaster[] = [
  { id: '1', kpiCode: 'KPI-001', kpiName: 'Sales Revenue', description: 'Monthly sales revenue target', category: 'Sales', kpiType: KPIType.QUANTITATIVE, measurementUnit: KPIMeasurement.CURRENCY, targetType: 'monthly', defaultTarget: 1000000, frequency: 'monthly', applicableTo: 'department', department: 'Sales', isActive: true, weightage: 30 },
  { id: '2', kpiCode: 'KPI-002', kpiName: 'Customer Satisfaction', description: 'NPS Score', category: 'Service', kpiType: KPIType.QUANTITATIVE, measurementUnit: KPIMeasurement.NUMBER, targetType: 'quarterly', defaultTarget: 80, frequency: 'quarterly', applicableTo: 'department', department: 'Customer Success', isActive: true, weightage: 25 },
  { id: '3', kpiCode: 'KPI-003', kpiName: 'Code Quality', description: 'Code review pass rate', category: 'Engineering', kpiType: KPIType.QUANTITATIVE, measurementUnit: KPIMeasurement.PERCENTAGE, targetType: 'monthly', defaultTarget: 95, frequency: 'monthly', applicableTo: 'team', isActive: true, weightage: 20 },
];

const mockKPIAssignments: KPIAssignment[] = [
  { id: '1', assignmentCode: 'KPIA-001', kpiId: '1', kpi: mockKPIs[0], employeeId: 'E001', employeeName: 'John Doe', targetValue: 1000000, currentValue: 850000, achievement: 85, variance: -15, periodStart: '2024-11-01', periodEnd: '2024-11-30', status: 'at_risk', lastUpdated: '2024-11-10' },
  { id: '2', assignmentCode: 'KPIA-002', kpiId: '2', departmentId: 'D002', departmentName: 'Customer Success', targetValue: 80, currentValue: 82, achievement: 102.5, variance: 2.5, periodStart: '2024-10-01', periodEnd: '2024-12-31', status: 'on_track', lastUpdated: '2024-11-08' },
];

const mockPIPs: PerformanceImprovementPlan[] = [
  {
    id: '1',
    pipCode: 'PIP-2024-001',
    employeeId: 'E005',
    employeeName: 'Alex Turner',
    employeeCode: 'EMP005',
    department: 'Engineering',
    designation: 'Software Developer',
    managerId: 'M003',
    managerName: 'David Chen',
    hrPartnerId: 'HR001',
    hrPartnerName: 'Emily HR',
    status: PIPStatus.ACTIVE,
    reason: 'Consistent underperformance in code quality and missed deadlines',
    areasOfImprovement: ['Code quality', 'Time management', 'Communication'],
    objectives: [
      { id: 'obj1', objective: 'Achieve 90% code review pass rate', targetDate: '2024-12-15', status: 'in_progress', progress: 65 },
      { id: 'obj2', objective: 'Complete all assigned tasks within deadlines', targetDate: '2024-12-31', status: 'in_progress', progress: 70 },
      { id: 'obj3', objective: 'Provide daily status updates', targetDate: '2024-12-31', status: 'on_track', progress: 85 },
    ],
    supportProvided: 'Weekly 1:1 meetings with manager, code review mentorship, time management training',
    startDate: '2024-10-15',
    originalEndDate: '2024-12-31',
    currentEndDate: '2024-12-31',
    extensionCount: 0,
  },
];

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
    if (USE_MOCK_DATA) {
      let filtered = [...mockGoals];
      if (options?.employeeId) filtered = filtered.filter(g => g.employeeId === options.employeeId);
      if (options?.goalType) filtered = filtered.filter(g => g.goalType === options.goalType);
      if (options?.status) filtered = filtered.filter(g => g.status === options.status);
      if (options?.category) filtered = filtered.filter(g => g.category === options.category);
      return { data: filtered, total: filtered.length };
    }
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
    if (USE_MOCK_DATA) {
      const goal = mockGoals.find(g => g.id === id);
      if (!goal) throw new Error('Goal not found');
      return goal;
    }
    // NestJS: GET /hr/performance-goals/:id
    const response = await perfFetch(`/hr/performance-goals/${id}`);
    return response.json();
  }

  static async createGoal(data: Partial<Goal>): Promise<Goal> {
    if (USE_MOCK_DATA) {
      const newGoal: Goal = {
        id: String(mockGoals.length + 1),
        goalCode: `GOAL-${String(mockGoals.length + 1).padStart(3, '0')}`,
        title: data.title || 'New Goal',
        goalType: data.goalType || GoalType.INDIVIDUAL,
        category: data.category || GoalCategory.PERFORMANCE,
        priority: data.priority || GoalPriority.MEDIUM,
        status: GoalStatus.DRAFT,
        employeeId: data.employeeId || 'E001',
        progress: 0,
        weightage: data.weightage || 10,
        startDate: data.startDate || new Date().toISOString().split('T')[0],
        dueDate: data.dueDate || new Date().toISOString().split('T')[0],
        ...data,
      } as Goal;
      mockGoals.push(newGoal);
      return newGoal;
    }
    // NestJS: POST /hr/performance-goals (companyId + recordType in body).
    const response = await perfFetch('/hr/performance-goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, recordType: 'my-goal', ...data }),
    });
    return response.json();
  }

  static async updateGoal(id: string, data: Partial<Goal>): Promise<Goal> {
    if (USE_MOCK_DATA) {
      const index = mockGoals.findIndex(g => g.id === id);
      if (index !== -1) {
        mockGoals[index] = { ...mockGoals[index], ...data };
        return mockGoals[index];
      }
      throw new Error('Goal not found');
    }
    // NestJS: PUT /hr/performance-goals/:id
    const response = await perfFetch(`/hr/performance-goals/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async updateGoalProgress(id: string, progress: number, notes?: string): Promise<Goal> {
    if (USE_MOCK_DATA) {
      const goal = mockGoals.find(g => g.id === id);
      if (goal) {
        goal.progress = progress;
        goal.currentValue = goal.targetValue ? (goal.targetValue * progress) / 100 : undefined;
      }
      return goal!;
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockReviewCycles];
      if (options?.status) filtered = filtered.filter(c => c.status === options.status);
      return filtered;
    }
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
    if (USE_MOCK_DATA) {
      const cycle = mockReviewCycles.find(c => c.id === id);
      if (!cycle) throw new Error('Review cycle not found');
      return cycle;
    }
    // NestJS: GET /hr/review-cycles/:id
    const response = await perfFetch(`/hr/review-cycles/${id}`);
    return response.json();
  }

  static async createReviewCycle(data: Partial<PerformanceReviewCycle>): Promise<PerformanceReviewCycle> {
    if (USE_MOCK_DATA) {
      const newCycle: PerformanceReviewCycle = {
        id: String(mockReviewCycles.length + 1),
        cycleCode: `CYCLE-${new Date().getFullYear()}-Q${Math.ceil((new Date().getMonth() + 1) / 3)}`,
        cycleName: data.cycleName || 'New Review Cycle',
        cycleType: data.cycleType || 'quarterly',
        status: ReviewCycleStatus.DRAFT,
        startDate: data.startDate || new Date().toISOString().split('T')[0],
        endDate: data.endDate || new Date().toISOString().split('T')[0],
        goalsWeightage: data.goalsWeightage || 60,
        competenciesWeightage: data.competenciesWeightage || 40,
        includeGoals: data.includeGoals ?? true,
        includePeerReview: data.includePeerReview ?? false,
        include360Review: data.include360Review ?? false,
        ...data,
      } as PerformanceReviewCycle;
      mockReviewCycles.push(newCycle);
      return newCycle;
    }
    // NestJS: POST /hr/review-cycles (companyId in body).
    const response = await perfFetch('/hr/review-cycles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateReviewCycle(id: string, data: Partial<PerformanceReviewCycle>): Promise<PerformanceReviewCycle> {
    if (USE_MOCK_DATA) {
      const index = mockReviewCycles.findIndex(c => c.id === id);
      if (index !== -1) {
        mockReviewCycles[index] = { ...mockReviewCycles[index], ...data };
        return mockReviewCycles[index];
      }
      throw new Error('Review cycle not found');
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockReviews];
      if (options?.cycleId) filtered = filtered.filter(r => r.cycleId === options.cycleId);
      if (options?.employeeId) filtered = filtered.filter(r => r.employeeId === options.employeeId);
      if (options?.status) filtered = filtered.filter(r => r.status === options.status);
      return { data: filtered, total: filtered.length };
    }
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
    if (USE_MOCK_DATA) {
      const review = mockReviews.find(r => r.id === id);
      if (!review) throw new Error('Review not found');
      return review;
    }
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
    if (USE_MOCK_DATA) {
      const review = mockReviews.find(r => r.id === id);
      if (review) {
        review.selfRating = data.selfRating;
        review.selfComments = data.selfComments;
        review.selfAppraisalDate = new Date().toISOString().split('T')[0];
        review.status = ReviewStatus.SELF_APPRAISAL_SUBMITTED;
        if (data.competencyScores) review.competencyScores = data.competencyScores;
        if (data.strengths) review.strengths = data.strengths;
        if (data.areasForImprovement) review.areasForImprovement = data.areasForImprovement;
      }
      return review!;
    }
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
    if (USE_MOCK_DATA) {
      const review = mockReviews.find(r => r.id === id);
      if (review) {
        review.managerRating = data.managerRating;
        review.managerComments = data.managerComments;
        review.managerReviewDate = new Date().toISOString().split('T')[0];
        review.status = ReviewStatus.MANAGER_REVIEW_SUBMITTED;
      }
      return review!;
    }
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
    if (USE_MOCK_DATA) {
      const review = mockReviews.find(r => r.id === id);
      if (review) {
        review.finalRating = data.finalRating;
        review.finalComments = data.finalComments;
        review.developmentPlan = data.developmentPlan;
        review.status = ReviewStatus.COMPLETED;
        review.finalizedAt = new Date().toISOString();
      }
      return review!;
    }
    const response = await perfAction(`/hr/performance/reviews/${id}/finalize`, {
      calibratedRating: data.finalRating,
      notes: [data.finalComments, data.developmentPlan].filter(Boolean).join('\n') || undefined,
    });
    return response.json();
  }

  static async acknowledgeReview(id: string, comments?: string): Promise<PerformanceReview> {
    if (USE_MOCK_DATA) {
      const review = mockReviews.find(r => r.id === id);
      if (review) {
        review.status = ReviewStatus.ACKNOWLEDGED;
        review.acknowledgedAt = new Date().toISOString();
        review.acknowledgmentComments = comments;
      }
      return review!;
    }
    const response = await perfAction(`/hr/performance/reviews/${id}/acknowledge`, { remarks: comments });
    return response.json();
  }

  // ========== Review Meetings ==========

  static async getReviewMeetings(options?: {
    reviewId?: string;
    employeeId?: string;
    status?: string;
  }): Promise<ReviewMeeting[]> {
    if (USE_MOCK_DATA) {
      return [];
    }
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
    if (USE_MOCK_DATA) {
      return {
        id: '1',
        reviewId: data.reviewId || '1',
        meetingType: data.meetingType || 'review_discussion',
        scheduledDate: data.scheduledDate || new Date().toISOString().split('T')[0],
        status: 'scheduled',
        ...data,
      } as ReviewMeeting;
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockFeedback];
      if (options?.toEmployeeId) filtered = filtered.filter(f => f.toEmployeeId === options.toEmployeeId);
      if (options?.fromEmployeeId) filtered = filtered.filter(f => f.fromEmployeeId === options.fromEmployeeId);
      if (options?.feedbackType) filtered = filtered.filter(f => f.feedbackType === options.feedbackType);
      return { data: filtered, total: filtered.length };
    }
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
    if (USE_MOCK_DATA) {
      const newFeedback: ContinuousFeedback = {
        id: String(mockFeedback.length + 1),
        feedbackCode: `FB-${String(mockFeedback.length + 1).padStart(3, '0')}`,
        fromEmployeeId: data.fromEmployeeId || 'E001',
        fromEmployeeName: data.fromEmployeeName || 'Employee',
        toEmployeeId: data.toEmployeeId || 'E002',
        toEmployeeName: data.toEmployeeName || 'Recipient',
        feedbackType: data.feedbackType || FeedbackType.PRAISE,
        visibility: data.visibility || FeedbackVisibility.PUBLIC,
        subject: data.subject || 'Feedback',
        content: data.content || '',
        createdAt: new Date().toISOString(),
        isAnonymous: data.isAnonymous ?? false,
        ...data,
      } as ContinuousFeedback;
      mockFeedback.push(newFeedback);
      return newFeedback;
    }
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
    if (USE_MOCK_DATA) {
      return [];
    }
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
    if (USE_MOCK_DATA) {
      return {
        id: '1',
        requestCode: 'FBR-001',
        requesterId: data.requesterId || 'E001',
        requesterName: 'Requester',
        respondentId: data.respondentId || 'E002',
        respondentName: 'Respondent',
        requestType: data.requestType || 'general',
        status: 'pending',
        requestedAt: new Date().toISOString(),
        ...data,
      } as FeedbackRequest;
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockRecognitions];
      if (options?.toEmployeeId) filtered = filtered.filter(r => r.toEmployeeId === options.toEmployeeId);
      if (options?.fromEmployeeId) filtered = filtered.filter(r => r.fromEmployeeId === options.fromEmployeeId);
      return { data: filtered, total: filtered.length };
    }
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
    if (USE_MOCK_DATA) {
      const newRecognition: Recognition = {
        id: String(mockRecognitions.length + 1),
        recognitionCode: `REC-${String(mockRecognitions.length + 1).padStart(3, '0')}`,
        fromEmployeeId: data.fromEmployeeId || 'E001',
        fromEmployeeName: data.fromEmployeeName || 'Sender',
        toEmployeeId: data.toEmployeeId || 'E002',
        toEmployeeName: data.toEmployeeName || 'Recipient',
        recognitionType: data.recognitionType || 'spot_award',
        title: data.title || 'Recognition',
        message: data.message || '',
        visibility: data.visibility || 'public',
        createdAt: new Date().toISOString(),
        likes: 0,
        ...data,
      } as Recognition;
      mockRecognitions.push(newRecognition);
      return newRecognition;
    }
    // NestJS: POST /hr/recognitions (companyId in body).
    const response = await perfFetch('/hr/recognitions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async likeRecognition(id: string, employeeId: string): Promise<Recognition> {
    if (USE_MOCK_DATA) {
      const recognition = mockRecognitions.find(r => r.id === id);
      if (recognition) {
        recognition.likes = (recognition.likes || 0) + 1;
        if (!recognition.likedBy) recognition.likedBy = [];
        recognition.likedBy.push(employeeId);
      }
      return recognition!;
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockKPIs];
      if (options?.category) filtered = filtered.filter(k => k.category === options.category);
      if (options?.kpiType) filtered = filtered.filter(k => k.kpiType === options.kpiType);
      if (options?.isActive !== undefined) filtered = filtered.filter(k => k.isActive === options.isActive);
      return filtered;
    }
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
    if (USE_MOCK_DATA) {
      const newKPI: KPIMaster = {
        id: String(mockKPIs.length + 1),
        kpiCode: `KPI-${String(mockKPIs.length + 1).padStart(3, '0')}`,
        kpiName: data.kpiName || 'New KPI',
        category: data.category || 'General',
        kpiType: data.kpiType || KPIType.QUANTITATIVE,
        measurementUnit: data.measurementUnit || KPIMeasurement.NUMBER,
        targetType: data.targetType || 'monthly',
        frequency: data.frequency || 'monthly',
        applicableTo: data.applicableTo || 'individual',
        isActive: true,
        ...data,
      } as KPIMaster;
      mockKPIs.push(newKPI);
      return newKPI;
    }
    // NestJS: POST /hr/kpi-masters (companyId in body).
    const response = await perfFetch('/hr/kpi-masters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateKPIMaster(id: string, data: Partial<KPIMaster>): Promise<KPIMaster> {
    if (USE_MOCK_DATA) {
      const index = mockKPIs.findIndex(k => k.id === id);
      if (index !== -1) {
        mockKPIs[index] = { ...mockKPIs[index], ...data };
        return mockKPIs[index];
      }
      throw new Error('KPI not found');
    }
    // NestJS: PUT /hr/kpi-masters/:id
    const response = await perfFetch(`/hr/kpi-masters/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async deleteKPIMaster(id: string): Promise<{ success: boolean }> {
    if (USE_MOCK_DATA) {
      const index = mockKPIs.findIndex(k => k.id === id);
      if (index !== -1) mockKPIs.splice(index, 1);
      return { success: true };
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockKPIAssignments];
      if (options?.kpiId) filtered = filtered.filter(a => a.kpiId === options.kpiId);
      if (options?.employeeId) filtered = filtered.filter(a => a.employeeId === options.employeeId);
      if (options?.departmentId) filtered = filtered.filter(a => a.departmentId === options.departmentId);
      return { data: filtered, total: filtered.length };
    }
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
    if (USE_MOCK_DATA) {
      const index = mockKPIAssignments.findIndex(a => a.id === id);
      if (index !== -1) mockKPIAssignments.splice(index, 1);
      return { success: true };
    }
    // NestJS: DELETE /hr/kpi-assignments/:id
    const response = await perfFetch(`/hr/kpi-assignments/${id}`, { method: 'DELETE' });
    return response.json();
  }

  static async assignKPI(data: Partial<KPIAssignment>): Promise<KPIAssignment> {
    if (USE_MOCK_DATA) {
      const newAssignment: KPIAssignment = {
        id: String(mockKPIAssignments.length + 1),
        assignmentCode: `KPIA-${String(mockKPIAssignments.length + 1).padStart(3, '0')}`,
        kpiId: data.kpiId || '1',
        targetValue: data.targetValue || 100,
        currentValue: 0,
        achievement: 0,
        variance: -100,
        periodStart: data.periodStart || new Date().toISOString().split('T')[0],
        periodEnd: data.periodEnd || new Date().toISOString().split('T')[0],
        status: 'not_started',
        ...data,
      } as KPIAssignment;
      mockKPIAssignments.push(newAssignment);
      return newAssignment;
    }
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
    if (USE_MOCK_DATA) {
      const assignment = mockKPIAssignments.find(a => a.id === assignmentId);
      if (assignment) {
        assignment.currentValue = data.actualValue;
        assignment.achievement = (data.actualValue / assignment.targetValue) * 100;
        assignment.variance = data.actualValue - assignment.targetValue;
        assignment.lastUpdated = new Date().toISOString().split('T')[0];
      }
      return {
        id: '1',
        assignmentId,
        trackingDate: new Date().toISOString().split('T')[0],
        actualValue: data.actualValue,
        targetValue: assignment?.targetValue || 100,
        achievement: assignment?.achievement || 0,
        variance: assignment?.variance || 0,
        notes: data.notes,
        updatedBy: 'current_user',
      };
    }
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
    if (USE_MOCK_DATA) {
      let filtered = [...mockPIPs];
      if (options?.employeeId) filtered = filtered.filter(p => p.employeeId === options.employeeId);
      if (options?.managerId) filtered = filtered.filter(p => p.managerId === options.managerId);
      if (options?.status) filtered = filtered.filter(p => p.status === options.status);
      return { data: filtered, total: filtered.length };
    }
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
    if (USE_MOCK_DATA) {
      const pip = mockPIPs.find(p => p.id === id);
      if (!pip) throw new Error('PIP not found');
      return pip;
    }
    // NestJS: GET /hr/performance-pips/:id
    const response = await perfFetch(`/hr/performance-pips/${id}`);
    return response.json();
  }

  static async createPIP(data: Partial<PerformanceImprovementPlan>): Promise<PerformanceImprovementPlan> {
    if (USE_MOCK_DATA) {
      const newPIP: PerformanceImprovementPlan = {
        id: String(mockPIPs.length + 1),
        pipCode: `PIP-${new Date().getFullYear()}-${String(mockPIPs.length + 1).padStart(3, '0')}`,
        employeeId: data.employeeId || 'E001',
        employeeName: data.employeeName || 'Employee',
        employeeCode: data.employeeCode || 'EMP001',
        managerId: data.managerId || 'M001',
        managerName: data.managerName || 'Manager',
        status: PIPStatus.DRAFT,
        reason: data.reason || 'Performance concerns',
        areasOfImprovement: data.areasOfImprovement || [],
        objectives: data.objectives || [],
        startDate: data.startDate || new Date().toISOString().split('T')[0],
        originalEndDate: data.originalEndDate || new Date().toISOString().split('T')[0],
        currentEndDate: data.originalEndDate || new Date().toISOString().split('T')[0],
        extensionCount: 0,
        ...data,
      } as PerformanceImprovementPlan;
      mockPIPs.push(newPIP);
      return newPIP;
    }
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
    if (USE_MOCK_DATA) {
      const pip = mockPIPs.find(p => p.id === pipId);
      if (pip) {
        const objective = pip.objectives.find(o => o.id === objectiveId);
        if (objective) {
          objective.progress = data.progress;
          objective.status = data.status;
          objective.evidence = data.evidence;
          objective.managerComments = data.comments;
        }
      }
      return pip!;
    }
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
    if (USE_MOCK_DATA) {
      const pip = mockPIPs.find(p => p.id === id);
      if (pip) {
        pip.currentEndDate = newEndDate;
        pip.extensionCount += 1;
        pip.status = PIPStatus.EXTENDED;
      }
      return pip!;
    }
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
    if (USE_MOCK_DATA) {
      const pip = mockPIPs.find(p => p.id === id);
      if (pip) {
        pip.status = outcome === 'success' ? PIPStatus.COMPLETED_SUCCESS : PIPStatus.COMPLETED_FAILURE;
        pip.outcome = outcome;
        pip.outcomeDate = new Date().toISOString().split('T')[0];
        pip.outcomeNotes = notes;
      }
      return pip!;
    }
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
    if (USE_MOCK_DATA) {
      return {
        goalsOverview: {
          totalGoals: mockGoals.length,
          completedGoals: mockGoals.filter(g => g.status === GoalStatus.COMPLETED).length,
          inProgressGoals: mockGoals.filter(g => g.status === GoalStatus.IN_PROGRESS).length,
          overdueGoals: 1,
          averageProgress: mockGoals.reduce((sum, g) => sum + g.progress, 0) / mockGoals.length,
        },
        reviewsOverview: {
          totalReviews: mockReviews.length,
          completedReviews: mockReviews.filter(r => r.status === ReviewStatus.COMPLETED || r.status === ReviewStatus.ACKNOWLEDGED).length,
          pendingReviews: mockReviews.filter(r => r.status !== ReviewStatus.COMPLETED && r.status !== ReviewStatus.ACKNOWLEDGED).length,
          averageRating: 4.0,
        },
        feedbackStats: {
          givenCount: 5,
          receivedCount: 8,
          pendingRequests: 2,
        },
        kpiStats: {
          totalKPIs: mockKPIAssignments.length,
          onTrack: 1,
          atRisk: 1,
          offTrack: 0,
        },
        recentActivity: [
          { id: '1', type: 'goal_progress', title: 'Goal progress updated', description: 'Sales Revenue goal progress updated to 75%', timestamp: '2024-11-10T10:00:00Z' },
          { id: '2', type: 'feedback_received', title: 'New feedback received', description: 'Received positive feedback from Mike Johnson', timestamp: '2024-11-05T10:30:00Z' },
          { id: '3', type: 'review_submitted', title: 'Self appraisal submitted', description: 'Q4 2024 self appraisal submitted', timestamp: '2024-11-10T14:00:00Z' },
        ],
      };
    }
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
    if (USE_MOCK_DATA) {
      return [
        { rating: 5, label: 'Exceptional', count: 10, percentage: 6.7 },
        { rating: 4, label: 'Exceeds Expectations', count: 45, percentage: 30 },
        { rating: 3, label: 'Meets Expectations', count: 75, percentage: 50 },
        { rating: 2, label: 'Needs Improvement', count: 15, percentage: 10 },
        { rating: 1, label: 'Unsatisfactory', count: 5, percentage: 3.3 },
      ];
    }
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
    if (USE_MOCK_DATA) {
      return [
        { departmentId: 'D001', departmentName: 'Sales', employeeCount: 25, averageRating: 3.8, goalsCompletion: 82, kpiAchievement: 95, ratingDistribution: [] },
        { departmentId: 'D002', departmentName: 'Engineering', employeeCount: 40, averageRating: 3.5, goalsCompletion: 75, kpiAchievement: 88, ratingDistribution: [] },
        { departmentId: 'D003', departmentName: 'Customer Success', employeeCount: 15, averageRating: 4.1, goalsCompletion: 90, kpiAchievement: 102, ratingDistribution: [] },
        { departmentId: 'D004', departmentName: 'HR', employeeCount: 8, averageRating: 3.9, goalsCompletion: 85, kpiAchievement: 96, ratingDistribution: [] },
      ];
    }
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
    if (USE_MOCK_DATA) {
      return [
        { period: 'Q1 2024', averageRating: 3.6, goalsCompletion: 78 },
        { period: 'Q2 2024', averageRating: 3.7, goalsCompletion: 82 },
        { period: 'Q3 2024', averageRating: 3.8, goalsCompletion: 85 },
        { period: 'Q4 2024', averageRating: 3.9, goalsCompletion: 88 },
      ];
    }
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
