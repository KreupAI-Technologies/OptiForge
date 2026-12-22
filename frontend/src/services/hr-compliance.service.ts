// HR Compliance Service
// Handles all HR Compliance related API calls and data management

import apiClient from '@/lib/api-client';

// Real NestJS endpoints (apiClient: the session cookie travels with every call;
// the backend scopes every query to the signed-in company).
async function complianceRequest<T>(path: string, options?: { method?: string; body?: string }): Promise<T> {
  const method = (options?.method ?? 'GET').toLowerCase();
  const data = options?.body ? JSON.parse(options.body) : undefined;
  return call<T>(() => apiClient.request({ url: path, method, data }), `HR Compliance request failed (${path})`);
}

// ---- Record types for the newly-wired sections -----------------------------

export interface ComplianceCertificateRecord {
  id: string;
  companyId: string;
  certificateCode?: string;
  certificateName?: string;
  certificateType?: string;
  issuingAuthority?: string;
  certificateNumber?: string;
  issueDate?: string;
  validFrom?: string;
  validTo?: string;
  scope?: string;
  documentUrl?: string;
  description?: string;
  remarks?: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PolicyAcknowledgmentRecord {
  id: string;
  companyId: string;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  designation?: string;
  policyName?: string;
  policyVersion?: string;
  policyCategory?: string;
  assignedDate?: string;
  dueDate?: string;
  acknowledgmentDate?: string;
  acknowledgedVia?: string;
  remindersSent?: number;
  lastReminderDate?: string;
  remarks?: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PoshComplaintRecord {
  id: string;
  companyId: string;
  complaintCode?: string;
  subject?: string;
  description?: string;
  isAnonymous?: boolean;
  complainantName?: string;
  complainantEmployeeId?: string;
  complainantDepartment?: string;
  respondentName?: string;
  respondentEmployeeId?: string;
  respondentDepartment?: string;
  incidentDate?: string;
  filingDate?: string;
  severity?: string;
  assignedToName?: string;
  icMembersInvolved?: string;
  inquiryStartDate?: string;
  inquiryCompletionDate?: string;
  findings?: string;
  actionTaken?: string;
  remarks?: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RemediationPlanRecord {
  id: string;
  companyId: string;
  planCode?: string;
  planTitle?: string;
  description?: string;
  findingId?: string;
  findingCode?: string;
  auditName?: string;
  priority?: string;
  correctiveAction?: string;
  rootCause?: string;
  responsiblePersonName?: string;
  startDate?: string;
  targetCompletionDate?: string;
  actualCompletionDate?: string;
  progressPercent?: number;
  verificationNotes?: string;
  remarks?: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StatutoryReportSummary {
  companyId: string;
  totalFilings: number;
  totalAmount: number;
  byCategory: Array<{
    category: string;
    count: number;
    totalAmount: number;
    pending: number;
    filed: number;
    paid: number;
  }>;
  generatedAt: string;
}

// ============================================
// ENUMS
// ============================================

export enum ComplianceType {
  LABOR_LAW = 'labor_law',
  STATUTORY = 'statutory',
  LICENSE = 'license',
  POLICY = 'policy',
  SAFETY = 'safety',
  ENVIRONMENTAL = 'environmental',
}

export enum ComplianceStatus {
  COMPLIANT = 'compliant',
  NON_COMPLIANT = 'non_compliant',
  PENDING = 'pending',
  PARTIALLY_COMPLIANT = 'partially_compliant',
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ReturnType {
  PF = 'pf',
  ESI = 'esi',
  TDS = 'tds',
  PT = 'pt',
  LWF = 'lwf',
}

export enum ReturnStatus {
  PENDING = 'pending',
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  ACKNOWLEDGED = 'acknowledged',
  VERIFIED = 'verified',
  REVISED = 'revised',
}

export enum LicenseStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  EXPIRED = 'expired',
  SUSPENDED = 'suspended',
  CANCELLED = 'cancelled',
  UNDER_RENEWAL = 'under_renewal',
}

export enum GrievanceStatus {
  FILED = 'filed',
  ACKNOWLEDGED = 'acknowledged',
  UNDER_REVIEW = 'under_review',
  INVESTIGATING = 'investigating',
  HEARING = 'hearing',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  WITHDRAWN = 'withdrawn',
  ESCALATED = 'escalated',
}

export enum ViolationSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum AuditStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  FINDINGS_REVIEW = 'findings_review',
  REPORT_DRAFT = 'report_draft',
  COMPLETED = 'completed',
  CLOSED = 'closed',
}

export enum AlertSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

// ============================================
// INTERFACES
// ============================================

export interface ComplianceTracker {
  id: string;
  trackerCode: string;
  complianceName: string;
  description?: string;
  complianceType: string;
  category: string;
  subCategory?: string;
  jurisdiction?: string;
  applicableState?: string;
  governingBody?: string;
  actName?: string;
  sectionReference?: string;
  frequency: string;
  dueDate?: string;
  status: string;
  complianceStatus: string;
  lastComplianceDate?: string;
  nextDueDate?: string;
  riskLevel: string;
  penaltyType?: string;
  penaltyAmount?: number;
  responsiblePersonName?: string;
  responsibleDepartment?: string;
}

export interface LaborRegister {
  id: string;
  registerCode: string;
  registerName: string;
  description?: string;
  registerType: string;
  actReference?: string;
  formNumber?: string;
  maintenanceMode: string;
  status: string;
  lastEntryDate?: string;
  totalEntries: number;
  maintainedByName?: string;
}

export interface LaborRegisterEntry {
  id: string;
  entryCode: string;
  registerId: string;
  entryDate: string;
  entryType?: string;
  employeeId?: string;
  employeeName?: string;
  entryData: Record<string, any>;
  enteredByName: string;
  remarks?: string;
}

export interface ComplianceCalendarEvent {
  id: string;
  eventCode: string;
  eventTitle: string;
  eventDescription?: string;
  eventType: string;
  complianceType?: string;
  referenceName?: string;
  eventDate: string;
  priority: string;
  status: string;
  assignedToName?: string;
}

export interface StatutoryReturn {
  id: string;
  returnCode: string;
  returnType: string;
  returnName: string;
  formNumber?: string;
  periodType: string;
  fiscalYear: string;
  returnMonth?: number;
  returnQuarter?: number;
  periodStart: string;
  periodEnd: string;
  filingDueDate: string;
  paymentDueDate?: string;
  actualFilingDate?: string;
  actualPaymentDate?: string;
  employeeContribution?: number;
  employerContribution?: number;
  adminCharges?: number;
  totalAmount: number;
  amountPaid?: number;
  amountDue?: number;
  totalEmployees?: number;
  coveredEmployees?: number;
  status: string;
  acknowledgmentNumber?: string;
  challanNumber?: string;
  preparedByName?: string;
  submittedByName?: string;
}

export interface License {
  id: string;
  licenseCode: string;
  licenseName: string;
  description?: string;
  licenseType: string;
  category: string;
  issuingAuthority: string;
  licenseNumber?: string;
  registrationNumber?: string;
  validFrom: string;
  validTo: string;
  status: string;
  renewalStatus?: string;
  licenseFee?: number;
  renewalFee?: number;
  responsiblePersonName?: string;
  responsibleDepartment?: string;
}

export interface LicenseRenewal {
  id: string;
  renewalCode: string;
  licenseId: string;
  licenseName?: string;
  renewalFrom: string;
  renewalTo: string;
  applicationDate?: string;
  applicationNumber?: string;
  approvalDate?: string;
  totalFee?: number;
  status: string;
  newLicenseNumber?: string;
}

export interface LicenseInspection {
  id: string;
  inspectionCode: string;
  licenseId?: string;
  licenseName?: string;
  inspectionType: string;
  inspectionName: string;
  inspectingAuthority: string;
  inspectorName?: string;
  scheduledDate?: string;
  actualDate: string;
  overallResult?: string;
  findings?: Array<{
    area: string;
    finding: string;
    severity: string;
    recommendation: string;
  }>;
  followUpRequired: boolean;
  followUpDate?: string;
}

export interface ComplianceCertificate {
  id: string;
  certificateCode: string;
  certificateName: string;
  description?: string;
  certificateType: string;
  category: string;
  issuingAuthority: string;
  certificateNumber?: string;
  issueDate: string;
  validFrom: string;
  validTo?: string;
  isPermanent: boolean;
  status: string;
}

export interface PolicyViolation {
  id: string;
  violationCode: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  policyName: string;
  policyCategory: string;
  violationType: string;
  violationDate: string;
  reportedDate: string;
  description: string;
  reportedByName: string;
  isAnonymous: boolean;
  investigationRequired: boolean;
  investigationStatus?: string;
  status: string;
  severity: string;
  actionTaken?: string;
  disciplinaryActionId?: string;
}

export interface DisciplinaryAction {
  id: string;
  actionCode: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  reason: string;
  violationType: string;
  incidentDate?: string;
  actionType: string;
  actionSeverity: string;
  initiationDate: string;
  noticeDate?: string;
  hearingDate?: string;
  decisionDate?: string;
  effectiveDate?: string;
  showcauseIssued: boolean;
  hearingConducted: boolean;
  decision?: string;
  finalAction?: string;
  suspensionDays?: number;
  salaryDeduction?: number;
  status: string;
  appealFiled: boolean;
  hrRepName?: string;
}

export interface DiversityMetrics {
  id: string;
  metricCode: string;
  periodType: string;
  periodStart: string;
  periodEnd: string;
  fiscalYear: string;
  scope: string;
  departmentName?: string;
  totalEmployees: number;
  maleCount: number;
  femaleCount: number;
  otherGenderCount: number;
  ageUnder25: number;
  age25to34: number;
  age35to44: number;
  age45to54: number;
  age55plus: number;
  generalCategory: number;
  obcCategory: number;
  scCategory: number;
  stCategory: number;
  pwdCategory: number;
  genderDiversityPercent?: number;
  pwdPercent?: number;
  avgMaleSalary?: number;
  avgFemaleSalary?: number;
  payGapPercent?: number;
}

export interface EEOReport {
  id: string;
  reportCode: string;
  reportName: string;
  reportType: string;
  reportingPeriod: string;
  fiscalYear: string;
  periodStart: string;
  periodEnd: string;
  status: string;
  keyFindings?: Array<{
    finding: string;
    category: string;
    recommendation: string;
  }>;
  preparedByName?: string;
  preparedAt?: string;
  approvedByName?: string;
  approvedAt?: string;
}

export interface Grievance {
  id: string;
  grievanceCode: string;
  complainantId: string;
  complainantName: string;
  complainantDepartment?: string;
  isAnonymous: boolean;
  grievanceType: string;
  category: string;
  severity: string;
  subject: string;
  description: string;
  incidentDate?: string;
  againstEmployeeName?: string;
  againstDepartment?: string;
  filingDate: string;
  assignedToName?: string;
  investigationRequired: boolean;
  investigationStatus?: string;
  status: string;
  priority: string;
  resolutionType?: string;
  resolution?: string;
  resolutionDate?: string;
  complainantSatisfied?: boolean;
}

export interface POSHComplaint {
  id: string;
  complaintCode: string;
  complainantName: string;
  complainantDepartment?: string;
  isAnonymous: boolean;
  respondentName: string;
  respondentDepartment?: string;
  respondentType?: string;
  incidentDate: string;
  incidentLocation: string;
  incidentDescription: string;
  typeOfHarassment: string;
  frequency?: string;
  filingDate: string;
  icChairpersonName?: string;
  isValidComplaint?: boolean;
  conciliationRequested: boolean;
  inquiryStatus: string;
  inquiryStartDate?: string;
  inquiryEndDate?: string;
  complaintStatus: string;
  outcome?: string;
  actionRecommended?: string;
  actionTaken?: string;
  isTimelineCompliant: boolean;
}

export interface ComplianceAudit {
  id: string;
  auditCode: string;
  auditName: string;
  description?: string;
  auditType: string;
  auditCategory: string;
  auditYear: string;
  periodStart: string;
  periodEnd: string;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  auditorName: string;
  auditorOrganization?: string;
  areasAudited: string[];
  departments: string[];
  totalCheckpoints: number;
  compliantCount: number;
  nonCompliantCount: number;
  observationCount: number;
  criticalFindings: number;
  majorFindings: number;
  minorFindings: number;
  auditScore?: number;
  auditRating?: string;
  overallCompliance?: string;
  status: string;
  reportDate?: string;
}

export interface AuditFinding {
  id: string;
  findingCode: string;
  auditId: string;
  auditName?: string;
  findingTitle: string;
  findingDescription: string;
  findingType: string;
  category: string;
  areaAffected?: string;
  departmentAffected?: string;
  severity: string;
  riskLevel?: string;
  evidence?: string;
  rootCause?: string;
  complianceRequirement?: string;
  status: string;
  responsiblePersonName?: string;
  responsibleDepartment?: string;
  targetClosureDate?: string;
  actualClosureDate?: string;
}

export interface RemediationPlan {
  id: string;
  planCode: string;
  findingId: string;
  findingTitle?: string;
  planTitle: string;
  planDescription: string;
  correctiveActions: Array<{
    actionId: string;
    action: string;
    responsible: string;
    dueDate: string;
    status: string;
    completedDate?: string;
  }>;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate?: string;
  actualEndDate?: string;
  status: string;
  overallProgress: number;
  planOwnerName: string;
  planOwnerDepartment?: string;
  approvedByName?: string;
  effectivenessVerified: boolean;
}

export interface ComplianceAlert {
  id: string;
  alertCode: string;
  alertType: string;
  alertCategory: string;
  severity: string;
  alertTitle: string;
  alertMessage: string;
  alertDescription?: string;
  referenceType?: string;
  referenceName?: string;
  triggerDate: string;
  dueDate?: string;
  daysUntilDue?: number;
  daysOverdue?: number;
  status: string;
  acknowledgedByName?: string;
  acknowledgedAt?: string;
  actionRequired?: string;
  actionTaken?: string;
}

export interface ComplianceDashboard {
  summary: {
    totalCompliances: number;
    compliantCount: number;
    nonCompliantCount: number;
    pendingCount: number;
    complianceRate: number;
  };
  alerts: {
    activeAlerts: number;
    licensesExpiringSoon: number;
    pendingReturns: number;
    openGrievances: number;
    openAuditFindings: number;
  };
  upcomingDeadlines: ComplianceCalendarEvent[];
}

// ============================================
// BACKEND RECORDS -> VIEW MODELS
// ============================================
// The NestJS backend stores statutory compliance in a handful of tables
// (compliance registers / trackers, returns, licences, policy violations,
// disciplinary actions, grievances, audits, remediation plans). The views on
// the HR compliance page are derived from those records here.

type Row = Record<string, any>;

const todayIso = () => new Date().toISOString().slice(0, 10);
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const daysFromToday = (v: unknown) =>
  v ? Math.round((Date.parse(`${day(v)}T00:00:00Z`) - Date.parse(`${todayIso()}T00:00:00Z`)) / 86_400_000) : null;
const num = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v));
const code = (r: Row) => String(r.id ?? '').slice(0, 8).toUpperCase();
const norm = (s: unknown) => String(s ?? '').trim().toLowerCase();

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

const list = (path: string, params?: Record<string, string | undefined>) =>
  call<Row[] | { data?: Row[] }>(() => apiClient.get(path, { params }), 'Failed to load').then((r) =>
    Array.isArray(r) ? r : Array.isArray((r as any)?.data) ? (r as any).data : [],
  );

function trackerStatus(r: Row): string {
  const d = daysFromToday(r.nextDue);
  if (d !== null && d < 0) return 'non_compliant';
  if (norm(r.status) === 'compliant') return 'compliant';
  if (norm(r.status) === 'non_compliant' || norm(r.status) === 'overdue') return 'non_compliant';
  return 'pending';
}

export function toTracker(r: Row): ComplianceTracker {
  const d = daysFromToday(r.nextDue);
  return {
    id: r.id,
    trackerCode: r.formNumber || code(r),
    complianceName: r.registerName || r.requirement || 'Compliance item',
    description: r.requirement ?? undefined,
    complianceType: r.act || 'labour_law',
    category: r.applicability || r.act || 'Labour law',
    actName: r.act ?? undefined,
    frequency: r.frequency || 'one-time',
    dueDate: day(r.nextDue) || undefined,
    nextDueDate: day(r.nextDue) || undefined,
    lastComplianceDate: day(r.lastCompleted) || undefined,
    status: r.status || 'pending',
    complianceStatus: trackerStatus(r),
    riskLevel: d === null ? 'low' : d < 0 ? 'critical' : d <= 7 ? 'high' : d <= 30 ? 'medium' : 'low',
    responsiblePersonName: r.responsibility ?? undefined,
  };
}

export function toRegister(r: Row): LaborRegister {
  return {
    id: r.id,
    registerCode: r.formNumber || code(r),
    registerName: r.registerName || 'Register',
    description: r.requirement ?? undefined,
    registerType: r.format || 'register',
    actReference: r.act ?? undefined,
    formNumber: r.formNumber ?? undefined,
    maintenanceMode: r.format || 'manual',
    status: r.status || 'active',
    lastEntryDate: day(r.lastCompleted || r.lastUpdated) || undefined,
    totalEntries: Number(r.totalEntries ?? 0),
    maintainedByName: r.responsibility ?? undefined,
  };
}

const FILED = ['filed', 'filed_late'];

export function returnStatus(r: Row): string {
  const s = norm(r.status);
  if (FILED.includes(s)) return s;
  const d = daysFromToday(r.dueDate);
  return d !== null && d < 0 ? 'overdue' : s || 'pending';
}

export function toReturn(r: Row): StatutoryReturn {
  const t = norm(r.returnType) || 'pf';
  const total = num(r.totalContribution) ?? num(r.totalDeducted) ?? 0;
  const paid = num(r.totalPaid);
  return {
    id: r.id,
    returnCode: r.formType || `${t.toUpperCase()}-${code(r)}`,
    returnType: t,
    returnName: `${t.toUpperCase()} return`,
    formNumber: r.formType ?? undefined,
    periodType: r.quarter ? 'quarterly' : 'monthly',
    fiscalYear: r.financialYear || '',
    returnMonth: num(r.returnMonth),
    returnQuarter: num(String(r.quarter ?? '').replace(/\D/g, '')),
    periodStart: r.returnPeriod || r.returnMonth || '',
    periodEnd: r.returnPeriod || r.returnMonth || '',
    filingDueDate: day(r.dueDate),
    actualFilingDate: day(r.filingDate) || undefined,
    employeeContribution: num(r.employeeContribution),
    employerContribution: num(r.employerContribution),
    totalAmount: total,
    amountPaid: paid,
    amountDue: paid !== undefined ? Math.max(total - paid, 0) : total,
    totalEmployees: num(r.totalEmployees),
    coveredEmployees: num(r.coveredEmployees),
    status: returnStatus(r),
    acknowledgmentNumber: r.acknowledgmentNumber ?? undefined,
    challanNumber: r.challanNumber ?? undefined,
  };
}

export function licenceRenewalStatus(r: Row): string {
  if (norm(r.status) === 'renewal_in_progress') return 'in_progress';
  const d = daysFromToday(r.expiryDate);
  if (d === null) return 'not_due';
  if (d < 0) return 'overdue';
  return d <= 60 ? 'due_soon' : 'not_due';
}

export function toLicense(r: Row): License {
  const d = daysFromToday(r.expiryDate);
  const status = norm(r.status) === 'active' && d !== null && d < 0 ? 'expired' : r.status || 'active';
  return {
    id: r.id,
    licenseCode: r.applicationNumber || code(r),
    licenseName: r.name || 'Licence',
    licenseType: r.recordType || 'license',
    category: r.category || 'general',
    issuingAuthority: r.authority || '',
    licenseNumber: r.number ?? undefined,
    validFrom: day(r.issueDate),
    validTo: day(r.expiryDate),
    status,
    renewalStatus: licenceRenewalStatus(r),
    renewalFee: num(r.renewalCost),
    responsiblePersonName: r.assignedTo || r.contactPerson || undefined,
    responsibleDepartment: r.location ?? undefined,
  };
}

export function toViolation(r: Row): PolicyViolation {
  return {
    id: r.id,
    violationCode: code(r),
    employeeId: r.employeeId || '',
    employeeName: r.employeeName || '',
    employeeCode: '',
    department: r.department ?? undefined,
    policyName: r.policyName || '',
    policyCategory: r.category || '',
    violationType: r.violationType || '',
    violationDate: day(r.violationDate),
    reportedDate: day(r.reportedDate || r.createdAt),
    description: r.description || '',
    reportedByName: r.reportedBy || '',
    isAnonymous: false,
    investigationRequired: norm(r.status) === 'under_investigation',
    status: r.status || 'open',
    severity: r.severity || 'minor',
    actionTaken: r.actionTaken ?? undefined,
  };
}

export function toDisciplinary(r: Row): DisciplinaryAction {
  return {
    id: r.id,
    actionCode: code(r),
    employeeId: r.employeeId || '',
    employeeName: r.employeeName || '',
    employeeCode: '',
    department: r.department ?? undefined,
    reason: r.justification || r.description || '',
    violationType: r.violationCategory || '',
    incidentDate: day(r.incidentDate) || undefined,
    actionType: r.actionType || '',
    actionSeverity: r.severity || '',
    initiationDate: day(r.actionDate || r.createdAt),
    effectiveDate: day(r.suspensionStartDate || r.actionDate) || undefined,
    showcauseIssued: norm(r.actionType) === 'show_cause',
    hearingConducted: false,
    suspensionDays: num(String(r.suspensionDuration ?? '').replace(/\D/g, '')),
    status: r.status || 'active',
    appealFiled: !!r.appealStatus && !['none', ''].includes(norm(r.appealStatus)),
    hrRepName: r.issuedBy ?? undefined,
  };
}

export function toGrievance(r: Row): Grievance {
  const desc = String(r.description ?? '');
  return {
    id: r.id,
    grievanceCode: r.caseNumber || code(r),
    complainantId: r.employeeId || '',
    complainantName: r.employeeName || '',
    complainantDepartment: r.department ?? undefined,
    isAnonymous: !!r.isAnonymous,
    grievanceType: r.category || 'general',
    category: r.category || 'general',
    severity: r.severity || r.priority || 'medium',
    subject: desc.length > 70 ? `${desc.slice(0, 67)}...` : desc,
    description: desc,
    incidentDate: day(r.incidentDate) || undefined,
    againstEmployeeName: r.respondentName ?? undefined,
    againstDepartment: r.respondentDepartment ?? undefined,
    filingDate: day(r.filedDate || r.createdAt),
    assignedToName: r.assignedTo ?? undefined,
    investigationRequired: false,
    status: r.status || 'filed',
    priority: r.priority || 'medium',
    resolution: r.resolutionDetails ?? undefined,
    resolutionDate: day(r.actualResolutionDate) || undefined,
  };
}

export function toAudit(r: Row): ComplianceAudit {
  const findings = Number(r.findings ?? 0);
  const critical = Number(r.criticalFindings ?? 0);
  return {
    id: r.id,
    auditCode: r.auditId || code(r),
    auditName: r.title || 'Audit',
    auditType: r.auditType || 'internal',
    auditCategory: r.scope || r.auditType || 'compliance',
    auditYear: day(r.scheduledDate).slice(0, 4),
    periodStart: day(r.scheduledDate),
    periodEnd: day(r.completedDate || r.scheduledDate),
    plannedStartDate: day(r.scheduledDate),
    plannedEndDate: day(r.scheduledDate),
    actualEndDate: day(r.completedDate) || undefined,
    auditorName: r.auditor || '',
    areasAudited: r.scope ? [r.scope] : [],
    departments: [],
    totalCheckpoints: findings,
    compliantCount: 0,
    nonCompliantCount: findings,
    observationCount: 0,
    criticalFindings: critical,
    majorFindings: Math.max(findings - critical, 0),
    minorFindings: 0,
    auditScore: num(r.complianceScore),
    status: r.status || 'scheduled',
    reportDate: day(r.completedDate) || undefined,
  };
}

export function toFinding(p: RemediationPlanRecord): AuditFinding {
  return {
    id: p.id,
    findingCode: p.findingCode || p.planCode || p.id.slice(0, 8).toUpperCase(),
    auditId: p.findingId || '',
    auditName: p.auditName,
    findingTitle: p.planTitle || p.description || 'Finding',
    findingDescription: p.rootCause || p.description || '',
    findingType: 'non_compliance',
    category: 'compliance',
    severity: p.priority || 'medium',
    riskLevel: p.priority,
    status: p.status,
    responsiblePersonName: p.responsiblePersonName,
    targetClosureDate: p.targetCompletionDate,
    actualClosureDate: p.actualCompletionDate,
  };
}

interface BackendAlert {
  id: string;
  kind: string;
  recordId: string;
  severity: string;
  title: string;
  detail: string;
  dueDate: string | null;
  subType?: string;
}

const ALERT_ACTION: Record<string, string> = {
  licence: 'Start or complete the licence renewal',
  return: 'File the return and record the challan',
  grievance: 'Resolve the grievance',
  register: 'Update the register and mark it done',
  audit: 'Complete the audit and record its findings',
};

export function toAlert(a: BackendAlert): ComplianceAlert {
  const d = daysFromToday(a.dueDate);
  return {
    id: a.id,
    alertCode: (a.kind ?? '').toUpperCase(),
    alertType: a.kind,
    alertCategory: a.kind,
    severity: a.severity,
    alertTitle: a.title,
    alertMessage: a.detail,
    referenceType: a.subType ?? a.kind,
    referenceName: a.recordId,
    triggerDate: todayIso(),
    dueDate: a.dueDate ?? undefined,
    daysUntilDue: d !== null && d > 0 ? d : undefined,
    daysOverdue: d !== null && d < 0 ? -d : undefined,
    status: 'active',
    actionRequired: ALERT_ACTION[a.kind],
  };
}

function ageOn(dob: unknown): number | null {
  if (!dob) return null;
  const b = new Date(String(dob));
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--;
  return age;
}

/** Workforce diversity as of today, from the active employee master. */
export function diversityFromEmployees(employees: Row[]): DiversityMetrics {
  const active = employees.filter((e) => !['resigned', 'terminated', 'retired', 'inactive'].includes(norm(e.status)));
  const g = (v: string) => active.filter((e) => norm(e.gender) === v).length;
  const ages = active.map((e) => ageOn(e.dateOfBirth));
  const band = (lo: number, hi: number) => ages.filter((a) => a !== null && a >= lo && a <= hi).length;
  const total = active.length;
  const female = g('female');
  const today = todayIso();
  return {
    id: `workforce-${today}`,
    metricCode: 'WORKFORCE',
    periodType: 'snapshot',
    periodStart: today,
    periodEnd: today,
    fiscalYear: today.slice(0, 4),
    scope: 'company',
    totalEmployees: total,
    maleCount: g('male'),
    femaleCount: female,
    otherGenderCount: g('other'),
    ageUnder25: band(0, 24),
    age25to34: band(25, 34),
    age35to44: band(35, 44),
    age45to54: band(45, 54),
    age55plus: band(55, 200),
    generalCategory: 0,
    obcCategory: 0,
    scCategory: 0,
    stCategory: 0,
    pwdCategory: 0,
    genderDiversityPercent: total ? (female / total) * 100 : 0,
  };
}

// ============================================
// SERVICE CLASS
// ============================================

export class HRComplianceService {
  // ---- views derived from backend records -----------------------------------

