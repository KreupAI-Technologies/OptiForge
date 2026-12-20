/**
 * Employee self-service (hr/me): the signed-in employee's own profile, leave,
 * payslips, attendance, documents, certificate requests and training. The
 * backend resolves the employee from the session; nothing here sends an
 * employee id.
 */
import apiClient from '@/lib/api-client';

const BASE = '/hr/me';

export interface MyProfile {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  companyEmail: string | null;
  personalEmail: string | null;
  mobileNumber: string | null;
  alternateNumber: string | null;
  currentAddress: string | null;
  city: string | null;
  state: string | null;
  department: string | null;
  designation: string | null;
  reportingManager: string | null;
  employmentType: string | null;
  joiningDate: string | null;
  workLocation: string | null;
  status: string;
  emergencyContactName: string | null;
  emergencyContactRelation: string | null;
  emergencyContactPhone: string | null;
}

export type MyContactInput = Partial<
  Pick<
    MyProfile,
    | 'personalEmail'
    | 'mobileNumber'
    | 'alternateNumber'
    | 'currentAddress'
    | 'emergencyContactName'
    | 'emergencyContactRelation'
    | 'emergencyContactPhone'
  >
>;

export interface MyLeave {
  year: number;
  types: Array<{ id: string; code: string; name: string; isPaid: boolean; allowHalfDay: boolean; requiresDocument: boolean; minAdvanceNoticeDays: number | null }>;
  balances: Array<{ leaveTypeId: string; leaveType: string; allocated: number; used: number; pending: number; available: number; free: number; carriedForward: number }>;
  applications: Array<{
    id: string;
    applicationNumber: string;
    leaveTypeId: string;
    leaveType: string;
    fromDate: string;
    toDate: string;
    totalDays: number;
    reason: string;
    status: string;
    applicationDate: string | null;
    approvedBy: string | null;
    approvedOn: string | null;
    rejectionReason: string | null;
  }>;
}

export type LeaveDayPart = 'Full Day' | 'First Half' | 'Second Half';

export interface ApplyLeaveInput {
  leaveTypeId: string;
  fromDate: string;
  toDate: string;
  fromDatePeriod?: LeaveDayPart;
  toDatePeriod?: LeaveDayPart;
  reason: string;
  contactPhone?: string;
  handoverTo?: string;
  /** Attachments uploaded as MY_LEAVE_ATTACHMENT_TYPE on the caller's own employee id. */
  attachmentIds?: string[];
}

export interface MyPayslip {
  id: string;
  slipNumber: string;
  employeeName: string;
  employeeCode: string;
  designation: string | null;
  department: string | null;
  month: number;
  year: number;
  paymentDate: string;
  workingDays: number | null;
  presentDays: number | null;
  leaveDays: number | null;
  paidDays: number | null;
  lopDays: number | null;
  earnings: Array<{ component: string; amount: number | string }>;
  deductions: Array<{ component: string; amount: number | string }>;
  grossSalary: number | string;
  totalDeductions: number | string;
  netSalary: number | string;
  pfEmployeeContribution: number | string | null;
  esiEmployeeContribution: number | string | null;
  professionalTax: number | string | null;
  tds: number | string | null;
  status: string;
}

export interface MyAttendance {
  month: string;
  records: Array<{ id: string; date: string; status: string; checkInTime: string | null; checkOutTime: string | null; workingHours: number; overtimeHours: number; lateBy: number; remarks: string | null }>;
  summary: { present: number; halfDay: number; absent: number; onLeave: number; late: number; hours: number };
}

export interface MyDocument {
  id: string;
  title: string;
  docCategory: string;
  documentType: string | null;
  documentNumber: string | null;
  expiryDate: string | null;
  uploadedOn: string | null;
  status: string;
  fileName: string | null;
  fileSize: string | null;
  fileUrl: string | null;
  attachmentId: string | null;
  verifiedBy: string | null;
}

