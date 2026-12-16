/**
 * HR recruitment over /hr/recruitment: requisitions (approved by another
 * user), candidates through screening and interviews, offers (released by
 * another user) and hire, which creates the employee record.
 */
import apiClient from '@/lib/api-client';

export type RequisitionStatus = 'Draft' | 'Pending Approval' | 'Rejected' | 'Open' | 'On Hold' | 'Filled' | 'Cancelled';
export type CandidateStage = 'Applied' | 'Screening' | 'Interview' | 'Offer' | 'Hired' | 'Rejected' | 'Withdrawn';
export type InterviewStatus = 'Scheduled' | 'Completed' | 'Cancelled' | 'No Show';
export type Recommendation = 'Strong Hire' | 'Hire' | 'Hold' | 'No Hire';
export type OfferStatus = 'Draft' | 'Sent' | 'Accepted' | 'Declined' | 'Withdrawn' | 'Expired';

export const EMPLOYMENT_TYPES = ['Full Time', 'Part Time', 'Contract', 'Intern', 'Consultant', 'Temporary'];
export const CANDIDATE_SOURCES = ['Direct', 'Referral', 'Job Portal', 'LinkedIn', 'Agency', 'Campus', 'Walk-in', 'Other'];
export const PIPELINE: CandidateStage[] = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];

export interface Requisition {
  id: string;
  requisitionNumber: string;
  title: string;
  departmentId?: string;
  departmentName?: string;
  designationId?: string;
  designationName?: string;
  employmentType: string;
  location?: string;
  openings: number;
  filled: number;
  minSalary?: number | null;
  maxSalary?: number | null;
  minExperienceYears?: number | null;
  description?: string;
  requirements?: string;
  priority: string;
  targetDate?: string;
  hiringManager?: string;
  status: RequisitionStatus;
  requestedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  closeReason?: string;
  createdAt: string;
}

export interface Candidate {
  id: string;
  candidateNumber: string;
  requisitionId: string;
  requisitionNumber?: string;
  requisitionTitle?: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  source: string;
  referredBy?: string;
  currentCompany?: string;
  currentDesignation?: string;
  experienceYears?: number | null;
  currentSalary?: number | null;
  expectedSalary?: number | null;
  noticePeriodDays?: number | null;
  location?: string;
  skills?: string;
  resumeUrl?: string;
  stage: CandidateStage;
  rating?: number | null;
  notes?: string;
  rejectionReason?: string;
  employeeId?: string;
  employeeCode?: string;
  hiredAt?: string;
  createdAt: string;
}

export interface Interview {
  id: string;
  candidateId: string;
  candidateName?: string;
  candidateNumber?: string;
  requisitionId: string;
  round: number;
  interviewType: string;
  scheduledAt: string;
  durationMinutes: number;
  mode: string;
  location?: string;
  interviewer: string;
  status: InterviewStatus;
  rating?: number | null;
  recommendation?: Recommendation | null;
  feedback?: string;
}

export interface Offer {
  id: string;
  offerNumber: string;
  candidateId: string;
  candidateName?: string;
  candidateEmail?: string;
  candidateStage?: CandidateStage;
  requisitionId: string;
  positionTitle: string;
  employmentType: string;
  annualCtc?: number | null;
  joiningBonus?: number | null;
  joiningDate: string;
  expiryDate: string;
  probationMonths?: number | null;
  workLocation?: string;
  terms?: string;
  status: OfferStatus;
  createdBy?: string;
  sentAt?: string;
  sentBy?: string;
  respondedAt?: string;
  declineReason?: string;
  withdrawReason?: string;
}

export interface CandidateDetail extends Candidate {
  requisition?: Requisition;
  interviews: Interview[];
  offers: Offer[];
}

export interface RecruitmentSummary {
  openRequisitions: number;
  openPositions: number;
  pendingApproval: number;
  activeCandidates: number;
  byStage: Record<string, number>;
  interviewsUpcoming: number;
  offersOutstanding: number;
  hiredThisMonth: number;
}

export type RequisitionInput = Partial<
  Pick<
    Requisition,
    | 'title' | 'departmentId' | 'designationId' | 'employmentType' | 'location' | 'openings' | 'description'
    | 'requirements' | 'priority' | 'targetDate' | 'hiringManager'
  >
> & { minSalary?: number; maxSalary?: number; minExperienceYears?: number };

export type CandidateInput = {
  requisitionId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  source?: string;
  referredBy?: string;
  currentCompany?: string;
  currentDesignation?: string;
  experienceYears?: number;
  currentSalary?: number;
  expectedSalary?: number;
  noticePeriodDays?: number;
  location?: string;
  skills?: string;
  resumeUrl?: string;
  notes?: string;
  rating?: number;
};

export type OfferInput = {
  positionTitle?: string;
  employmentType?: string;
  annualCtc: number;
  joiningBonus?: number;
  joiningDate: string;
  expiryDate: string;
  probationMonths?: number;
  workLocation?: string;
  terms?: string;
};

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

const B = '/hr/recruitment';
const list = (v?: string[]) => (v?.length ? v.join(',') : undefined);

