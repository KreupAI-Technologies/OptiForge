/**
 * HR training over the NestJS backend: programs (/hr/training-programs),
 * batches (/hr/training-schedules), enrolments with their workflow
 * (/hr/training/*: enrol with seats and a waitlist, approve/reject, attendance,
 * completion with a score that issues a certification on a pass),
 * certifications, e-learning courses and training budgets.
 */
import apiClient from '@/lib/api-client';

export interface TrainingProgram {
  id: string;
  code?: string | null;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  level?: string | null;
  duration?: number | string | null;
  mode?: string | null;
  instructor?: string | null;
  department?: string | null;
  capacity?: number | null;
  enrolled?: number | null;
  cost?: number | string | null;
  nextBatch?: string | null;
  location?: string | null;
  certification?: boolean;
  status: string;
  createdAt?: string;
}

export interface TrainingBatch {
  id: string;
  programId?: string | null;
  title?: string | null;
  trainer?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  location?: string | null;
  capacity?: number | null;
  enrolled?: number | null;
  status?: string | null;
}

export type EnrollmentStatus = 'pending' | 'approved' | 'in_progress' | 'completed' | 'failed' | 'rejected' | 'cancelled' | string;

export interface TrainingEnrollment {
  id: string;
  programId?: string | null;
  scheduleId?: string | null;
  programCode?: string | null;
  programTitle?: string | null;
  category?: string | null;
  employeeId?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
  department?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  duration?: number | string | null;
  progress?: number;
  attendance?: number;
  instructor?: string | null;
  location?: string | null;
  mode?: string | null;
  certification?: boolean;
  certificateId?: string | null;
  score?: number | string | null;
  passed?: boolean | null;
  justification?: string | null;
  decisionNote?: string | null;
  decidedBy?: string | null;
  completedAt?: string | null;
  status: EnrollmentStatus;
  createdAt?: string;
}

export interface AttendanceMark {
  id: string;
  enrollmentId?: string;
  date?: string;
  status: 'present' | 'absent' | 'late' | 'excused' | string;
  note?: string | null;
}

export interface WaitlistEntry {
  id: string;
  programId?: string | null;
  scheduleId?: string | null;
  employeeName?: string | null;
  position?: number;
  status: string;
  notifiedAt?: string | null;
}

export interface Certification {
  id: string;
  employeeId?: string | null;
  employeeName?: string | null;
  employeeCode?: string | null;
  name?: string | null;
  issuer?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  status: string;
  fileUrl?: string | null;
  renewalHistory?: Array<Record<string, unknown>>;
}

export interface ElearningCourse {
  id: string;
  code?: string | null;
  title?: string | null;
  description?: string | null;
  category?: string | null;
  level?: string | null;
  duration?: number | string | null;
  modules?: number | null;
  enrolled?: number | null;
  rating?: number | string | null;
  instructor?: string | null;
  certification?: boolean;
  status?: string | null;
}

export interface CourseProgress {
  id: string;
  courseId?: string;
  employeeName?: string | null;
  progressPct?: number | string;
  completedLessons?: number;
  totalLessons?: number;
  status?: string;
  enrollmentDate?: string;
  timeSpentMinutes?: number | null;
  updatedAt?: string;
}

export interface TrainingBudget {
  id: string;
  budgetCode: string;
  budgetType: string;
  departmentName?: string | null;
  fiscalYear: string;
  periodStart?: string;
  periodEnd?: string;
  allocatedAmount: number | string;
  utilizedAmount: number | string;
  remainingAmount: number | string;
  reservedAmount?: number | string;
  status: string;
  notes?: string | null;
}

export interface TrainingCost {
  id: string;
  costCode: string;
  costType: string;
  description: string;
  programId?: string | null;
  programName?: string | null;
  departmentName?: string | null;
  budgetId?: string | null;
  amount: number | string;
  taxAmount?: number | string | null;
  totalAmount: number | string;
  vendorName?: string | null;
  invoiceNumber?: string | null;
  costDate: string;
  status: string;
  paymentStatus: string;
}