  static async getComplianceTrackers(): Promise<ComplianceTracker[]> {
    return (await list('/hr/compliance-registers', { entryType: 'tracker' })).map(toTracker);
  }

  static async getLaborRegisters(): Promise<LaborRegister[]> {
    return (await list('/hr/compliance-registers', { entryType: 'register' })).map(toRegister);
  }

  static async getStatutoryReturns(): Promise<StatutoryReturn[]> {
    return (await list('/hr/compliance-returns')).map(toReturn);
  }

  static async getLicenses(): Promise<License[]> {
    return (await list('/hr/compliance-licenses', { recordType: 'license' })).map(toLicense);
  }

  static async getPolicyViolations(): Promise<PolicyViolation[]> {
    return (await list('/hr/policy-violations')).map(toViolation);
  }

  static async getDisciplinaryActions(): Promise<DisciplinaryAction[]> {
    return (await list('/hr/disciplinary-actions')).map(toDisciplinary);
  }

  static async getGrievances(): Promise<Grievance[]> {
    return (await list('/hr/grievances', { caseType: 'grievance' })).map(toGrievance);
  }

  static async getComplianceAudits(): Promise<ComplianceAudit[]> {
    return (await list('/hr/compliance-audits')).map(toAudit);
  }

  static async getAuditFindings(): Promise<AuditFinding[]> {
    return (await HRComplianceService.getRemediationPlans()).map(toFinding);
  }