export const recruitmentService = {
  summary: () => call<RecruitmentSummary>(() => apiClient.get(`${B}/summary`), 'Failed to load the summary'),

  requisitions: (status?: RequisitionStatus[]) =>
    call<Requisition[]>(() => apiClient.get(`${B}/requisitions`, { params: { status: list(status) } }), 'Failed to load requisitions'),
  createRequisition: (body: RequisitionInput) =>
    call<Requisition>(() => apiClient.post(`${B}/requisitions`, body), 'Failed to create the requisition'),
  updateRequisition: (id: string, body: RequisitionInput) =>
    call<Requisition>(() => apiClient.put(`${B}/requisitions/${id}`, body), 'Failed to save the requisition'),
  deleteRequisition: (id: string) =>
    call<{ deleted: boolean }>(() => apiClient.delete(`${B}/requisitions/${id}`), 'Failed to delete the requisition'),
  requisitionAction: (id: string, action: 'submit' | 'approve' | 'hold' | 'reopen') =>
    call<Requisition>(() => apiClient.post(`${B}/requisitions/${id}/${action}`), `Failed to ${action} the requisition`),
  requisitionWithReason: (id: string, action: 'reject' | 'cancel', reason: string) =>
    call<Requisition>(() => apiClient.post(`${B}/requisitions/${id}/${action}`, { reason }), `Failed to ${action} the requisition`),

  candidates: (f: { requisitionId?: string; stage?: CandidateStage[]; search?: string } = {}) =>
    call<Candidate[]>(
      () => apiClient.get(`${B}/candidates`, { params: { requisitionId: f.requisitionId, stage: list(f.stage), search: f.search || undefined } }),
      'Failed to load candidates',
    ),
  candidate: (id: string) => call<CandidateDetail>(() => apiClient.get(`${B}/candidates/${id}`), 'Candidate not found'),
  addCandidate: (body: CandidateInput) => call<Candidate>(() => apiClient.post(`${B}/candidates`, body), 'Failed to add the candidate'),
  updateCandidate: (id: string, body: Partial<CandidateInput>) =>
    call<Candidate>(() => apiClient.put(`${B}/candidates/${id}`, body), 'Failed to save the candidate'),
  moveCandidate: (id: string, stage: 'Screening' | 'Interview', notes?: string) =>
    call<Candidate>(() => apiClient.post(`${B}/candidates/${id}/move`, { stage, notes }), 'Failed to move the candidate'),
  rejectCandidate: (id: string, reason: string) =>
    call<Candidate>(() => apiClient.post(`${B}/candidates/${id}/reject`, { reason }), 'Failed to reject the candidate'),
  withdrawCandidate: (id: string, reason?: string) =>
    call<Candidate>(() => apiClient.post(`${B}/candidates/${id}/withdraw`, { reason }), 'Failed to withdraw the candidate'),
  scheduleInterview: (
    candidateId: string,
    body: { interviewType?: string; scheduledAt: string; durationMinutes?: number; mode?: string; location?: string; interviewer: string },
  ) => call<Interview>(() => apiClient.post(`${B}/candidates/${candidateId}/interviews`, body), 'Failed to schedule the interview'),
  createOffer: (candidateId: string, body: OfferInput) =>
    call<Offer>(() => apiClient.post(`${B}/candidates/${candidateId}/offers`, body), 'Failed to create the offer'),
  hire: (
    candidateId: string,
    body: { employeeCode?: string; joiningDate?: string; dateOfBirth?: string; gender?: string; currentAddress?: string; reportingManagerName?: string },
  ) =>
    call<{ employeeId: string; employeeCode: string; requisitionStatus: string }>(
      () => apiClient.post(`${B}/candidates/${candidateId}/hire`, body),
      'Failed to hire the candidate',
    ),

  interviews: (f: { candidateId?: string; status?: InterviewStatus[]; upcoming?: boolean } = {}) =>
    call<Interview[]>(
      () => apiClient.get(`${B}/interviews`, { params: { candidateId: f.candidateId, status: list(f.status), upcoming: f.upcoming ? 'true' : undefined } }),
      'Failed to load interviews',
    ),
  reschedule: (id: string, body: { scheduledAt: string; interviewer?: string; location?: string }) =>
    call<Interview>(() => apiClient.put(`${B}/interviews/${id}`, body), 'Failed to reschedule'),
  feedback: (id: string, body: { rating: number; recommendation: Recommendation; feedback: string }) =>
    call<Interview>(() => apiClient.post(`${B}/interviews/${id}/feedback`, body), 'Failed to record feedback'),
  closeInterview: (id: string, status: 'Cancelled' | 'No Show') =>
    call<Interview>(() => apiClient.post(`${B}/interviews/${id}/close`, { status }), 'Failed to update the interview'),

  offers: (status?: OfferStatus[]) =>
    call<Offer[]>(() => apiClient.get(`${B}/offers`, { params: { status: list(status) } }), 'Failed to load offers'),
  updateOffer: (id: string, body: Partial<OfferInput>) =>
    call<Offer>(() => apiClient.put(`${B}/offers/${id}`, body), 'Failed to save the offer'),
  offerAction: (id: string, action: 'send' | 'accept') =>
    call<Offer>(() => apiClient.post(`${B}/offers/${id}/${action}`), `Failed to ${action} the offer`),
  offerWithReason: (id: string, action: 'decline' | 'withdraw', reason: string) =>
    call<Offer>(() => apiClient.post(`${B}/offers/${id}/${action}`, { reason }), `Failed to ${action} the offer`),
};
