/**
 * Training & Development Service
 * Handles all training and development operations including programs, enrollment,
 * skill development, e-learning, budget, and training reports
 */

/**
 * NestJS domain backend base URL (OptiForge HR module). Training & development calls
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
function trainFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init.headers ?? {}),
    },
  });
}

// ============================================================================
// Enums
// ============================================================================

export enum TrainingProgramStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  ARCHIVED = 'archived',
}

export enum TrainingType {
  CLASSROOM = 'classroom',
  VIRTUAL = 'virtual',
  E_LEARNING = 'e_learning',
  ON_THE_JOB = 'on_the_job',
  WORKSHOP = 'workshop',
  SEMINAR = 'seminar',
  CERTIFICATION = 'certification',
  EXTERNAL = 'external',
}

export enum TrainingCategory {
  TECHNICAL = 'technical',
  SOFT_SKILLS = 'soft_skills',
  LEADERSHIP = 'leadership',
  COMPLIANCE = 'compliance',
  PRODUCT = 'product',
  ONBOARDING = 'onboarding',
  SAFETY = 'safety',
  PROFESSIONAL = 'professional',
}

export enum EnrollmentStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ENROLLED = 'enrolled',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
  WAITLISTED = 'waitlisted',
}

export enum AttendanceStatus {
  PRESENT = 'present',
  ABSENT = 'absent',
  PARTIAL = 'partial',
  EXCUSED = 'excused',
}

export enum CourseProgressStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

export enum AssessmentType {
  PRE_ASSESSMENT = 'pre_assessment',
  POST_ASSESSMENT = 'post_assessment',
  QUIZ = 'quiz',
  EXAM = 'exam',
  PRACTICAL = 'practical',
}

export enum CertificationStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  PENDING_RENEWAL = 'pending_renewal',
  REVOKED = 'revoked',
}

export enum BudgetStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  ACTIVE = 'active',
  EXHAUSTED = 'exhausted',
  CLOSED = 'closed',
}

// ============================================================================
// Interfaces
// ============================================================================

export interface TrainingProgram {
  id: string;
  programCode: string;
  programName: string;
  description?: string;
  category: TrainingCategory;
  trainingType: TrainingType;
  status: TrainingProgramStatus;
  objectives?: string[];
  targetAudience?: string;
  prerequisites?: string[];
  syllabus?: SyllabusItem[];
  durationHours: number;
  durationDays?: number;
  maxParticipants?: number;
  minParticipants?: number;
  instructorName?: string;
  instructorId?: string;
  externalVendor?: string;
  location?: string;
  trainingMaterials?: string[];
  certificationProvided: boolean;
  certificationName?: string;
  certificationValidityMonths?: number;
  cost?: number;
  costPerParticipant?: number;
  isExternal: boolean;
  isMandatory: boolean;
  applicableDepartments?: string[];
  applicableDesignations?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SyllabusItem {
  id: string;
  title: string;
  description?: string;
  durationMinutes: number;
  order: number;
  topics?: string[];
}

export interface TrainingSchedule {
  id: string;
  scheduleCode: string;
  programId: string;
  program?: TrainingProgram;
  batchName: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  sessions?: TrainingSession[];
  location?: string;
  meetingLink?: string;
  instructorId?: string;
  instructorName?: string;
  maxParticipants: number;
  enrolledCount: number;
  availableSeats: number;
  waitlistCount: number;
  status: string;
  registrationDeadline?: string;
  remarks?: string;
}

export interface TrainingSession {
  id: string;
  sessionNumber: number;
  date: string;
  startTime: string;
  endTime: string;
  topic?: string;
  location?: string;
  meetingLink?: string;
  status: string;
}

export interface TrainingEnrollment {
  id: string;
  enrollmentCode: string;
  scheduleId: string;
  schedule?: TrainingSchedule;
  programId: string;
  program?: TrainingProgram;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  designation?: string;
  status: EnrollmentStatus;
  enrollmentDate: string;
  approvedBy?: string;
  approvedDate?: string;
  rejectionReason?: string;
  completionDate?: string;
  completionStatus?: string;
  score?: number;
  grade?: string;
  certificateIssued: boolean;
  certificateNumber?: string;
  certificateIssuedDate?: string;
  feedback?: string;
  attendancePercentage?: number;
}

export interface TrainingAttendance {
  id: string;
  enrollmentId: string;
  enrollment?: TrainingEnrollment;
  sessionId: string;
  session?: TrainingSession;
  employeeId: string;
  employeeName: string;
  date: string;
  status: AttendanceStatus;
  checkInTime?: string;
  checkOutTime?: string;
  durationMinutes?: number;
  remarks?: string;
  markedBy?: string;
}

export interface TrainingWaitlist {
  id: string;
  scheduleId: string;
  schedule?: TrainingSchedule;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  position: number;
  addedDate: string;
  notificationSent: boolean;
  status: string;
  expiresAt?: string;
}

export interface SkillMatrix {
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  skills: EmployeeSkill[];
  overallProficiency: number;
  lastAssessmentDate?: string;
}

export interface EmployeeSkill {
  skillId: string;
  skillName: string;
  category: string;
  currentLevel: number;
  requiredLevel: number;
  gap: number;
  lastAssessed?: string;
  certifications?: string[];
}

export interface SkillAssessment {
  id: string;
  assessmentCode: string;
  employeeId: string;
  employeeName: string;
  assessorId?: string;
  assessorName?: string;
  assessmentType: string;
  assessmentDate: string;
  skills: SkillAssessmentItem[];
  overallScore: number;
  strengths?: string[];
  developmentAreas?: string[];
  recommendations?: string[];
  status: string;
}

export interface SkillAssessmentItem {
  skillId: string;
  skillName: string;
  selfRating?: number;
  assessorRating?: number;
  finalRating: number;
  evidence?: string;
  comments?: string;
}

export interface SkillGapAnalysis {
  employeeId: string;
  employeeName: string;
  department: string;
  designation: string;
  gaps: SkillGap[];
  totalGapScore: number;
  recommendedTrainings: RecommendedTraining[];
}

export interface SkillGap {
  skillId: string;
  skillName: string;
  category: string;
  currentLevel: number;
  requiredLevel: number;
  gapScore: number;
  priority: string;
}

export interface RecommendedTraining {
  programId: string;
  programName: string;
  relevantSkills: string[];
  matchScore: number;
  nextSchedule?: string;
}

export interface CertificationTracking {
  id: string;
  certificationCode: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  certificationName: string;
  issuingAuthority: string;
  certificationNumber?: string;
  issueDate: string;
  expiryDate?: string;
  status: CertificationStatus;
  renewalReminderDays?: number;
  verificationUrl?: string;
  documentPath?: string;
  cost?: number;
  paidBy?: string;
  trainingProgramId?: string;
  trainingProgram?: TrainingProgram;
  renewalHistory?: CertificationRenewal[];
}

export interface CertificationRenewal {
  id: string;
  renewalDate: string;
  newExpiryDate: string;
  cost?: number;
  remarks?: string;
}

export interface TrainingFeedback {
  id: string;
  enrollmentId: string;
  enrollment?: TrainingEnrollment;
  scheduleId: string;
  programId: string;
  employeeId: string;
  employeeName?: string;
  isAnonymous: boolean;
  overallRating: number;
  contentRating: number;
  instructorRating: number;
  facilitiesRating?: number;
  relevanceRating: number;
  paceRating: number;
  materialsRating?: number;
  strengths?: string;
  improvements?: string;
  additionalComments?: string;
  wouldRecommend: boolean;
  submittedAt: string;
}

export interface TrainingAssessment {
  id: string;
  assessmentCode: string;
  programId: string;
  program?: TrainingProgram;
  scheduleId?: string;
  assessmentName: string;
  assessmentType: AssessmentType;
  description?: string;
  instructions?: string;
  totalMarks: number;
  passingMarks: number;
  durationMinutes: number;
  questions?: AssessmentQuestion[];
  questionCount: number;
  isRandomized: boolean;
  attemptsAllowed: number;
  isActive: boolean;
}

export interface AssessmentQuestion {
  id: string;
  questionNumber: number;
  questionText: string;
  questionType: string;
  options?: string[];
  correctAnswer?: string;
  marks: number;
  explanation?: string;
}

export interface TrainingAssessmentAttempt {
  id: string;
  assessmentId: string;
  assessment?: TrainingAssessment;
  enrollmentId: string;
  employeeId: string;
  employeeName: string;
  attemptNumber: number;
  startTime: string;
  endTime?: string;
  status: string;
  answers?: AssessmentAnswer[];
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  isPassed: boolean;
  feedback?: string;
}

export interface AssessmentAnswer {
  questionId?: string;
  /** Position of the question when it has no id. */
  index?: number;
  answer: string;
  isCorrect?: boolean;
  marksObtained?: number;
}