  static async getComplianceAlerts(): Promise<ComplianceAlert[]> {
    const rows = await call<BackendAlert[]>(() => apiClient.get('/hr/compliance/alerts'), 'Failed to load alerts');
    return (Array.isArray(rows) ? rows : []).map(toAlert);
  }

  static async getDiversityMetrics(): Promise<DiversityMetrics[]> {
    return [diversityFromEmployees(await list('/hr/employees'))];
  }

  /** Upcoming filing / renewal / register dates, soonest first. */
  static async getComplianceCalendarEvents(): Promise<ComplianceCalendarEvent[]> {
    const [returns, licences, trackers] = await Promise.all([
      list('/hr/compliance-returns'),
      list('/hr/compliance-licenses', { recordType: 'license' }),
      list('/hr/compliance-registers', { entryType: 'tracker' }),
    ]);
    const prio = (d: string) => {
      const n = daysFromToday(d);
      return n === null ? 'low' : n < 0 ? 'critical' : n <= 7 ? 'high' : n <= 30 ? 'medium' : 'low';
    };
    const events: ComplianceCalendarEvent[] = [];
    for (const r of returns) {
      if (!r.dueDate || FILED.includes(norm(r.status))) continue;
      events.push({ id: `return:${r.id}`, eventCode: String(r.returnType ?? '').toUpperCase(), eventTitle: `${String(r.returnType ?? '').toUpperCase()} return ${r.returnPeriod ?? r.returnMonth ?? ''}`.trim(), eventType: 'filing', complianceType: r.returnType, referenceName: r.establishment ?? undefined, eventDate: day(r.dueDate), priority: prio(r.dueDate), status: returnStatus(r) });
    }
    for (const l of licences) {
      if (!l.expiryDate || norm(l.status) === 'cancelled') continue;
      const n = daysFromToday(l.expiryDate);
      if (n !== null && n > 90) continue;
      events.push({ id: `licence:${l.id}`, eventCode: 'LICENCE', eventTitle: `${l.name ?? 'Licence'} expires`, eventType: 'renewal', referenceName: l.authority ?? undefined, eventDate: day(l.expiryDate), priority: prio(l.expiryDate), status: licenceRenewalStatus(l) });
    }
    for (const t of trackers) {
      if (!t.nextDue) continue;
      events.push({ id: `tracker:${t.id}`, eventCode: 'COMPLIANCE', eventTitle: t.registerName ?? 'Compliance item', eventType: 'compliance', referenceName: t.act ?? undefined, eventDate: day(t.nextDue), priority: prio(t.nextDue), status: trackerStatus(t), assignedToName: t.responsibility ?? undefined });
    }
    return events.sort((a, b) => (a.eventDate ?? '').localeCompare(b.eventDate ?? ''));
  }