export interface MyCertificateRequest {
  id: string;
  recordType: string;
  requestDate: string | null;
  purpose: string | null;
  addressedTo: string | null;
  deliveryMode: string;
  status: string;
  approvedBy: string | null;
  rejectedReason: string | null;
  createdAt: string;
}

export interface MyTraining {
  enrollments: Array<{ id: string; programId: string | null; programTitle: string; category: string | null; status: string; startDate: string | null; endDate: string | null; progress: number | null; score: number | null; passed: boolean | null; mode: string | null }>;
  programs: Array<{ id: string; code: string; title: string; description: string | null; category: string | null; level: string | null; duration: number | null; mode: string | null; capacity: number | null; enrolled: number | null; nextBatch: string | null; certification: boolean }>;
}

/** A grievance the employee filed, as they see it (no HR working notes). */
export interface MyGrievance {
  id: string;
  caseNumber: string | null;
  category: string;
  priority: string;
  status: string;
  filedDate: string | null;
  targetResolutionDate: string | null;
  actualResolutionDate: string | null;
  resolutionDetails: string | null;
  isAnonymous: boolean;
}

/** A POSH complaint the employee filed: its stage and dates only. */
export interface MyPoshComplaint {
  id: string;
  complaintCode: string | null;
  subject: string;
  status: string;
  filingDate: string | null;
  inquiryStartDate: string | null;
  inquiryCompletionDate: string | null;
}

export interface MyConcerns {
  grievances: MyGrievance[];
  poshComplaints: MyPoshComplaint[];
}

export interface FileGrievanceInput {
  category: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  isAnonymous?: boolean;
}

export interface FilePoshComplaintInput {
  subject: string;
  description: string;
  respondentName?: string;
  respondentDepartment?: string;
  incidentDate?: string;
}

export const MY_DOCUMENT_ATTACHMENT_TYPE = 'hr-employee-document';
export const MY_LEAVE_ATTACHMENT_TYPE = 'hr-leave-document';

const get = async <T>(url: string, params?: Record<string, unknown>) => (await apiClient.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: unknown) => (await apiClient.post<T>(url, body ?? {})).data;
const put = async <T>(url: string, body: unknown) => (await apiClient.put<T>(url, body)).data;

export const MySelfServiceApi = {
  profile: () => get<MyProfile>(BASE),
  concerns: () => get<MyConcerns>(`${BASE}/concerns`),
  fileGrievance: (body: FileGrievanceInput) => post<MyGrievance>(`${BASE}/grievances`, body),
  filePoshComplaint: (body: FilePoshComplaintInput) => post<MyPoshComplaint>(`${BASE}/posh-complaints`, body),
  updateContact: (body: MyContactInput) => put<MyProfile>(`${BASE}/contact`, body),
  leave: () => get<MyLeave>(`${BASE}/leave`),
  applyLeave: (body: ApplyLeaveInput) => post<{ id: string; applicationNumber: string; status: string }>(`${BASE}/leave`, body),
  cancelLeave: (id: string, reason?: string) => post<{ id: string; status: string }>(`${BASE}/leave/${id}/cancel`, { reason }),
  payslips: () => get<MyPayslip[]>(`${BASE}/payslips`),
  attendance: (month?: string) => get<MyAttendance>(`${BASE}/attendance`, month ? { month } : undefined),
  documents: () => get<MyDocument[]>(`${BASE}/documents`),
  addDocument: (body: { title: string; docCategory: string; documentType?: string; documentNumber?: string; expiryDate?: string; attachmentId: string }) =>
    post<MyDocument>(`${BASE}/documents`, body),
  requests: () => get<MyCertificateRequest[]>(`${BASE}/requests`),
  addRequest: (body: { recordType: string; purpose: string; addressedTo?: string; deliveryMode?: string; includeBreakup?: boolean }) =>
    post<MyCertificateRequest>(`${BASE}/requests`, body),
  training: () => get<MyTraining>(`${BASE}/training`),
  enrol: (programId: string) => post<{ outcome: 'enrolled' | 'waitlisted' }>(`${BASE}/training/${programId}/enrol`),
};