export interface ELearningCourse {
  id: string;
  courseCode: string;
  courseName: string;
  description?: string;
  category: TrainingCategory;
  thumbnail?: string;
  instructorName?: string;
  durationHours: number;
  modules: CourseModule[];
  totalModules: number;
  totalLessons: number;
  level: string;
  prerequisites?: string[];
  skills?: string[];
  enrollmentCount: number;
  averageRating: number;
  ratingCount: number;
  certificationProvided: boolean;
  certificationName?: string;
  isPublished: boolean;
  isFree: boolean;
  price?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CourseModule {
  id: string;
  moduleNumber: number;
  title: string;
  description?: string;
  durationMinutes: number;
  lessons: CourseLesson[];
  isLocked: boolean;
}

export interface CourseLesson {
  id: string;
  lessonNumber: number;
  title: string;
  type: string;
  content?: string;
  videoUrl?: string;
  documentUrl?: string;
  durationMinutes: number;
  isPreview: boolean;
}

export interface CourseProgress {
  id: string;
  courseId: string;
  course?: ELearningCourse;
  employeeId: string;
  employeeName: string;
  enrollmentDate: string;
  status: CourseProgressStatus;
  progressPercentage: number;
  completedModules: number;
  completedLessons: number;
  totalModules: number;
  totalLessons: number;
  lastAccessedAt?: string;
  lastAccessedLessonId?: string;
  timeSpentMinutes: number;
  lessonProgress: LessonProgress[];
  assessmentsPassed: number;
  totalAssessments: number;
  completionDate?: string;
  certificateIssued: boolean;
  certificateNumber?: string;
}

export interface LessonProgress {
  lessonId: string;
  moduleId: string;
  isCompleted: boolean;
  progressPercentage: number;
  timeSpentMinutes: number;
  lastAccessedAt?: string;
}

export interface TrainingBudget {
  id: string;
  budgetCode: string;
  budgetName: string;
  fiscalYear: string;
  departmentId?: string;
  departmentName?: string;
  budgetType: string;
  totalBudget: number;
  allocatedBudget: number;
  usedBudget: number;
  availableBudget: number;
  status: BudgetStatus;
  approvedBy?: string;
  approvedDate?: string;
  startDate: string;
  endDate: string;
  categories?: BudgetCategory[];
  remarks?: string;
}

export interface BudgetCategory {
  category: string;
  allocated: number;
  used: number;
  available: number;
}

export interface TrainingCost {
  id: string;
  costCode: string;
  scheduleId?: string;
  schedule?: TrainingSchedule;
  programId: string;
  program?: TrainingProgram;
  budgetId?: string;
  budget?: TrainingBudget;
  costType: string;
  description: string;
  amount: number;
  currency: string;
  vendorName?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  paymentStatus: string;
  paidDate?: string;
  paidBy?: string;
  departmentId?: string;
  departmentName?: string;
  employeeId?: string;
  employeeName?: string;
  remarks?: string;
  createdAt: string;
}

export interface TrainingDashboard {
  overview: {
    totalPrograms: number;
    activePrograms: number;
    upcomingTrainings: number;
    completedTrainings: number;
  };
  enrollments: {
    totalEnrollments: number;
    pendingApproval: number;
    inProgress: number;
    completed: number;
  };
  budget: {
    totalBudget: number;
    usedBudget: number;
    availableBudget: number;
    utilizationPercentage: number;
  };
  eLearning: {
    totalCourses: number;
    activeEnrollments: number;
    completedCourses: number;
    averageCompletion: number;
  };
  recentActivities: TrainingActivity[];
  upcomingSchedules: TrainingSchedule[];
}

export interface TrainingActivity {
  id: string;
  type: string;
  title: string;
  description?: string;
  timestamp: string;
  actorName?: string;
}

export interface TrainingSummaryReport {
  period: string;
  totalTrainings: number;
  totalParticipants: number;
  uniqueEmployees: number;
  totalHours: number;
  totalCost: number;
  averageRating: number;
  completionRate: number;
  byCategory: { category: string; count: number; participants: number }[];
  byDepartment: { department: string; employees: number; trainings: number; hours: number }[];
}

export interface EmployeeTrainingReport {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  designation: string;
  totalTrainings: number;
  completedTrainings: number;
  inProgressTrainings: number;
  totalHours: number;
  certifications: number;
  averageScore: number;
  trainings: EmployeeTrainingItem[];
}

export interface EmployeeTrainingItem {
  programName: string;
  category: string;
  completionDate?: string;
  status: string;
  score?: number;
  certificateIssued: boolean;
}

// ============================================================================
// Service Class
// ============================================================================

export class TrainingDevelopmentService {
  // ========== Training Programs ==========