  static async getDashboard(): Promise<ComplianceDashboard> {
    const [trackers, returns, licences, grievances, findings, alerts, events] = await Promise.all([
      HRComplianceService.getComplianceTrackers(),
      HRComplianceService.getStatutoryReturns(),
      HRComplianceService.getLicenses(),
      HRComplianceService.getGrievances(),
      HRComplianceService.getAuditFindings().catch(() => [] as AuditFinding[]),
      HRComplianceService.getComplianceAlerts(),
      HRComplianceService.getComplianceCalendarEvents(),
    ]);
    const compliant = trackers.filter((t) => t.complianceStatus === 'compliant').length;
    const nonCompliant = trackers.filter((t) => t.complianceStatus === 'non_compliant').length;
    return {
      summary: {
        totalCompliances: trackers.length,
        compliantCount: compliant,
        nonCompliantCount: nonCompliant,
        pendingCount: trackers.length - compliant - nonCompliant,
        complianceRate: trackers.length ? Math.round((compliant / trackers.length) * 100) : 0,
      },
      alerts: {
        activeAlerts: alerts.length,
        licensesExpiringSoon: licences.filter((l) => ['due_soon', 'overdue'].includes(l.renewalStatus ?? '')).length,
        pendingReturns: returns.filter((r) => !FILED.includes(r.status)).length,
        openGrievances: grievances.filter((g) => !['resolved', 'closed', 'withdrawn'].includes(g.status)).length,
        openAuditFindings: findings.filter((f) => !['completed', 'closed', 'verified'].includes(f.status)).length,
      },
      upcomingDeadlines: events.filter((e) => (daysFromToday(e.eventDate) ?? 0) >= 0).slice(0, 5),
    };
  }

