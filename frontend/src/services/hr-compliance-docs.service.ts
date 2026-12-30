// HR Compliance & Documents Service
// Wires the orphan (previously mock-only) pages under /hr/compliance/* and
// /hr/documents/* to the NestJS domain backend. Plain fetch, mirrors the
// pattern used by hr-shifts.service.ts.

import { sessionFetch } from '@/lib/session';
import { HRComplianceService } from './hr-compliance.service';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function getJson<T>(path: string): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

async function putJson<T>(path: string, body: unknown): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

const qs = (companyId: string, extra?: Record<string, string | undefined>) => {
  const params = new URLSearchParams({ companyId });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) params.set(k, v);
    }
  }
  return params.toString();
};

export interface ComplianceLicense {
  id: string;
  companyId: string;
  recordType?: string;
  name?: string;
  number?: string;
  authority?: string;
  category?: string;
  status?: string;
  location?: string;
  applicableTo?: string;
  issueDate?: string;
  expiryDate?: string;
  renewalFrequency?: string;
  lastRenewalDate?: string;
  contactPerson?: string;
  validUntil?: string;
  relatedLicense?: string;
  documentUrl?: string;
  verifiedBy?: string;
  verificationDate?: string;
  renewalDueDate?: string;
  priority?: string;
  assignedTo?: string;
  renewalCost?: number;
  documentsRequired?: string[];
  submissionDeadline?: string;
  applicationNumber?: string;
  newExpiryDate?: string;
  remarks?: string;
}

export interface ComplianceReturn {
  id: string;
  companyId: string;
  returnType?: string;
  returnMonth?: string;
  returnPeriod?: string;
  quarter?: string;
  financialYear?: string;
  establishment?: string;
  state?: string;
  branch?: string;
  registrationNumber?: string;
  formType?: string;
  dueDate?: string;
  filingDate?: string;
  status?: string;
  totalEmployees?: number;
  coveredEmployees?: number;
  totalDeductees?: number;
  grossWages?: number;
  grossSalary?: number;
  employeeContribution?: number;
  employerContribution?: number;
  totalContribution?: number;
  totalDeducted?: number;
  totalPaid?: number;
  challanNumber?: string;
  challanDate?: string;
  acknowledgmentNumber?: string;
  challanDetails?: any;
  remarks?: string;
}

export interface DisciplinaryAction {
  id: string;
  companyId: string;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  designation?: string;
  actionType?: string;
  violationCategory?: string;
  incidentDate?: string;
  actionDate?: string;
  issuedBy?: string;
  severity?: string;
  description?: string;
  justification?: string;
  witnessList?: string[];
  evidenceDocuments?: string[];
  employeeStatement?: string;
  suspensionDuration?: string;
  suspensionStartDate?: string;
  suspensionEndDate?: string;
  isPaid?: boolean;
  appealStatus?: string;
  appealDeadline?: string;
  appealFiledDate?: string;
  appealReviewedBy?: string;
  appealOutcome?: string;
  status?: string;
  effectiveUntil?: string;
  remarks?: string;
}

export interface PolicyViolation {
  id: string;
  companyId: string;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  designation?: string;
  policyName?: string;
  violationType?: string;
  category?: string;
  severity?: string;
  violationDate?: string;
  reportedDate?: string;
  reportedBy?: string;
  description?: string;
  actionTaken?: string;
  status?: string;
  remarks?: string;
  meta?: any;
}

export interface ComplianceRegister {
  id: string;
  companyId: string;
  entryType?: string;
  registerName?: string;
  act?: string;
  formNumber?: string;
  requirement?: string;
  applicability?: string;
  frequency?: string;
  responsibility?: string;
  lastUpdated?: string;
  lastCompleted?: string;
  nextDue?: string;
  status?: string;
  totalEntries?: number;
  format?: string;
  retentionPeriod?: string;
  documents?: string[];
  penalties?: string;
}