  static async getTrainingPrograms(options?: {
    category?: TrainingCategory;
    trainingType?: TrainingType;
    status?: TrainingProgramStatus;
    isMandatory?: boolean;
    search?: string;
  }): Promise<{ data: TrainingProgram[]; total: number }> {
    // NestJS: GET /hr/training-programs?companyId&category&status -> bare TrainingProgram[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.category) params.append('category', options.category);
    if (options?.status) params.append('status', options.status);
    const response = await trainFetch(`/hr/training-programs?${params.toString()}`);
    const rows = await response.json();
    const arr: TrainingProgram[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async getTrainingProgramById(id: string): Promise<TrainingProgram> {
    // NestJS: GET /hr/training-programs/:id
    const response = await trainFetch(`/hr/training-programs/${id}`);
    return response.json();
  }

  static async createTrainingProgram(data: Partial<TrainingProgram>): Promise<TrainingProgram> {
    // NestJS: POST /hr/training-programs (companyId in body).
    const response = await trainFetch('/hr/training-programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateTrainingProgram(id: string, data: Partial<TrainingProgram>): Promise<TrainingProgram> {
    // NestJS: PUT /hr/training-programs/:id
    const response = await trainFetch(`/hr/training-programs/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  // ========== Training Schedules ==========

  static async getTrainingSchedules(options?: {
    programId?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<{ data: TrainingSchedule[]; total: number }> {
    // NestJS: GET /hr/training-schedules?companyId&programId&status -> bare rows.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.programId) params.append('programId', options.programId);
    if (options?.status) params.append('status', options.status);
    const response = await trainFetch(`/hr/training-schedules?${params.toString()}`);
    const rows = await response.json();
    const arr: TrainingSchedule[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async createTrainingSchedule(data: Partial<TrainingSchedule>): Promise<TrainingSchedule> {
    // NestJS: POST /hr/training-schedules (companyId in body). Map the FE
    // view-model onto the entity columns (title/trainer/startDate/…).
    const response = await trainFetch('/hr/training-schedules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: COMPANY_ID,
        programId: data.programId,
        title: data.batchName,
        trainer: data.instructorName,
        startDate: data.startDate,
        endDate: data.endDate,
        location: data.location,
        capacity: data.maxParticipants,
        status: data.status || 'scheduled',
      }),
    });
    return response.json();
  }

  static async updateTrainingSchedule(id: string, data: Partial<TrainingSchedule>): Promise<TrainingSchedule> {
    // NestJS: PUT /hr/training-schedules/:id. Map the FE view-model onto columns.
    const body: Record<string, any> = {};
    if (data.batchName != null) body.title = data.batchName;
    if (data.instructorName != null) body.trainer = data.instructorName;
    if (data.startDate != null) body.startDate = data.startDate;
    if (data.endDate != null) body.endDate = data.endDate;
    if (data.location != null) body.location = data.location;
    if (data.maxParticipants != null) body.capacity = data.maxParticipants;
    if (data.status != null) body.status = data.status;
    const response = await trainFetch(`/hr/training-schedules/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  // ========== Enrollments ==========

  static async getEnrollments(options?: {
    scheduleId?: string;
    programId?: string;
    employeeId?: string;
    status?: EnrollmentStatus;
    department?: string;
  }): Promise<{ data: TrainingEnrollment[]; total: number }> {
    // NestJS: GET /hr/training-enrollments?companyId&status -> bare TrainingEnrollment[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.status) params.append('status', options.status);
    const response = await trainFetch(`/hr/training-enrollments?${params.toString()}`);
    const rows = await response.json();
    const arr: TrainingEnrollment[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async enrollInTraining(data: {
    scheduleId: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    department?: string;
    designation?: string;
  }): Promise<TrainingEnrollment> {
    // NestJS: POST /hr/training-enrollments (companyId in body).
    const response = await trainFetch('/hr/training-enrollments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async approveEnrollment(id: string, approvedBy: string): Promise<TrainingEnrollment> {
    // NestJS training-enrollments has no /approve action route; model it as a PUT status update.
    const response = await trainFetch(`/hr/training-enrollments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: EnrollmentStatus.APPROVED,
        approvedBy,
        approvedDate: new Date().toISOString(),
      }),
    });
    return response.json();
  }

  static async rejectEnrollment(id: string, rejectedBy: string, reason: string): Promise<TrainingEnrollment> {
    // NestJS training-enrollments has no /reject action route; model it as a PUT status update.
    const response = await trainFetch(`/hr/training-enrollments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: EnrollmentStatus.REJECTED,
        rejectionReason: reason,
      }),
    });
    return response.json();
  }

  static async completeEnrollment(id: string, data: {
    completionStatus: string;
    score?: number;
    grade?: string;
    feedback?: string;
  }): Promise<TrainingEnrollment> {
    // NestJS training-enrollments has no /complete action route; model it as a PUT status update.
    const response = await trainFetch(`/hr/training-enrollments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: EnrollmentStatus.COMPLETED,
        completionDate: new Date().toISOString(),
        ...data,
      }),
    });
    return response.json();
  }

  static async issueCertificate(enrollmentId: string): Promise<TrainingEnrollment> {
    // NestJS training-enrollments has no /issue-certificate action route; model it as a PUT update.
    const response = await trainFetch(`/hr/training-enrollments/${enrollmentId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        certificateIssued: true,
        certificateIssuedDate: new Date().toISOString(),
      }),
    });
    return response.json();
  }

  // ========== Training Attendance ==========

  static async getTrainingAttendance(options?: {
    enrollmentId?: string;
    scheduleId?: string;
    sessionId?: string;
    date?: string;
  }): Promise<TrainingAttendance[]> {
    // NestJS: GET /hr/training-attendance?companyId&scheduleId&enrollmentId&date.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.enrollmentId) params.append('enrollmentId', options.enrollmentId);
    if (options?.scheduleId) params.append('scheduleId', options.scheduleId);
    if (options?.date) params.append('date', options.date);
    const response = await trainFetch(`/hr/training-attendance?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as TrainingAttendance[];
  }

  static async markAttendance(data: Partial<TrainingAttendance>): Promise<TrainingAttendance> {
    // NestJS: POST /hr/training-attendance (companyId in body).
    const response = await trainFetch('/hr/training-attendance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async addAttendanceNote(id: string, note: string): Promise<TrainingAttendance> {
    // NestJS: POST /hr/training-attendance/:id/note
    const response = await trainFetch(`/hr/training-attendance/${id}/note`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    });
    return response.json();
  }

  // ========== Waitlist ==========

  static async getWaitlist(scheduleId: string): Promise<TrainingWaitlist[]> {
    // NestJS: GET /hr/training-waitlist?companyId&scheduleId -> bare rows.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (scheduleId) params.append('scheduleId', scheduleId);
    const response = await trainFetch(`/hr/training-waitlist?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as TrainingWaitlist[];
  }

  static async addToWaitlist(data: {
    scheduleId: string;
    employeeId: string;
    employeeName: string;
    employeeCode: string;
    department?: string;
  }): Promise<TrainingWaitlist> {
    // NestJS: POST /hr/training-waitlist (companyId in body).
    const response = await trainFetch('/hr/training-waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateWaitlistEntry(id: string, data: Partial<TrainingWaitlist>): Promise<TrainingWaitlist> {
    // NestJS: PUT /hr/training-waitlist/:id
    const response = await trainFetch(`/hr/training-waitlist/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async notifyWaitlist(id: string): Promise<TrainingWaitlist> {
    // NestJS: POST /hr/training-waitlist/:id/notify
    const response = await trainFetch(`/hr/training-waitlist/${id}/notify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return response.json();
  }

  // ========== Skill Development ==========

  static async getSkillMatrix(options?: {
    employeeId?: string;
    departmentId?: string;
  }): Promise<SkillMatrix[]> {
    // NestJS: GET /hr/user-skills/matrix?departmentId -> bare any[] (skill matrix rows).
    const params = new URLSearchParams();
    if (options?.departmentId) params.append('departmentId', options.departmentId);
    const response = await trainFetch(`/hr/user-skills/matrix?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as SkillMatrix[];
  }

  static async createSkillAssessment(data: Partial<SkillAssessment>): Promise<SkillAssessment> {
    // NestJS: POST /hr/skill-assessments (companyId in body).
    const response = await trainFetch('/hr/skill-assessments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  // ========== Certification Tracking ==========

  static async getCertifications(options?: {
    employeeId?: string;
    status?: CertificationStatus;
    expiringWithinDays?: number;
  }): Promise<{ data: CertificationTracking[]; total: number }> {
    // NestJS: GET /hr/certifications?companyId&employeeId&status -> bare rows.
    // Map the entity columns (name/issuer) onto the FE view model.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.status) params.append('status', options.status);
    const response = await trainFetch(`/hr/certifications?${params.toString()}`);
    const rows = await response.json();
    const arr: any[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    const data = arr.map((r) => ({
      ...r,
      certificationName: r.certificationName ?? r.name,
      issuingAuthority: r.issuingAuthority ?? r.issuer,
      documentPath: r.documentPath ?? r.fileUrl,
    })) as CertificationTracking[];
    return { data, total: data.length };
  }

  static async createCertification(data: Partial<CertificationTracking>): Promise<CertificationTracking> {
    // NestJS: POST /hr/certifications (companyId in body). Map the FE view-model
    // fields (certificationName/issuingAuthority/documentPath) onto entity columns.
    const response = await trainFetch('/hr/certifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: COMPANY_ID,
        employeeId: data.employeeId,
        employeeName: data.employeeName,
        employeeCode: data.employeeCode,
        name: data.certificationName,
        issuer: data.issuingAuthority,
        issueDate: data.issueDate,
        expiryDate: data.expiryDate,
        status: data.status,
        fileUrl: data.documentPath,
      }),
    });
    return response.json();
  }

  static async renewCertification(id: string, data: {
    newExpiryDate: string;
    cost?: number;
    remarks?: string;
  }): Promise<CertificationTracking> {
    // NestJS: POST /hr/certifications/:id/renew
    const response = await trainFetch(`/hr/certifications/${id}/renew`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async uploadCertificate(id: string, fileUrl: string): Promise<CertificationTracking> {
    // NestJS: POST /hr/certifications/:id/upload (stores fileUrl on the record).
    const response = await trainFetch(`/hr/certifications/${id}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileUrl }),
    });
    return response.json();
  }

  // ========== Training Feedback ==========

  static async getTrainingFeedback(options?: {
    scheduleId?: string;
    programId?: string;
    employeeId?: string;
  }): Promise<TrainingFeedback[]> {
    // NestJS: GET /hr/training-feedback?companyId&scheduleId&programId&employeeId.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.scheduleId) params.append('scheduleId', options.scheduleId);
    if (options?.programId) params.append('programId', options.programId);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    const response = await trainFetch(`/hr/training-feedback?${params.toString()}`);
    const rows = await response.json();
    const arr: any[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    // Map entity `rating` onto the FE view-model `overallRating`.
    return arr.map((r) => ({
      ...r,
      overallRating: r.overallRating ?? r.rating,
    })) as TrainingFeedback[];
  }

  static async submitTrainingFeedback(data: Partial<TrainingFeedback>): Promise<TrainingFeedback> {
    // NestJS: POST /hr/training-feedback (companyId in body). Map overallRating
    // onto the entity `rating` column.
    const response = await trainFetch('/hr/training-feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: COMPANY_ID,
        scheduleId: data.scheduleId,
        programId: data.programId,
        enrollmentId: data.enrollmentId,
        employeeId: data.employeeId,
        employeeName: data.employeeName,
        rating: data.overallRating,
        contentRating: data.contentRating,
        instructorRating: data.instructorRating,
        relevanceRating: data.relevanceRating,
        paceRating: data.paceRating,
        comments: data.additionalComments,
        strengths: data.strengths,
        improvements: data.improvements,
        isAnonymous: data.isAnonymous,
        wouldRecommend: data.wouldRecommend,
      }),
    });
    return response.json();
  }

  // ========== Training Assessments ==========

  static async getTrainingAssessments(options?: {
    programId?: string;
    scheduleId?: string;
    assessmentType?: AssessmentType;
  }): Promise<TrainingAssessment[]> {
    // NestJS: GET /hr/training-assessments?companyId&programId&scheduleId&assessmentType.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.programId) params.append('programId', options.programId);
    if (options?.scheduleId) params.append('scheduleId', options.scheduleId);
    if (options?.assessmentType) params.append('assessmentType', options.assessmentType);
    const response = await trainFetch(`/hr/training-assessments?${params.toString()}`);
    const rows = await response.json();
    const arr: any[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    // Map entity `title` onto the FE view-model `assessmentName`.
    return arr.map((r) => ({
      ...r,
      assessmentName: r.assessmentName ?? r.title,
    })) as TrainingAssessment[];
  }

  static async createTrainingAssessment(data: Partial<TrainingAssessment>): Promise<TrainingAssessment> {
    // NestJS: POST /hr/training-assessments (companyId in body). The entity uses
    // `title`; accept both `title` and `assessmentName` from callers.
    const d = data as Partial<TrainingAssessment> & { title?: string };
    const response = await trainFetch('/hr/training-assessments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: COMPANY_ID,
        programId: data.programId,
        scheduleId: data.scheduleId,
        title: d.title ?? data.assessmentName,
        assessmentType: data.assessmentType,
        description: data.description,
        totalMarks: data.totalMarks,
        passingMarks: data.passingMarks,
        durationMinutes: data.durationMinutes,
        attemptsAllowed: data.attemptsAllowed,
        questions: (data as { questions?: unknown }).questions,
      }),
    });
    return response.json();
  }