  // ---- workflow actions (hr/compliance/*) -----------------------------------

  static fileReturn(id: string, body: { filingDate: string; challanNumber?: string; acknowledgmentNumber?: string; totalPaid?: number; remarks?: string }) {
    return call<Row>(() => apiClient.post(`/hr/compliance/returns/${id}/file`, body), 'Failed to file the return');
  }

  static startLicenceRenewal(id: string, body: { applicationNumber?: string; renewalCost?: number; submissionDeadline?: string; assignedTo?: string }) {
    return call<Row>(() => apiClient.post(`/hr/compliance/licenses/${id}/renewal`, body), 'Failed to start the renewal');
  }

  static completeLicenceRenewal(id: string, body: { newExpiryDate: string; number?: string }) {
    return call<Row>(() => apiClient.post(`/hr/compliance/licenses/${id}/renewed`, body), 'Failed to record the renewal');
  }

  static reportViolation(body: Row) {
    return call<Row>(() => apiClient.post('/hr/policy-violations', { ...body, status: 'open', reportedDate: todayIso() }), 'Failed to report the violation');
  }

  static takeViolationAction(id: string, body: { actionType: string; justification: string; suspensionStartDate?: string; suspensionEndDate?: string }) {
    return call<{ violation: Row; action: Row }>(() => apiClient.post(`/hr/compliance/violations/${id}/action`, body), 'Failed to record the action');
  }