export interface ComplianceAudit {
  id: string;
  companyId: string;
  auditId?: string;
  title?: string;
  auditType?: string;
  scope?: string[];
  auditor?: string;
  scheduledDate?: string;
  completedDate?: string;
  status?: string;
  findings?: number;
  criticalFindings?: number;
  complianceScore?: number;
  nextAuditDue?: string;
}

export interface HrGrievance {
  id: string;
  companyId: string;
  caseType?: string;
  caseNumber?: string;
  filedDate?: string;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  category?: string;
  subcategory?: string;
  description?: string;
  priority?: string;
  status?: string;
  assignedTo?: string;
  targetResolutionDate?: string;
  actualResolutionDate?: string;
  resolutionDetails?: string;
  employeeSatisfaction?: string;
  isAnonymous?: boolean;
  witnesses?: string[];
  evidenceProvided?: boolean;
  complainantDetails?: string;
  respondentName?: string;
  respondentDesignation?: string;
  respondentDepartment?: string;
  incidentDate?: string;
  incidentLocation?: string;
  severity?: string;
  icAssigned?: string;
  targetCompletionDate?: string;
  actualCompletionDate?: string;
  actionTaken?: string;
  confidential?: boolean;
  remarks?: string;
}

export interface HrDocument {
  id: string;
  companyId: string;
  docCategory?: string;
  documentType?: string;
  documentNumber?: string;
  title?: string;
  issuingAuthority?: string;
  issueDate?: string;
  expiryDate?: string;
  uploadedOn?: string;
  uploadedBy?: string;
  status?: string;
  fileName?: string;
  fileSize?: string;
  fileUrl?: string;
  verifiedBy?: string;
  verifiedOn?: string;
  remarks?: string;
  meta?: any;
}

export interface CertificateRequest { id: string; companyId: string; recordType?: string; requestDate?: string; purpose?: string; addressedTo?: string; period?: string; includeBreakup?: boolean; includeDetails?: string; deliveryMode?: string; copies?: number | null; status?: string; requestedBy?: string; approvedBy?: string; approvedOn?: string; generatedOn?: string; deliveredOn?: string; rejectedReason?: string; remarks?: string; }
export interface DocumentAuditLog { id: string; companyId: string; timestamp?: string; action?: string; documentType?: string; documentId?: string; employeeId?: string; employeeName?: string; performedBy?: string; performedByRole?: string; ipAddress?: string; remarks?: string; }

// ---- Diversity / EEO breakdown (GET /hr/diversity/breakdown?kind=...) -------
// Aggregated from hr_employees where the schema supports it; demographics the
// schema does not model come back as a stable server-side reference shape.

export type DiversityKind = 'eeo' | 'metrics' | 'posh';
export type DiversityMetricTrend = 'up' | 'down' | 'stable';

export interface EEOCategoryDto {
  category: string;
  male: number;
  female: number;
  other: number;
  total: number;
  targetFemale: number;
  targetMet: boolean;
}

export interface PromotionDataDto {
  totalPromotions: number;
  malePromoted: number;
  femalePromoted: number;
  malePromotionRate: number;
  femalePromotionRate: number;
  targetFemalePromotionRate: number;
}

export interface CompensationDataDto {
  avgMaleSalary: number;
  avgFemaleSalary: number;
  genderPayGap: number;
  targetPayGap: number;
  compliant: boolean;
}

export interface EeoTrainingDataDto {
  totalTrainingHours: number;
  maleTrainingHours: number;
  femaleTrainingHours: number;
  avgMaleTraining: number;
  avgFemaleTraining: number;
  diversityTrainingCompleted: number;
  diversityTrainingTarget: number;
}

export interface EeoBreakdown {
  eeoCategories: EEOCategoryDto[];
  promotionData: PromotionDataDto;
  compensationData: CompensationDataDto;
  trainingData: EeoTrainingDataDto;
}

