/**
 * Employee exits over /hr/exits: resignation -> acceptance by another user ->
 * clearance (IT, HR, Finance, Admin, Manager) -> exit interview -> full &
 * final settlement (calculated, approved by another user, paid once cleared)
 * -> exit documents -> exit, which marks the employee resigned.
 */
import apiClient from '@/lib/api-client';

export type ResignationStatus = 'submitted' | 'accepted' | 'rejected' | 'withdrawn' | 'early_release_requested' | 'exited';
export type ExitStage = ResignationStatus | 'clearance' | 'settlement' | 'ready_to_exit';
export type ExitDepartment = 'IT' | 'HR' | 'Finance' | 'Admin' | 'Manager';
export type ExitDocumentType = 'relieving_letter' | 'experience_certificate' | 'service_certificate';

export const EXIT_DEPARTMENTS: ExitDepartment[] = ['IT', 'HR', 'Finance', 'Admin', 'Manager'];
export const DEPT_KEY: Record<ExitDepartment, 'it' | 'hr' | 'finance' | 'admin' | 'manager'> = {
  IT: 'it',
  HR: 'hr',
  Finance: 'finance',
  Admin: 'admin',
  Manager: 'manager',
};
export const DOCUMENT_TYPES: Record<ExitDocumentType, string> = {
  relieving_letter: 'Relieving Letter',
  experience_certificate: 'Experience Certificate',
  service_certificate: 'Service Certificate',
};
export const RESIGNATION_REASONS: Record<string, string> = {
  better_opportunity: 'Better opportunity',
  personal: 'Personal reasons',
  relocation: 'Relocation',
  health: 'Health',
  higher_studies: 'Higher studies',
  compensation: 'Compensation',
  work_environment: 'Work environment',
  retirement: 'Retirement',
  other: 'Other',
};
export const STAGE_LABEL: Record<ExitStage, string> = {
  submitted: 'Awaiting acceptance',
  early_release_requested: 'Early release requested',
  accepted: 'Accepted',
  clearance: 'In clearance',
  settlement: 'Settlement pending',
  ready_to_exit: 'Ready to exit',
  exited: 'Exited',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export interface ClearanceItem {
  id: string;
  department: ExitDepartment;
  itemName: string;
  description?: string;
  isMandatory: boolean;
  status: 'pending' | 'completed' | 'not_applicable';
  completedAt?: string;
  completedBy?: string;
  remarks?: string;
}

export interface AssetReturn {
  id: string;
  assetType: string;
  assetName: string;
  assetTag?: string;
  serialNumber?: string;
  condition?: string;
  status: 'pending' | 'returned' | 'damaged' | 'not_returned';
  returnedAt?: string;
  receivedBy?: string;
  recoveryAmount?: string | number | null;
  remarks?: string;
}

export interface Clearance {
  id: string;
  clearanceNumber: string;
  status: 'in_progress' | 'completed' | 'on_hold';
  lastWorkingDay: string;
  itClearance: boolean; itClearedBy?: string; itClearedAt?: string;
  hrClearance: boolean; hrClearedBy?: string; hrClearedAt?: string;
  financeClearance: boolean; financeClearedBy?: string; financeClearedAt?: string;
  adminClearance: boolean; adminClearedBy?: string; adminClearedAt?: string;
  managerClearance: boolean; managerClearedBy?: string; managerClearedAt?: string;
  allClearedAt?: string;
  clearanceItems?: ClearanceItem[];
  assetReturns?: AssetReturn[];
}

export interface ExitInterview {
  id: string;
  interviewNumber: string;
  scheduledDate: string;
  actualDate?: string;
  interviewerName?: string;
  status: 'scheduled' | 'completed' | 'no_show' | 'cancelled';
  reasonForLeaving?: string;
  jobSatisfaction?: number;
  managementRating?: number;
  workEnvironment?: number;
  careerGrowth?: number;
  compensation?: number;
  workLifeBalance?: number;
  overallExperience?: number;
  likedMost?: string;
  likedLeast?: string;
  suggestions?: string;
  wouldRecommend?: boolean;
  wouldRejoin?: boolean;
  newEmployer?: string;
  newRole?: string;
  detailedFeedback?: string;
}

type Money = string | number;
export interface Settlement {
  id: string;
  settlementNumber: string;
  status: 'pending' | 'pending_approval' | 'approved' | 'paid';
  salaryDue: Money;
  leaveEncashment: Money;
  leaveBalance: number;
  leaveEncashDays: number;
  bonus: Money;
  gratuity: Money;
  gratuityYears: Money;
  otherEarnings: Money;
  totalEarnings: Money;
  noticePeriodRecovery: Money;
  shortfallDays: number;
  loanRecovery: Money;
  advanceRecovery: Money;
  assetRecovery: Money;
  taxDeduction: Money;
  otherDeductions: Money;
  totalDeductions: Money;
  netPayable: Money;
  calculatedAt?: string;
  calculatedBy?: string;
  approvedAt?: string;
  approvedBy?: string;
  paymentDate?: string;
  paymentMode?: string;
  paymentReference?: string;
  remarks?: string;
  otherEarningsDetails?: { salaryDays?: number; daysInMonth?: number; monthlyGross?: number; monthlyBasic?: number; noticeWaived?: boolean };
}

export interface ExitDocument {
  id: string;
  documentNumber: string;
  documentType: ExitDocumentType;
  documentName: string;
  status: 'generated' | 'delivered';
  generatedAt?: string;
  generatedBy?: string;
  deliveryMode?: string;
  deliveredAt?: string;
  trackingNumber?: string;
}

export interface Exit {
  id: string;
  resignationNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  resignationDate: string;
  requestedLastDay: string;
  approvedLastDay?: string;
  lastWorkingDay: string;
  daysToLastDay: number;
  noticePeriodDays: number;
  noticePeriodServed?: number;
  shortfallDays?: number;
  resignationReason: string;
  reasonDetails?: string;
  status: ResignationStatus;
  stage: ExitStage;
  hrApprovedBy?: string;
  hrApprovalDate?: string;
  hrComments?: string;
  earlyReleaseRequested: boolean;
  earlyReleaseDate?: string;
  earlyReleaseReason?: string;
  earlyReleaseApproved?: boolean | null;
  earlyReleaseApprovedBy?: string;
  resignationLetterUrl?: string;
  clearance?: Clearance | null;
  exitInterview?: ExitInterview | null;
  settlement?: Settlement | null;
  exitDocuments: ExitDocument[];
  createdAt: string;
  updatedAt: string;
}

export interface ExitSummary {
  pendingAcceptance: number;
  earlyReleaseRequests: number;
  inClearance: number;
  settlementPending: number;
  readyToExit: number;
  exitedThisYear: number;
  leavingIn30Days: number;
}

export interface DocumentData {
  document: ExitDocument;
  employee: { name: string; code: string; designation?: string; department?: string; joiningDate?: string };
  lastWorkingDay: string;
  resignationDate: string;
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

const B = '/hr/exits';
const post = (path: string, body: unknown, f: string) => call<Exit>(() => apiClient.post(`${B}/${path}`, body), f);
const put = (path: string, body: unknown, f: string) => call<Exit>(() => apiClient.put(`${B}/${path}`, body), f);

export const exitsService = {
  summary: () => call<ExitSummary>(() => apiClient.get(`${B}/summary`), 'Failed to load the summary'),
  list: (f: { status?: string[]; stage?: string[]; search?: string } = {}) =>
    call<Exit[]>(
      () =>
        apiClient.get(B, {
          params: { status: f.status?.join(',') || undefined, stage: f.stage?.join(',') || undefined, search: f.search || undefined },
        }),
      'Failed to load exits',
    ),
  get: (id: string) => call<Exit>(() => apiClient.get(`${B}/${id}`), 'Exit not found'),
  submit: (body: {
    employeeId: string;
    resignationDate?: string;
    requestedLastDay?: string;
    noticePeriodDays?: number;
    resignationReason: string;
    reasonDetails?: string;
    resignationLetterUrl?: string;
  }) => call<Exit>(() => apiClient.post(B, body), 'Failed to submit the resignation'),
  accept: (id: string, body: { approvedLastDay?: string; comments?: string }) => post(`${id}/approve`, body, 'Failed to accept'),
  reject: (id: string, comments: string) => post(`${id}/reject`, { comments }, 'Failed to reject'),
  withdraw: (id: string, reason?: string) => post(`${id}/withdraw`, { reason }, 'Failed to withdraw'),
  requestEarlyRelease: (id: string, body: { earlyReleaseDate: string; reason: string }) =>
    post(`${id}/early-release`, body, 'Failed to request early release'),
  decideEarlyRelease: (id: string, approve: boolean) => post(`${id}/early-release/approval`, { approve }, 'Failed to record the decision'),
  addClearanceItem: (id: string, body: { department: ExitDepartment; itemName: string; description?: string; isMandatory?: boolean }) =>
    post(`${id}/clearance/items`, body, 'Failed to add the item'),
  updateClearanceItem: (id: string, itemId: string, body: { status: ClearanceItem['status']; remarks?: string }) =>
    put(`${id}/clearance/items/${itemId}`, body, 'Failed to update the item'),
  addAsset: (id: string, body: { assetType: string; assetName: string; assetTag?: string; serialNumber?: string }) =>
    post(`${id}/clearance/assets`, body, 'Failed to add the asset'),
  recordAsset: (id: string, assetId: string, body: { status: 'returned' | 'damaged' | 'not_returned'; recoveryAmount?: number; remarks?: string }) =>
    put(`${id}/clearance/assets/${assetId}`, body, 'Failed to record the return'),
  signOff: (id: string, department: ExitDepartment, remarks?: string) =>
    post(`${id}/clearance/sign-off`, { department, remarks }, 'Failed to sign off'),
  scheduleInterview: (id: string, body: { scheduledDate: string; interviewerName?: string }) =>
    post(`${id}/interview`, body, 'Failed to schedule the interview'),
  recordInterview: (id: string, body: Partial<ExitInterview>) => put(`${id}/interview`, body, 'Failed to save the interview'),
  closeInterview: (id: string, status: 'no_show' | 'cancelled') => post(`${id}/interview/close`, { status }, 'Failed to update the interview'),
  calculate: (
    id: string,
    body: {
      salaryDays?: number;
      leaveEncashDays?: number;
      bonus?: number;
      otherEarnings?: number;
      loanRecovery?: number;
      advanceRecovery?: number;
      taxDeduction?: number;
      otherDeductions?: number;
      waiveNoticeRecovery?: boolean;
      remarks?: string;
    },
  ) => post(`${id}/settlement/calculate`, body, 'Failed to calculate the settlement'),
  approveSettlement: (id: string) => post(`${id}/settlement/approve`, {}, 'Failed to approve the settlement'),
  paySettlement: (id: string, body: { paymentDate?: string; paymentMode: string; paymentReference: string }) =>
    post(`${id}/settlement/pay`, body, 'Failed to record the payment'),
  generateDocument: (id: string, documentType: ExitDocumentType) => post(`${id}/documents`, { documentType }, 'Failed to issue the document'),
  documentData: (id: string, docId: string) => call<DocumentData>(() => apiClient.get(`${B}/${id}/documents/${docId}`), 'Document not found'),
  deliverDocument: (id: string, docId: string, body: { deliveryMode: string; trackingNumber?: string }) =>
    post(`${id}/documents/${docId}/deliver`, body, 'Failed to mark delivered'),
  complete: (id: string) => post(`${id}/complete`, {}, 'Failed to complete the exit'),
};