export const TRAINING_COST_TYPES = ['program', 'venue', 'trainer', 'material', 'travel', 'certification', 'other'] as const;

export type CostRangeKind = 'ytd' | 'last-quarter' | 'last-year';

export interface TrainingCostAnalytics {
  label: string;
  range: { from: string; to: string };
  prev: { from: string; to: string };
  totalSpend: number;
  prevSpend: number;
  spendChange: number | null;
  participants: number;
  trainingHours: number;
  costPerEmployee: number | null;
  prevCostPerEmployee: number | null;
  costPerEmployeeChange: number | null;
  costPerHour: number | null;
  prevCostPerHour: number | null;
  costPerHourChange: number | null;
  entries: number;
  trend: Array<{ month: string; spend: number; participants: number; costPerEmployee: number | null }>;
  byVendor: Array<{ name: string; value: number }>;
  byType: Array<{ name: string; value: number }>;
  byProgram: Array<{ program: string; spend: number; participants: number; costPerParticipant: number | null }>;
  budgetWatch: Array<{ id: string; name: string; allocated: number; utilized: number; utilization: number }>;
  unbudgetedSpend: number;
  topVendorShare: number | null;
}

interface GroupRetention { employees: number; left: number; retention: number | null }
interface GroupReview { reviewed: number; avgScore: number | null; promotionRecommended: number | null }

export interface TrainingImpact {
  window: { from: string; to: string };
  department: string | null;
  departments: string[];
  enrollments: number;
  completions: number;
  completionRate: number | null;
  passRate: number | null;
  trainedEmployees: number;
  trainingHours: number;
  spend: number;
  costPerCompletion: number | null;
  feedback: { responses: number; avgRating: number | null; recommendRate: number | null };
  retention: { trained: GroupRetention; untrained: GroupRetention };
  reviews: { trained: GroupReview; untrained: GroupReview };
  scatter: Array<{ employeeId: string; trainingHours: number; score: number }>;
  buckets: Array<{ bucket: string; employees: number; avgScore: number | null }>;
  trend: Array<{ month: string; spend: number; completions: number }>;
}

export type EnrolResult =
  | { outcome: 'enrolled'; enrollment: TrainingEnrollment }
  | { outcome: 'waitlisted'; waitlist: WaitlistEntry };

export const ENROLLMENT_STATUS_LABEL: Record<string, string> = {
  pending: 'Awaiting approval',
  approved: 'Approved',
  in_progress: 'Attending',
  completed: 'Completed',
  failed: 'Not passed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  upcoming: 'Upcoming',
};

/** Same rule as the backend: score >= 60 and attendance >= 75% to pass. */
export const PASS_MARK = 60;
export const MIN_ATTENDANCE = 75;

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