export interface DiversityMetricDto {
  category: string;
  subcategory: string;
  total: number;
  percentage: number;
  trend: DiversityMetricTrend;
  trendValue: number;
}

export interface LeadershipMetricsDto {
  totalLeadership: number;
  maleLeaders: number;
  femaleLeaders: number;
  malePercentage: number;
  femalePercentage: number;
  targetFemaleLeadership: number;
}

export interface HiringMetricsDto {
  year: number;
  totalHired2025: number;
  maleHired: number;
  femaleHired: number;
  maleHiredPercentage: number;
  femaleHiredPercentage: number;
  diverseHires: number;
  diverseHiresPercentage: number;
}

export interface DepartmentDiversityDto {
  department: string;
  totalEmployees: number;
  male: number;
  female: number;
  other: number;
  malePercentage: number;
  femalePercentage: number;
  otherPercentage: number;
}

export interface MetricsBreakdown {
  departmentMetrics: DepartmentDiversityDto[];
  genderMetrics: DiversityMetricDto[];
  ageMetrics: DiversityMetricDto[];
  disabilityMetrics: DiversityMetricDto[];
  educationMetrics: DiversityMetricDto[];
  ethnicityMetrics: DiversityMetricDto[];
  leadershipMetrics: LeadershipMetricsDto;
  hiringMetrics: HiringMetricsDto;
}

export interface IcMemberDto {
  id: string;
  employeeId: string | null;
  name: string;
  designation: string;
  role: string;
  gender: string;
  termFrom: string | null;
  termTo: string | null;
  tenure: string;
}

export interface PoshTrainingSessionDto {
  id: string;
  date: string;
  topic: string;
  attendees: number;
  trainer: string;
  department: string;
}

export interface PoshBreakdown {
  icMembers: IcMemberDto[];
  trainingData: PoshTrainingSessionDto[];
}