  static dismissViolation(id: string, resolutionDetails: string) {
    return call<Row>(() => apiClient.post(`/hr/compliance/violations/${id}/dismiss`, { resolutionDetails }), 'Failed to dismiss the report');
  }

  static fileGrievance(body: { employeeName: string; employeeId?: string; department?: string; category: string; description: string; priority: string; isAnonymous?: boolean }) {
    return call<Row>(() => apiClient.post('/hr/compliance/grievances', body), 'Failed to file the grievance');
  }

  static acknowledgeGrievance(id: string, assignedTo: string) {
    return call<Row>(() => apiClient.post(`/hr/compliance/grievances/${id}/acknowledge`, { assignedTo }), 'Failed to acknowledge');
  }

  static resolveGrievance(id: string, resolutionDetails: string) {
    return call<Row>(() => apiClient.post(`/hr/compliance/grievances/${id}/resolve`, { resolutionDetails }), 'Failed to resolve');
  }

  static completeRegister(id: string, completedOn: string) {
    return call<Row>(() => apiClient.post(`/hr/compliance/registers/${id}/complete`, { completedOn }), 'Failed to update');
  }

  static completeAudit(id: string, body: { findings: number; criticalFindings: number; complianceScore: number; nextAuditDue?: string }) {
    return call<Row>(() => apiClient.post(`/hr/compliance/audits/${id}/complete`, body), 'Failed to complete the audit');
  }