export const HrTrainingService = {
  programs: (params?: { category?: string; status?: string }) => list<TrainingProgram>('/hr/training-programs', params),
  createProgram: (body: Partial<TrainingProgram>) =>
    call<TrainingProgram>(() => apiClient.post('/hr/training-programs', body), 'Failed to save the program'),
  updateProgram: (id: string, body: Partial<TrainingProgram>) =>
    call<TrainingProgram>(() => apiClient.put(`/hr/training-programs/${id}`, body), 'Failed to save the program'),
  publishProgram: (id: string) =>
    call<TrainingProgram>(() => apiClient.post(`/hr/training/programs/${id}/publish`, {}), 'Failed to publish the program'),
  closeProgram: (id: string) =>
    call<TrainingProgram>(() => apiClient.post(`/hr/training/programs/${id}/close`, {}), 'Failed to close the program'),

  batches: (programId?: string) => list<TrainingBatch>('/hr/training-schedules', { programId }),
  createBatch: (body: Partial<TrainingBatch>) =>
    call<TrainingBatch>(() => apiClient.post('/hr/training-schedules', body), 'Failed to save the batch'),
  updateBatch: (id: string, body: Partial<TrainingBatch>) =>
    call<TrainingBatch>(() => apiClient.put(`/hr/training-schedules/${id}`, body), 'Failed to save the batch'),

  enrollments: (status?: string) => list<TrainingEnrollment>('/hr/training-enrollments', { status }),
  enrol: (
    programId: string,
    body: { employeeName: string; employeeId?: string; employeeCode?: string; department?: string; scheduleId?: string; justification?: string },
  ) => call<EnrolResult>(() => apiClient.post(`/hr/training/programs/${programId}/enrol`, body), 'Failed to enrol'),
  approve: (id: string, note?: string) =>
    call<TrainingEnrollment>(() => apiClient.post(`/hr/training/enrollments/${id}/approve`, { note }), 'Failed to approve'),
  reject: (id: string, reason: string) =>
    call<TrainingEnrollment>(() => apiClient.post(`/hr/training/enrollments/${id}/reject`, { reason }), 'Failed to reject'),
  cancel: (id: string, note?: string) =>
    call<TrainingEnrollment>(() => apiClient.post(`/hr/training/enrollments/${id}/cancel`, { note }), 'Failed to cancel'),
  attendance: (id: string) => list<AttendanceMark>(`/hr/training/enrollments/${id}/attendance`),
  markAttendance: (id: string, body: { date: string; status: string; note?: string }) =>
    call<TrainingEnrollment>(() => apiClient.post(`/hr/training/enrollments/${id}/attendance`, body), 'Failed to record attendance'),
  complete: (id: string, body: { score: number; certificateExpiry?: string; note?: string }) =>
    call<TrainingEnrollment>(() => apiClient.post(`/hr/training/enrollments/${id}/complete`, body), 'Failed to complete'),

  waitlist: (params?: { programId?: string; status?: string }) => list<WaitlistEntry>('/hr/training-waitlist', params),

  certifications: (params?: { status?: string }) => list<Certification>('/hr/certifications', params),
  createCertification: (body: Partial<Certification>) =>
    call<Certification>(() => apiClient.post('/hr/certifications', body), 'Failed to save the certification'),
  renewCertification: (id: string, body: { newExpiryDate: string; cost?: number; remarks?: string }) =>
    call<Certification>(() => apiClient.post(`/hr/certifications/${id}/renew`, body), 'Failed to renew'),

  courses: () => list<ElearningCourse>('/hr/elearning-courses'),
  courseProgress: () => list<CourseProgress>('/hr/elearning-progress'),
  startCourse: (courseId: string, body: { employeeName?: string; employeeId?: string }) =>
    call<CourseProgress>(() => apiClient.post(`/hr/elearning-progress/enroll/${courseId}`, body), 'Failed to start the course'),

  budgets: () => list<TrainingBudget>('/hr/training-budgets'),
  createBudget: (body: Partial<TrainingBudget>) =>
    call<TrainingBudget>(() => apiClient.post('/hr/training-budgets', body), 'Failed to save the budget'),

  costs: (params?: { from?: string; to?: string }) => list<TrainingCost>('/hr/training-costs', params),
  recordCost: (body: {
    costType: string;
    description: string;
    amount: number;
    taxAmount?: number;
    costDate: string;
    budgetId?: string;
    programId?: string;
    vendorName?: string;
    invoiceNumber?: string;
    departmentName?: string;
  }) => call<TrainingCost>(() => apiClient.post('/hr/training-costs', body), 'Failed to record the cost'),
  deleteCost: (id: string) =>
    call<{ success: boolean }>(() => apiClient.delete(`/hr/training-costs/${id}`), 'Failed to delete the cost'),
  costAnalytics: (range: CostRangeKind) =>
    call<TrainingCostAnalytics>(() => apiClient.get('/hr/training-costs/analytics', { params: { range } }), 'Failed to load cost analytics'),
  impact: (department?: string) =>
    call<TrainingImpact>(() => apiClient.get('/hr/training-costs/impact', { params: { department: department || undefined } }), 'Failed to load impact'),
};