export class HrComplianceDocsService {
  static async getLicenses(
    recordType?: string,
    companyId = 'company-1',
  ): Promise<ComplianceLicense[]> {
    const data = await getJson<ComplianceLicense[]>(
      `/hr/compliance-licenses?${qs(companyId, { recordType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getReturns(
    returnType?: string,
    companyId = 'company-1',
  ): Promise<ComplianceReturn[]> {
    const data = await getJson<ComplianceReturn[]>(
      `/hr/compliance-returns?${qs(companyId, { returnType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getDisciplinaryActions(
    companyId = 'company-1',
  ): Promise<DisciplinaryAction[]> {
    const data = await getJson<DisciplinaryAction[]>(
      `/hr/disciplinary-actions?${qs(companyId)}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getPolicyViolations(
    companyId = 'company-1',
  ): Promise<PolicyViolation[]> {
    const data = await getJson<PolicyViolation[]>(
      `/hr/policy-violations?${qs(companyId)}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getRegisters(
    entryType?: string,
    companyId = 'company-1',
  ): Promise<ComplianceRegister[]> {
    const data = await getJson<ComplianceRegister[]>(
      `/hr/compliance-registers?${qs(companyId, { entryType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getAudits(companyId = 'company-1'): Promise<ComplianceAudit[]> {
    const data = await getJson<ComplianceAudit[]>(
      `/hr/compliance-audits?${qs(companyId)}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getGrievances(
    caseType?: string,
    companyId = 'company-1',
  ): Promise<HrGrievance[]> {
    const data = await getJson<HrGrievance[]>(
      `/hr/grievances?${qs(companyId, { caseType })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async getDocuments(
    docCategory?: string,
    companyId = 'company-1',
  ): Promise<HrDocument[]> {
    const data = await getJson<HrDocument[]>(
      `/hr/documents?${qs(companyId, { docCategory })}`,
    );
    return Array.isArray(data) ? data : [];
  }

  static async createDocument(
    payload: Partial<HrDocument>,
    companyId = 'company-1',
  ): Promise<HrDocument> {
    return postJson<HrDocument>('/hr/documents', { companyId, ...payload });
  }

  /**
   * Creates an HR document together with its file in one multipart request
   * (POST /hr/documents/upload). The server stores the file, links it to the
   * new row and sets fileName/fileSize/fileUrl itself.
   */
  static async uploadDocumentFile(
    file: File,
    payload: Partial<HrDocument>,
    companyId = 'company-1',
  ): Promise<HrDocument> {
    const form = new FormData();
    form.append('file', file);
    form.append('companyId', companyId);
    for (const [key, value] of Object.entries(payload)) {
      if (value === undefined || value === null) continue;
      if (key === 'fileUrl' || key === 'fileName' || key === 'fileSize') continue;
      form.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    }
    const res = await sessionFetch(`${API_BASE_URL}/hr/documents/upload`, {
      method: 'POST',
      credentials: 'include', // no Content-Type: the browser sets the multipart boundary
      body: form,
    });
    if (!res.ok) {
      let message = `Upload failed (${res.status})`;
      try {
        const body = await res.json();
        if (body?.message) message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
      } catch {
        /* keep the status message */
      }
      throw new Error(message);
    }
    return res.json();
  }

  static async getCertificateRequests(recordType?: string, companyId = 'company-1'): Promise<CertificateRequest[]> {
    const data = await getJson<CertificateRequest[]>(`/hr/certificate-requests?${qs(companyId, { recordType })}`);
    return Array.isArray(data) ? data : [];
  }

  static createCertificateRequest(
    payload: Partial<CertificateRequest>,
    companyId = 'company-1',
  ): Promise<CertificateRequest> {
    return postJson<CertificateRequest>('/hr/certificate-requests', {
      companyId,
      ...payload,
    });
  }

  static updateCertificateRequest(
    id: string,
    payload: Partial<CertificateRequest>,
    companyId = 'company-1',
  ): Promise<CertificateRequest> {
    return putJson<CertificateRequest>(`/hr/certificate-requests/${id}`, {
      companyId,
      ...payload,
    });
  }

  static async getDocumentAuditLogs(action?: string, companyId = 'company-1'): Promise<DocumentAuditLog[]> {
    const data = await getJson<DocumentAuditLog[]>(`/hr/document-audit-logs?${qs(companyId, { action })}`);
    return Array.isArray(data) ? data : [];
  }

  // ---- Create methods (POST to existing NestJS CRUD) ------------------------

  static createRegister(
    payload: Partial<ComplianceRegister>,
    companyId = 'company-1',
  ): Promise<ComplianceRegister> {
    return postJson<ComplianceRegister>('/hr/compliance-registers', {
      companyId,
      ...payload,
    });
  }

  static createReturn(
    payload: Partial<ComplianceReturn>,
    companyId = 'company-1',
  ): Promise<ComplianceReturn> {
    return postJson<ComplianceReturn>('/hr/compliance-returns', {
      companyId,
      ...payload,
    });
  }

  static createLicense(
    payload: Partial<ComplianceLicense>,
    companyId = 'company-1',
  ): Promise<ComplianceLicense> {
    return postJson<ComplianceLicense>('/hr/compliance-licenses', {
      companyId,
      ...payload,
    });
  }

  static createAudit(
    payload: Partial<ComplianceAudit>,
    companyId = 'company-1',
  ): Promise<ComplianceAudit> {
    return postJson<ComplianceAudit>('/hr/compliance-audits', {
      companyId,
      ...payload,
    });
  }

  static createPolicyViolation(
    payload: Partial<PolicyViolation>,
    companyId = 'company-1',
  ): Promise<PolicyViolation> {
    return postJson<PolicyViolation>('/hr/policy-violations', {
      companyId,
      ...payload,
    });
  }

  static updateRegister(
    id: string,
    payload: Partial<ComplianceRegister>,
    companyId = 'company-1',
  ): Promise<ComplianceRegister> {
    return putJson<ComplianceRegister>(`/hr/compliance-registers/${id}`, {
      companyId,
      ...payload,
    });
  }

  // ---- Write methods (status transitions on existing NestJS CRUD) -----------

  static updateReturn(
    id: string,
    payload: Partial<ComplianceReturn>,
    companyId = 'company-1',
  ): Promise<ComplianceReturn> {
    return putJson<ComplianceReturn>(`/hr/compliance-returns/${id}`, { companyId, ...payload });
  }

  /**
   * File a statutory return today through the compliance workflow, which
   * needs the challan or acknowledgement number from the portal and marks the
   * return filed_late when it is past its due date.
   */
  static async submitReturn(id: string, reference: string): Promise<ComplianceReturn> {
    return (await HRComplianceService.fileReturn(id, {
      filingDate: new Date().toISOString().slice(0, 10),
      challanNumber: reference.trim() || undefined,
    })) as ComplianceReturn;
  }

  /** Ask for the portal reference that proves a return was filed. */
  static askFilingReference(): string {
    const ref = typeof window !== 'undefined' ? window.prompt('Challan or acknowledgement number from the portal') : null;
    if (!ref?.trim()) throw new Error('Not filed: enter the challan or acknowledgement number from the portal');
    return ref.trim();
  }

  static updateLicense(
    id: string,
    payload: Partial<ComplianceLicense>,
    companyId = 'company-1',
  ): Promise<ComplianceLicense> {
    return putJson<ComplianceLicense>(`/hr/compliance-licenses/${id}`, { companyId, ...payload });
  }

  static updatePolicyViolation(
    id: string,
    payload: Partial<PolicyViolation>,
    companyId = 'company-1',
  ): Promise<PolicyViolation> {
    return putJson<PolicyViolation>(`/hr/policy-violations/${id}`, { companyId, ...payload });
  }

  static updateDisciplinaryAction(
    id: string,
    payload: Partial<DisciplinaryAction>,
    companyId = 'company-1',
  ): Promise<DisciplinaryAction> {
    return putJson<DisciplinaryAction>(`/hr/disciplinary-actions/${id}`, { companyId, ...payload });
  }

  static updateGrievance(
    id: string,
    payload: Partial<HrGrievance>,
    companyId = 'company-1',
  ): Promise<HrGrievance> {
    return putJson<HrGrievance>(`/hr/grievances/${id}`, { companyId, ...payload });
  }

  static updatePoshComplaint(
    id: string,
    payload: Record<string, unknown>,
    companyId = 'company-1',
  ): Promise<any> {
    return putJson<any>(`/hr/posh-complaints/${id}`, { companyId, ...payload });
  }

  static updateAudit(
    id: string,
    payload: Partial<ComplianceAudit>,
    companyId = 'company-1',
  ): Promise<ComplianceAudit> {
    return putJson<ComplianceAudit>(`/hr/compliance-audits/${id}`, { companyId, ...payload });
  }

  static updatePolicyAcknowledgment(
    id: string,
    payload: Record<string, unknown>,
    companyId = 'company-1',
  ): Promise<any> {
    return putJson<any>(`/hr/policy-acknowledgments/${id}`, { companyId, ...payload });
  }

  // ---- Diversity / EEO breakdown -------------------------------------------

  static getDiversityBreakdown(kind: 'eeo'): Promise<EeoBreakdown>;
  static getDiversityBreakdown(kind: 'metrics'): Promise<MetricsBreakdown>;
  static getDiversityBreakdown(kind: 'posh'): Promise<PoshBreakdown>;
  static getDiversityBreakdown(
    kind: DiversityKind,
  ): Promise<EeoBreakdown | MetricsBreakdown | PoshBreakdown> {
    return getJson<EeoBreakdown | MetricsBreakdown | PoshBreakdown>(
      `/hr/diversity/breakdown?kind=${encodeURIComponent(kind)}`,
    );
  }
}