  static async startAssessmentAttempt(assessmentId: string, enrollmentId?: string): Promise<TrainingAssessmentAttempt> {
    // NestJS: POST /hr/training-assessments/:id/attempt. The attempt is the
    // signed-in user's own: the server takes the employee from the session.
    const response = await trainFetch(`/hr/training-assessments/${assessmentId}/attempt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, enrollmentId }),
    });
    return response.json();
  }

  static async submitAssessmentAttempt(attemptId: string, answers: AssessmentAnswer[]): Promise<TrainingAssessmentAttempt> {
    // NestJS: POST /hr/training-assessment-attempts/:id/submit
    const response = await trainFetch(`/hr/training-assessment-attempts/${attemptId}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    });
    return response.json();
  }

  // ========== E-Learning ==========

  static async getELearningCourses(options?: {
    category?: TrainingCategory;
    level?: string;
    isPublished?: boolean;
    search?: string;
  }): Promise<{ data: ELearningCourse[]; total: number }> {
    // NestJS: GET /hr/elearning-courses?companyId&status -> bare ElearningCourse[].
    // (Controller supports companyId + status only; category/level/search are filtered client-side.)
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    const response = await trainFetch(`/hr/elearning-courses?${params.toString()}`);
    const rows = await response.json();
    let arr: ELearningCourse[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    if (options?.category) arr = arr.filter(c => c.category === options.category);
    if (options?.level) arr = arr.filter(c => c.level === options.level);
    if (options?.search) {
      const s = (options.search ?? '').toLowerCase();
      arr = arr.filter(c =>
        c.courseName?.toLowerCase().includes(s) ||
        c.description?.toLowerCase().includes(s),
      );
    }
    return { data: arr, total: arr.length };
  }

  static async getELearningCourseById(id: string): Promise<ELearningCourse> {
    // NestJS: GET /hr/elearning-courses/:id
    const response = await trainFetch(`/hr/elearning-courses/${id}`);
    return response.json();
  }

  static async enrollInCourse(courseId: string, employeeId: string): Promise<CourseProgress> {
    // NestJS: POST /hr/elearning-progress/enroll/:courseId (companyId in body).
    const response = await trainFetch(`/hr/elearning-progress/enroll/${courseId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, employeeId }),
    });
    return response.json();
  }

  static async getCourseProgress(options?: {
    courseId?: string;
    employeeId?: string;
    status?: CourseProgressStatus;
  }): Promise<{ data: CourseProgress[]; total: number }> {
    // NestJS: GET /hr/elearning-progress?companyId&courseId&employeeId&status.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.courseId) params.append('courseId', options.courseId);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.status) params.append('status', options.status);
    const response = await trainFetch(`/hr/elearning-progress?${params.toString()}`);
    const rows = await response.json();
    const arr: any[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    // Map entity `progressPct` onto the FE view-model `progressPercentage`.
    const data = arr.map((r) => ({
      ...r,
      progressPercentage: r.progressPercentage ?? Number(r.progressPct ?? 0),
    })) as CourseProgress[];
    return { data, total: data.length };
  }

  static async updateLessonProgress(progressId: string, lessonId: string, data: {
    isCompleted: boolean;
    progressPercentage: number;
    timeSpentMinutes: number;
  }): Promise<CourseProgress> {
    // NestJS: PUT /hr/elearning-progress/:id/lesson/:lessonId
    const response = await trainFetch(`/hr/elearning-progress/${progressId}/lesson/${lessonId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  // ========== Training Budget ==========

  static async getTrainingBudgets(options?: {
    fiscalYear?: string;
    departmentId?: string;
    status?: BudgetStatus;
  }): Promise<TrainingBudget[]> {
    // NestJS: GET /hr/training-budgets?companyId&fiscalYear&departmentId&status -> bare rows.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.fiscalYear) params.append('fiscalYear', options.fiscalYear);
    if (options?.departmentId) params.append('departmentId', options.departmentId);
    if (options?.status) params.append('status', options.status);
    const response = await trainFetch(`/hr/training-budgets?${params.toString()}`);
    const rows = await response.json();
    const arr: any[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    // Map the NestJS entity shape (allocatedAmount/utilizedAmount/remainingAmount)
    // onto the FE view model (totalBudget/usedBudget/availableBudget).
    return arr.map((r) => ({
      ...r,
      budgetName: r.budgetName ?? r.notes ?? r.budgetCode,
      totalBudget: Number(r.allocatedAmount ?? r.totalBudget ?? 0),
      allocatedBudget: Number(r.allocatedAmount ?? r.allocatedBudget ?? 0),
      usedBudget: Number(r.utilizedAmount ?? r.usedBudget ?? 0),
      availableBudget: Number(r.remainingAmount ?? r.availableBudget ?? 0),
    })) as TrainingBudget[];
  }

  static async createTrainingBudget(data: Partial<TrainingBudget>): Promise<TrainingBudget> {
    // NestJS: POST /hr/training-budgets (companyId in body). Map the FE view-model
    // fields (totalBudget/allocatedBudget/budgetName) onto the entity columns.
    const allocated = Number(data.allocatedBudget ?? data.totalBudget ?? 0);
    const utilized = Number(data.usedBudget ?? 0);
    const response = await trainFetch('/hr/training-budgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyId: COMPANY_ID,
        budgetType: data.budgetType || 'company',
        fiscalYear: data.fiscalYear,
        departmentId: data.departmentId,
        departmentName: data.departmentName,
        allocatedAmount: allocated,
        utilizedAmount: utilized,
        remainingAmount: allocated - utilized,
        status: data.status,
        notes: data.budgetName,
      }),
    });
    return response.json();
  }

  static async updateTrainingBudget(id: string, data: Partial<TrainingBudget>): Promise<TrainingBudget> {
    // NestJS: PUT /hr/training-budgets/:id. Map the FE view-model fields onto the
    // entity columns (only the ones provided).
    const body: Record<string, any> = {};
    if (data.allocatedBudget != null || data.totalBudget != null) {
      body.allocatedAmount = Number(data.allocatedBudget ?? data.totalBudget);
    }
    if (data.usedBudget != null) body.utilizedAmount = Number(data.usedBudget);
    if (data.fiscalYear != null) body.fiscalYear = data.fiscalYear;
    if (data.budgetType != null) body.budgetType = data.budgetType;
    if (data.departmentId != null) body.departmentId = data.departmentId;
    if (data.departmentName != null) body.departmentName = data.departmentName;
    if (data.status != null) body.status = data.status;
    if (data.budgetName != null) body.notes = data.budgetName;
    const response = await trainFetch(`/hr/training-budgets/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return response.json();
  }

  static async deleteTrainingBudget(id: string): Promise<{ success: boolean }> {
    // NestJS: DELETE /hr/training-budgets/:id
    const response = await trainFetch(`/hr/training-budgets/${id}`, { method: 'DELETE' });
    return response.json();
  }

  static async recordTrainingCost(data: Partial<TrainingCost>): Promise<TrainingCost> {
    // NestJS: POST /hr/training-costs
    const response = await trainFetch('/hr/training-costs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  // ========== Dashboard & Reports ==========

  static async getDashboard(): Promise<TrainingDashboard> {
    // TODO(needs-backend): no NestJS route for the training dashboard aggregate (hr/training-dashboard).
    const response = await fetch('/api/hr/training/dashboard', { credentials: 'include' });
    return response.json();
  }

  static async getTrainingSummaryReport(options?: {
    fromDate?: string;
    toDate?: string;
    departmentId?: string;
  }): Promise<TrainingSummaryReport> {
    // NestJS: GET /hr/training-reports/summary?companyId (computed aggregate).
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    const response = await trainFetch(`/hr/training-reports/summary?${params.toString()}`);
    return response.json();
  }

  static async getEmployeeTrainingReport(employeeId: string): Promise<EmployeeTrainingReport> {
    // NestJS: GET /hr/training-reports/employee/:id?companyId (computed).
    const response = await trainFetch(`/hr/training-reports/employee/${employeeId}?companyId=${COMPANY_ID}`);
    return response.json();
  }

  static async getDepartmentTrainingReport(departmentId: string): Promise<{
    departmentName: string;
    employeeCount: number;
    totalTrainings: number;
    totalHours: number;
    averageHoursPerEmployee: number;
    completionRate: number;
    byCategory: { category: string; count: number }[];
    topTrainings: { programName: string; participants: number }[];
  }> {
    // NestJS: GET /hr/training-reports/department/:id?companyId (computed).
    const response = await trainFetch(`/hr/training-reports/department/${departmentId}?companyId=${COMPANY_ID}`);
    return response.json();
  }

  static async getTrainingHoursReport(options?: {
    fromDate?: string;
    toDate?: string;
    departmentId?: string;
  }): Promise<{ month: string; hours: number; employees: number }[]> {
    // NestJS: GET /hr/training-reports/hours?companyId (computed, grouped by month).
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    const response = await trainFetch(`/hr/training-reports/hours?${params.toString()}`);
    return response.json();
  }
}