  // ==========================================================================
  // Real domain-backend endpoints (NestJS) for HR Compliance sections
  // ==========================================================================

  // ---- Compliance Certificates (hr/compliance-certificates) ----------------
  static getComplianceCertificates(status?: string): Promise<ComplianceCertificateRecord[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return complianceRequest<ComplianceCertificateRecord[]>(`/hr/compliance-certificates${q}`);
  }

  static createComplianceCertificate(
    payload: Partial<ComplianceCertificateRecord>,
  ): Promise<ComplianceCertificateRecord> {
    return complianceRequest<ComplianceCertificateRecord>('/hr/compliance-certificates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static updateComplianceCertificateStatus(
    id: string,
    status: string,
  ): Promise<ComplianceCertificateRecord> {
    return complianceRequest<ComplianceCertificateRecord>(`/hr/compliance-certificates/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  // ---- Policy Acknowledgments (hr/policy-acknowledgments) -------------------
  static getPolicyAcknowledgments(status?: string): Promise<PolicyAcknowledgmentRecord[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return complianceRequest<PolicyAcknowledgmentRecord[]>(`/hr/policy-acknowledgments${q}`);
  }

  static createPolicyAcknowledgment(
    payload: Partial<PolicyAcknowledgmentRecord>,
  ): Promise<PolicyAcknowledgmentRecord> {
    return complianceRequest<PolicyAcknowledgmentRecord>('/hr/policy-acknowledgments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static updatePolicyAcknowledgmentStatus(
    id: string,
    status: string,
  ): Promise<PolicyAcknowledgmentRecord> {
    return complianceRequest<PolicyAcknowledgmentRecord>(`/hr/policy-acknowledgments/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  // ---- POSH Complaints (hr/posh-complaints) --------------------------------
  static getPoshComplaints(status?: string): Promise<PoshComplaintRecord[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return complianceRequest<PoshComplaintRecord[]>(`/hr/posh-complaints${q}`);
  }

  static createPoshComplaint(payload: Partial<PoshComplaintRecord>): Promise<PoshComplaintRecord> {
    return complianceRequest<PoshComplaintRecord>('/hr/posh-complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static updatePoshComplaintStatus(id: string, status: string): Promise<PoshComplaintRecord> {
    return complianceRequest<PoshComplaintRecord>(`/hr/posh-complaints/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  // ---- Remediation Plans (hr/remediation-plans) ----------------------------
  static getRemediationPlans(status?: string): Promise<RemediationPlanRecord[]> {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    return complianceRequest<RemediationPlanRecord[]>(`/hr/remediation-plans${q}`);
  }

  static createRemediationPlan(
    payload: Partial<RemediationPlanRecord>,
  ): Promise<RemediationPlanRecord> {
    return complianceRequest<RemediationPlanRecord>('/hr/remediation-plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  static updateRemediationPlanStatus(id: string, status: string): Promise<RemediationPlanRecord> {
    return complianceRequest<RemediationPlanRecord>(`/hr/remediation-plans/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }

  // ---- Statutory Reports aggregate (hr/statutory-filings/summary) -----------
  static getStatutoryReportSummary(): Promise<StatutoryReportSummary> {
    return complianceRequest<StatutoryReportSummary>('/hr/statutory-filings/summary');
  }
}

export default HRComplianceService;
