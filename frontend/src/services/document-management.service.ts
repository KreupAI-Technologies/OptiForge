/**
 * Document Management Service
 * Handles all document management operations including employee documents,
 * compliance documents, HR policies, document repository, and certificate requests
 */

/**
 * NestJS domain backend base URL (OptiForge HR module). All document-management
 * calls target the real NestJS controllers under `${API_BASE_URL}/hr/...`.
 */
import { fromRecord, toRecord } from '@/lib/record-shape';
import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

/** Default tenant scope; siblings (hr-self-service) send the same header. */
const COMPANY_ID = 'company-1';

/**
 * Central fetch wrapper for this service. Prefixes the NestJS base URL, attaches
 * `credentials: 'include'` so the Keycloak JWT cookie rides along, and sends the
 * the signed-in company (the server resolves it) (mirroring the other HR services) so multi-tenant scoping
 * works on the NestJS backend.
 */
function docFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return sessionFetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init.headers ?? {}),
    },
  });
}

/**
 * Backend `hr_policies.category` discriminator values. The FE PolicyCategory
 * enum is richer (employee_handbook, leave_policy, ...); collapse it to the
 * backend's short category so the category-filtered pages line up.
 */
function mapPolicyCategoryToBackend(cat?: string): string {
  switch (cat) {
    case 'leave_policy':
      return 'leave';
    case 'attendance_policy':
      return 'attendance';
    case 'expense_policy':
      return 'expense';
    case 'code_of_conduct':
      return 'conduct';
    case 'employee_handbook':
      return 'handbook';
    default:
      return 'other';
  }
}

function mapPolicyCategoryToFrontend(cat?: string): PolicyCategory {
  switch (cat) {
    case 'leave':
      return PolicyCategory.LEAVE_POLICY;
    case 'attendance':
      return PolicyCategory.ATTENDANCE_POLICY;
    case 'expense':
      return PolicyCategory.EXPENSE_POLICY;
    case 'conduct':
      return PolicyCategory.CODE_OF_CONDUCT;
    case 'handbook':
      return PolicyCategory.EMPLOYEE_HANDBOOK;
    default:
      return PolicyCategory.OTHER;
  }
}

/**
 * Adapt a backend HrPolicy row (title/category/version/status/effectiveDate/...)
 * to the FE HRPolicy shape (policyName/policyCategory/policyCode/effectiveFrom/...).
 */
function normalizePolicy(row: any): HRPolicy {
  return {
    id: String(row.id),
    policyCode: row.policyCode ?? row.id,
    policyName: row.policyName ?? row.title ?? '',
    policyCategory: mapPolicyCategoryToFrontend(row.category),
    version: row.version ?? '1.0',
    summary: row.summary ?? undefined,
    content: row.content ?? undefined,
    fileName: row.fileName ?? undefined,
    fileUrl: row.fileUrl ?? undefined,
    effectiveFrom: row.effectiveDate ?? row.effectiveFrom ?? '',
    effectiveTo: row.effectiveTo ?? undefined,
    status: (row.status as PolicyStatus) ?? PolicyStatus.DRAFT,
    publishedAt: row.publishedAt ?? undefined,
    publishedBy: row.publishedBy ?? undefined,
    applicableTo: row.applicableTo ?? 'all',
    applicableEntities: row.applicableEntities ?? [],
    requiresAcknowledgment: row.requiresAcknowledgment ?? false,
  } as HRPolicy;
}

/** Adapt a backend hr_documents row to the employee document the HR screens show. */
function normalizeEmployeeDoc(row: any): EmployeeDocument {
  const category = row.documentCategory ?? row.docCategory;
  return {
    ...row,
    documentCategory: category === 'education' ? DocumentCategory.EDUCATIONAL : category,
    documentName: row.documentName ?? row.title ?? row.documentType ?? '',
  };
}

/** The names this service's callers use, and the columns the API keeps them in. */
const DOCUMENT_SHAPE = { names: { documentName: 'title', documentCategory: 'docCategory', verifiedAt: 'verifiedOn', documentCode: 'documentNumber' } };
const CERTIFICATE_SHAPE = {
  names: {
    certificateType: 'recordType',
    addressTo: 'addressedTo',
    deliveryMethod: 'deliveryMode',
    rejectionReason: 'rejectedReason',
    approvedAt: 'approvedOn',
    issuedDate: 'generatedOn',
    deliveredAt: 'deliveredOn',
  },
};
/** Stored as "experience", shown as "experience_certificate". */
const certificateToApi = (data: Partial<CertificateRequest>) =>
  toRecord(CERTIFICATE_SHAPE, {
    ...data,
    ...(data.certificateType ? { certificateType: data.certificateType.replace(/_certificate$/, '') } : {}),
  });
const certificateFromApi = (row: any): CertificateRequest => {
  const r = fromRecord(CERTIFICATE_SHAPE, row);
  return { ...r, certificateType: `${String(r.certificateType ?? '').replace(/_certificate$/, '')}_certificate` as CertificateType };
};

/**
 * Adapt a backend hr_documents row to the FE DocumentRepository shape
 * (the repository is a view/index over hr_documents).
 */
function normalizeRepoDoc(row: any): DocumentRepository {
  return {
    id: String(row.id),
    documentCode: row.documentNumber ?? row.id,
    documentName: row.title ?? row.documentType ?? '',
    documentCategory: row.docCategory ?? 'other',
    fileName: row.fileName ?? '',
    fileUrl: row.fileUrl ?? '',
    fileSize: row.fileSize || undefined,
    fileType: row.fileType ?? undefined,
    description: row.remarks ?? undefined,
    tags: row.tags ?? [],
    keywords: row.keywords ?? [],
    version: row.version ?? '1.0',
    accessLevel: row.accessLevel ?? 'company',
    allowedDepartments: row.allowedDepartments ?? [],
    allowedRoles: row.allowedRoles ?? [],
    status: row.archived ? 'archived' : (row.status ?? 'active'),
    uploadedBy: row.uploadedBy ?? '',
    uploadedByName: row.uploadedByName ?? row.uploadedBy ?? '',
    uploadedAt: row.uploadedOn ?? row.createdAt ?? '',
    downloadCount: row.downloadCount ?? 0,
  } as DocumentRepository;
}

/** Adapt a FE DocumentRepository payload to backend hr_documents columns. */
function denormalizeRepoDoc(data: Partial<DocumentRepository>): Record<string, unknown> {
  return {
    companyId: COMPANY_ID,
    title: data.documentName,
    docCategory: data.documentCategory,
    documentType: data.documentCategory,
    fileName: data.fileName,
    fileUrl: data.fileUrl,
    fileSize: data.fileSize != null ? String(data.fileSize) : undefined,
    remarks: data.description,
    uploadedBy: data.uploadedBy,
    uploadedOn: data.uploadedAt,
    status: 'active',
  };
}

/** Adapt a FE HRPolicy payload to the backend hr_policies column names. */
function denormalizePolicy(data: Partial<HRPolicy>): Record<string, unknown> {
  return {
    companyId: COMPANY_ID,
    title: data.policyName,
    category: data.policyCategory ? mapPolicyCategoryToBackend(data.policyCategory) : undefined,
    version: data.version,
    summary: data.summary,
    content: data.content,
    fileName: data.fileName,
    fileUrl: data.fileUrl,
    status: data.status,
    effectiveDate: data.effectiveFrom,
  };
}

// ============================================================================
// Enums
// ============================================================================

export enum DocumentCategory {
  PERSONAL = 'personal',
  EDUCATIONAL = 'educational',
  EMPLOYMENT = 'employment',
  FINANCIAL = 'financial',
  MEDICAL = 'medical',
  LEGAL = 'legal',
}

export enum DocumentStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
}

export enum ComplianceDocumentCategory {
  STATUTORY_FORM = 'statutory_form',
  DECLARATION = 'declaration',
  NOMINATION = 'nomination',
  INSURANCE_FORM = 'insurance_form',
}

export enum PolicyCategory {
  EMPLOYEE_HANDBOOK = 'employee_handbook',
  LEAVE_POLICY = 'leave_policy',
  ATTENDANCE_POLICY = 'attendance_policy',
  EXPENSE_POLICY = 'expense_policy',
  CODE_OF_CONDUCT = 'code_of_conduct',
  OTHER = 'other',
}

export enum PolicyStatus {
  DRAFT = 'draft',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
}

export enum CertificateType {
  EXPERIENCE_CERTIFICATE = 'experience_certificate',
  SALARY_CERTIFICATE = 'salary_certificate',
  EMPLOYMENT_CERTIFICATE = 'employment_certificate',
  SERVICE_CERTIFICATE = 'service_certificate',
  BONAFIDE_CERTIFICATE = 'bonafide_certificate',
}

export enum CertificateRequestStatus {
  PENDING = 'pending',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  GENERATED = 'generated',
  ISSUED = 'issued',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

export enum ComplianceStatus {
  MISSING = 'missing',
  EXPIRED = 'expired',
  EXPIRING_SOON = 'expiring_soon',
  COMPLIANT = 'compliant',
}

// ============================================================================
// Interfaces
// ============================================================================

export interface EmployeeDocument {
  id: string;
  documentNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  documentCategory: DocumentCategory;
  documentType: string;
  documentName: string;
  description?: string;
  fileName?: string;
  fileUrl?: string;
  fileSize?: number;
  fileType?: string;
  documentDate?: string;
  issueDate?: string;
  expiryDate?: string;
  issuingAuthority?: string;
  documentNumber2?: string;
  status: DocumentStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  rejectionReason?: string;
  isMandatory: boolean;
  isVerificationRequired: boolean;
  isConfidential: boolean;
  renewalRequired: boolean;
  renewalStatus?: string;
}

export interface ComplianceDocument {
  id: string;
  documentCode: string;
  documentName: string;
  documentCategory: ComplianceDocumentCategory;
  employeeId?: string;
  employeeName?: string;
  employeeCode?: string;
  formType?: string;
  financialYear?: string;
  effectiveDate?: string;
  expiryDate?: string;
  status: string;
  submittedAt?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  fileName?: string;
  fileUrl?: string;
  isValid: boolean;
}

export interface HRPolicy {
  id: string;
  policyCode: string;
  policyName: string;
  policyCategory: PolicyCategory;
  version: string;
  summary?: string;
  content?: string;
  fileName?: string;
  fileUrl?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  status: PolicyStatus;
  publishedAt?: string;
  publishedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  applicableTo: string;
  applicableEntities: string[];
  requiresAcknowledgment: boolean;
  acknowledgmentDeadline?: string;
  acknowledgmentCount?: number;
}

export interface PolicyAcknowledgment {
  id: string;
  policyId: string;
  policyName?: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  status: string;
  acknowledgedAt?: string;
  declinedReason?: string;
}

export interface DocumentRepository {
  id: string;
  documentCode: string;
  documentName: string;
  documentCategory: string;
  folderId?: string;
  folderPath?: string;
  fileName: string;
  fileUrl: string;
  /** As stored, e.g. "412 KB". */
  fileSize?: string;
  fileType?: string;
  description?: string;
  tags: string[];
  keywords: string[];
  version: string;
  accessLevel: string;
  allowedDepartments: string[];
  allowedRoles: string[];
  status: string;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: string;
  lastAccessedAt?: string;
  downloadCount: number;
}

export interface CertificateRequest {
  id: string;
  requestNumber: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  designation?: string;
  certificateType: CertificateType;
  purpose?: string;
  addressTo?: string;
  customContent?: string;
  requestDate: string;
  requiredByDate?: string;
  issuedDate?: string;
  status: CertificateRequestStatus;
  processedBy?: string;
  processedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  documentUrl?: string;
  documentNumber?: string;
  deliveryMethod: string;
  deliveredAt?: string;
}

export interface DocumentComplianceTracking {
  id: string;
  trackingCode: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department?: string;
  documentCategory: string;
  documentType: string;
  documentName: string;
  complianceStatus: ComplianceStatus;
  dueDate?: string;
  expiryDate?: string;
  submittedDate?: string;
  remindersSent: number;
  lastReminderAt?: string;
  nextReminderAt?: string;
  escalatedTo?: string;
  escalatedAt?: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface DocumentDashboardStats {
  totalDocuments: number;
  documentsByCategory: Record<string, number>;
  documentsByStatus: Record<string, number>;
  pendingVerifications: number;
  pendingCertificates: number;
  missingDocuments: number;
  expiredDocuments: number;
  expiringDocuments: number;
  publishedPolicies: number;
  policiesToAcknowledge: number;
}

// ============================================================================
// Service Class
// ============================================================================

export class DocumentManagementService {
  // Employee Documents
  static async getEmployeeDocuments(options?: {
    employeeId?: string;
    documentCategory?: DocumentCategory;
    documentType?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: EmployeeDocument[]; total: number }> {
    // NestJS: GET /hr/documents?companyId&docCategory -> bare HrDocument[]
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.documentCategory) params.append('docCategory', options.documentCategory);
    const response = await docFetch(`/hr/documents?${params.toString()}`);
    const rows = await response.json();
    const arr: EmployeeDocument[] = (Array.isArray(rows) ? rows : (rows?.data ?? [])).map(normalizeEmployeeDoc);
    return { data: arr, total: arr.length };
  }

  static async getEmployeeDocumentById(id: string): Promise<EmployeeDocument> {
    // NestJS: GET /hr/documents/:id
    const response = await docFetch(`/hr/documents/${id}`);
    return response.json();
  }

  static async createEmployeeDocument(data: Partial<EmployeeDocument>): Promise<EmployeeDocument> {
    // NestJS: POST /hr/documents (body includes companyId)
    const response = await docFetch('/hr/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
    return response.json();
  }

  static async updateEmployeeDocument(id: string, data: Partial<EmployeeDocument>): Promise<EmployeeDocument> {
    // NestJS: PUT /hr/documents/:id
    const response = await docFetch(`/hr/documents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return response.json();
  }

  static async deleteEmployeeDocument(id: string): Promise<{ success: boolean }> {
    // NestJS: DELETE /hr/documents/:id -> { success: boolean }
    const response = await docFetch(`/hr/documents/${id}`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
    });
    return response.json();
  }

  static async verifyDocument(id: string, verifiedBy: string, remarks?: string): Promise<EmployeeDocument> {
    // NestJS hr/documents has no /verify action route; model it as a PUT status update.
    const response = await docFetch(`/hr/documents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: DocumentStatus.VERIFIED,
        verifiedBy,
        verifiedOn: new Date().toISOString().slice(0, 10),
        remarks,
      }),
    });
    return response.json();
  }

  static async rejectDocument(id: string, rejectedBy: string, reason: string): Promise<EmployeeDocument> {
    // NestJS hr/documents has no /reject action route; model it as a PUT status update.
    const response = await docFetch(`/hr/documents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: DocumentStatus.REJECTED,
        verifiedBy: rejectedBy,
        rejectionReason: reason,
      }),
    });
    return response.json();
  }

  // Compliance Documents
  static async getComplianceDocuments(options?: {
    documentCategory?: ComplianceDocumentCategory;
    employeeId?: string;
    formType?: string;
    financialYear?: string;
    status?: string;
  }): Promise<{ data: ComplianceDocument[]; total: number }> {
    // NestJS: compliance/statutory documents are stored as hr/documents rows
    // (same backing table the declarations/nominations pages read via HrComplianceDocsService).
    // GET /hr/documents?companyId&docCategory -> bare array.
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.documentCategory) params.append('docCategory', options.documentCategory);
    const response = await docFetch(`/hr/documents?${params.toString()}`);
    const rows = await response.json();
    const arr: ComplianceDocument[] = (Array.isArray(rows) ? rows : (rows?.data ?? [])).map((r: any) => fromRecord(DOCUMENT_SHAPE, r));
    return { data: arr, total: arr.length };
  }

  static async createComplianceDocument(data: Partial<ComplianceDocument>): Promise<ComplianceDocument> {
    // NestJS: POST /hr/documents (companyId in body).
    const response = await docFetch('/hr/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, documentType: data.documentCategory, status: 'pending', ...toRecord(DOCUMENT_SHAPE, data) }),
    });
    return response.json();
  }

  static async updateComplianceDocument(id: string, data: Partial<ComplianceDocument>): Promise<ComplianceDocument> {
    // NestJS: PUT /hr/documents/:id
    const response = await docFetch(`/hr/documents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toRecord(DOCUMENT_SHAPE, data)),
    });
    return response.json();
  }

  static async acknowledgeComplianceDocument(id: string, acknowledgedBy: string): Promise<ComplianceDocument> {
    // NestJS hr/documents has no /acknowledge action route; model it as a PUT status update.
    const response = await docFetch(`/hr/documents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'acknowledged',
        acknowledgedBy,
        acknowledgedAt: new Date().toISOString(),
      }),
    });
    return response.json();
  }

  // HR Policies
  static async getHRPolicies(options?: {
    policyCategory?: PolicyCategory;
    status?: PolicyStatus;
    page?: number;
    limit?: number;
  }): Promise<{ data: HRPolicy[]; total: number }> {
    // NestJS: GET /hr/policies?companyId&category&status -> bare HrPolicy[].
    // The FE PolicyCategory enum (leave_policy, attendance_policy, ...) maps to the
    // backend `category` discriminator (leave, attendance, expense, conduct, handbook, other).
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.policyCategory) params.append('category', mapPolicyCategoryToBackend(options.policyCategory));
    if (options?.status) params.append('status', options.status);
    const response = await docFetch(`/hr/policies?${params.toString()}`);
    const rows = await response.json();
    const arr: HRPolicy[] = (Array.isArray(rows) ? rows : (rows?.data ?? [])).map(normalizePolicy);
    return { data: arr, total: arr.length };
  }

  static async getHRPolicyById(id: string): Promise<HRPolicy> {
    // NestJS: GET /hr/policies/:id -> bare HrPolicy row.
    const response = await docFetch(`/hr/policies/${id}`);
    return normalizePolicy(await response.json());
  }

  static async createHRPolicy(data: Partial<HRPolicy>): Promise<HRPolicy> {
    // NestJS: POST /hr/policies (companyId + backend column names in body).
    const response = await docFetch('/hr/policies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(denormalizePolicy(data)),
    });
    return normalizePolicy(await response.json());
  }

  static async publishPolicy(id: string, publishedBy: string): Promise<HRPolicy> {
    // NestJS: POST /hr/policies/:id/publish -> sets status=published + publishedAt.
    const response = await docFetch(`/hr/policies/${id}/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publishedBy }),
    });
    return normalizePolicy(await response.json());
  }

  static async acknowledgePolicy(policyId: string, data: {
    employeeId: string;
    employeeName: string;
    employeeCode: string;
  }): Promise<PolicyAcknowledgment> {
    // NestJS: POST /hr/policy-acknowledgments (companyId in body; policyId carried in payload).
    const response = await docFetch('/hr/policy-acknowledgments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, policyId, ...data }),
    });
    return response.json();
  }

  static async getPendingAcknowledgments(employeeId?: string): Promise<HRPolicy[]> {
    // NestJS: GET /hr/policy-acknowledgments?companyId&status=pending -> bare PolicyAcknowledgment[].
    // (The controller filters acknowledgments by status; employeeId is not a supported query.)
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    params.append('status', 'pending');
    const response = await docFetch(`/hr/policy-acknowledgments?${params.toString()}`);
    const rows = await response.json();
    return (Array.isArray(rows) ? rows : (rows?.data ?? [])) as HRPolicy[];
  }

  // Document Repository
  static async getRepositoryDocuments(options?: {
    documentCategory?: string;
    folderId?: string;
    tags?: string[];
    accessLevel?: string;
    status?: string;
    searchQuery?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: DocumentRepository[]; total: number }> {
    // NestJS: GET /hr/document-repository (browse) or /search?q= -> bare HrDocument[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.documentCategory) params.append('documentCategory', options.documentCategory);
    if (options?.status) params.append('status', options.status);
    let path = `/hr/document-repository?${params.toString()}`;
    if (options?.searchQuery) {
      const sp = new URLSearchParams();
      sp.append('companyId', COMPANY_ID);
      sp.append('q', options.searchQuery);
      path = `/hr/document-repository/search?${sp.toString()}`;
    }
    const response = await docFetch(path);
    const rows = await response.json();
    const arr: DocumentRepository[] = (Array.isArray(rows) ? rows : (rows?.data ?? [])).map(normalizeRepoDoc);
    return { data: arr, total: arr.length };
  }

  static async searchDocuments(query: string): Promise<{ data: DocumentRepository[]; total: number }> {
    return this.getRepositoryDocuments({ searchQuery: query });
  }

  static async getArchivedDocuments(): Promise<{ data: DocumentRepository[]; total: number }> {
    // NestJS: GET /hr/document-repository/archived -> bare HrDocument[] (archived=true).
    const response = await docFetch(`/hr/document-repository/archived?companyId=${COMPANY_ID}`);
    const rows = await response.json();
    const arr: DocumentRepository[] = (Array.isArray(rows) ? rows : (rows?.data ?? [])).map(normalizeRepoDoc);
    return { data: arr, total: arr.length };
  }

  static async archiveDocument(id: string): Promise<DocumentRepository> {
    // NestJS: POST /hr/document-repository/archive/:id -> updated HrDocument.
    const response = await docFetch(`/hr/document-repository/archive/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return normalizeRepoDoc(await response.json());
  }

  static async unarchiveDocument(id: string): Promise<DocumentRepository> {
    // NestJS: POST /hr/document-repository/unarchive/:id -> updated HrDocument.
    const response = await docFetch(`/hr/document-repository/unarchive/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return normalizeRepoDoc(await response.json());
  }

  static async uploadDocument(data: Partial<DocumentRepository>): Promise<DocumentRepository> {
    // NestJS: POST /hr/document-repository (creates an hr_documents metadata row).
    const response = await docFetch('/hr/document-repository', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(denormalizeRepoDoc(data)),
    });
    return normalizeRepoDoc(await response.json());
  }

  /**
   * Resolves the stored fileUrl for a repository document. Returns
   * `{ available, fileUrl?, fileName? }`; when no file is stored the backend
   * responds `{ available: false }` (we never fabricate a file). Callers should
   * open fileUrl when available, else show "file not available".
   * NOTE: actual blob storage is a residual storage-integration TODO.
   */
  static async downloadDocument(id: string): Promise<{ available: boolean; fileUrl?: string; fileName?: string }> {
    // NestJS: GET /hr/document-repository/:id/download -> { available, fileUrl?, fileName? }.
    const response = await docFetch(`/hr/document-repository/${id}/download`);
    return response.json();
  }

  // Certificate Requests
  static async getCertificateRequests(options?: {
    employeeId?: string;
    certificateType?: CertificateType;
    status?: CertificateRequestStatus;
    page?: number;
    limit?: number;
  }): Promise<{ data: CertificateRequest[]; total: number }> {
    // NestJS: GET /hr/certificate-requests?companyId&recordType -> bare CertificateRequest[].
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.certificateType) params.append('recordType', options.certificateType.replace(/_certificate$/, ''));
    const response = await docFetch(`/hr/certificate-requests?${params.toString()}`);
    const rows = await response.json();
    const arr: CertificateRequest[] = (Array.isArray(rows) ? rows : (rows?.data ?? [])).map(certificateFromApi);
    return { data: arr, total: arr.length };
  }

  static async createCertificateRequest(data: Partial<CertificateRequest>): Promise<CertificateRequest> {
    // NestJS: POST /hr/certificate-requests (companyId in body).
    const response = await docFetch('/hr/certificate-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId: COMPANY_ID, ...certificateToApi(data) }),
    });
    return response.json();
  }

  static async approveCertificateRequest(id: string, approvedBy: string): Promise<CertificateRequest> {
    // NestJS certificate-requests has no /approve action route; model it as a PUT status update.
    const response = await docFetch(`/hr/certificate-requests/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: CertificateRequestStatus.APPROVED,
      }),
    });
    return response.json();
  }

  static async rejectCertificateRequest(id: string, rejectedBy: string, reason: string): Promise<CertificateRequest> {
    // NestJS certificate-requests has no /reject action route; model it as a PUT status update.
    const response = await docFetch(`/hr/certificate-requests/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: CertificateRequestStatus.REJECTED,
        rejectedReason: reason,
      }),
    });
    return response.json();
  }

  static async cancelCertificateRequest(id: string): Promise<CertificateRequest> {
    // NestJS: PUT /hr/certificate-requests/:id
    const response = await docFetch(`/hr/certificate-requests/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: CertificateRequestStatus.CANCELLED }),
    });
    return response.json();
  }

  static async issueCertificate(id: string): Promise<CertificateRequest> {
    // NestJS certificate-requests has no /issue action route; model it as a PUT status update.
    const response = await docFetch(`/hr/certificate-requests/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: CertificateRequestStatus.ISSUED,
        issuedDate: new Date().toISOString(),
        deliveredAt: new Date().toISOString(),
      }),
    });
    return response.json();
  }

  // Compliance Tracking
  static async getComplianceTracking(options?: {
    employeeId?: string;
    complianceStatus?: ComplianceStatus;
    documentCategory?: string;
    page?: number;
    limit?: number;
  }): Promise<{ data: DocumentComplianceTracking[]; total: number }> {
    // NestJS: GET /hr/document-compliance/tracking?companyId&... -> bare ComplianceRow[]
    // (computed over hr_documents; field names already match DocumentComplianceTracking).
    const params = new URLSearchParams();
    params.append('companyId', COMPANY_ID);
    if (options?.employeeId) params.append('employeeId', options.employeeId);
    if (options?.complianceStatus) params.append('complianceStatus', options.complianceStatus);
    if (options?.documentCategory) params.append('documentCategory', options.documentCategory);
    const response = await docFetch(`/hr/document-compliance/tracking?${params.toString()}`);
    const rows = await response.json();
    const arr: DocumentComplianceTracking[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    return { data: arr, total: arr.length };
  }

  static async getMissingDocuments(): Promise<DocumentComplianceTracking[]> {
    // NestJS: GET /hr/document-compliance/missing -> bare ComplianceRow[].
    const response = await docFetch(`/hr/document-compliance/missing?companyId=${COMPANY_ID}`);
    const rows = await response.json();
    return Array.isArray(rows) ? rows : (rows?.data ?? []);
  }

  static async getExpiredDocuments(): Promise<DocumentComplianceTracking[]> {
    // NestJS: GET /hr/document-compliance/expired -> bare ComplianceRow[].
    const response = await docFetch(`/hr/document-compliance/expired?companyId=${COMPANY_ID}`);
    const rows = await response.json();
    return Array.isArray(rows) ? rows : (rows?.data ?? []);
  }

  static async getExpiringDocuments(withinDays: number = 30): Promise<DocumentComplianceTracking[]> {
    // NestJS: GET /hr/document-compliance/expiring?withinDays -> bare ComplianceRow[].
    const response = await docFetch(`/hr/document-compliance/expiring?companyId=${COMPANY_ID}&withinDays=${withinDays}`);
    const rows = await response.json();
    return Array.isArray(rows) ? rows : (rows?.data ?? []);
  }

  static async sendComplianceReminder(id: string): Promise<DocumentComplianceTracking> {
    // NestJS: POST /hr/document-compliance/reminder/:id -> stamps remindersSent + lastReminderAt.
    const response = await docFetch(`/hr/document-compliance/reminder/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    return response.json();
  }

  static async resolveComplianceIssue(id: string, resolvedBy: string, notes?: string): Promise<DocumentComplianceTracking> {
    // NestJS: POST /hr/document-compliance/resolve/:id -> marks the doc resolved.
    const response = await docFetch(`/hr/document-compliance/resolve/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolvedBy, notes }),
    });
    return response.json();
  }

  // Dashboard
  static async getDashboard(): Promise<DocumentDashboardStats> {
    const [docs, certificates, tracking, policies] = await Promise.all([
      DocumentManagementService.getEmployeeDocuments(),
      DocumentManagementService.getCertificateRequests(),
      DocumentManagementService.getComplianceTracking(),
      DocumentManagementService.getHRPolicies(),
    ]);
    const count = (keys: string[]) =>
      keys.reduce<Record<string, number>>((out, k) => ({ ...out, [k]: (out[k] ?? 0) + 1 }), {});
    const inState = (state: ComplianceStatus) =>
      tracking.data.filter((t) => t.complianceStatus === state).length;
    const published = policies.data.filter((p) => p.status === PolicyStatus.PUBLISHED);
    return {
      totalDocuments: docs.total,
      documentsByCategory: count(docs.data.map((d) => d.documentCategory)),
      documentsByStatus: count(docs.data.map((d) => d.status)),
      pendingVerifications: docs.data.filter((d) => d.status === DocumentStatus.PENDING).length,
      pendingCertificates: certificates.data.filter(
        (c) => c.status === CertificateRequestStatus.PENDING || c.status === CertificateRequestStatus.UNDER_REVIEW,
      ).length,
      missingDocuments: inState(ComplianceStatus.MISSING),
      expiredDocuments: inState(ComplianceStatus.EXPIRED),
      expiringDocuments: inState(ComplianceStatus.EXPIRING_SOON),
      publishedPolicies: published.length,
      policiesToAcknowledge: published.filter((p) => p.requiresAcknowledgment).length,
    };
  }

  // Employee Document Summary
  static async getEmployeeDocumentsSummary(employeeId: string): Promise<{
    documents: EmployeeDocument[];
    byCategory: Record<string, number>;
    byStatus: Record<string, number>;
    pendingVerification: number;
    expiringDocuments: number;
  }> {
    // NestJS has no per-employee summary route; the /hr/documents/summary endpoint returns a
    // different shape ({ total, byStatus }). Derive the FE-expected summary from the documents
    // list (GET /hr/documents) filtered client-side by employeeId, so consumer pages keep working.
    const response = await docFetch(`/hr/documents?companyId=${COMPANY_ID}`);
    const rows = await response.json();
    const all: EmployeeDocument[] = Array.isArray(rows) ? rows : (rows?.data ?? []);
    const docs = all.filter(d => d.employeeId === employeeId);
    const byCategory: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    for (const d of docs) {
      if (d.documentCategory) byCategory[d.documentCategory] = (byCategory[d.documentCategory] || 0) + 1;
      if (d.status) byStatus[d.status] = (byStatus[d.status] || 0) + 1;
    }
    return {
      documents: docs,
      byCategory,
      byStatus,
      pendingVerification: docs.filter(d => d.status === DocumentStatus.PENDING).length,
      expiringDocuments: docs.filter(d => d.renewalStatus === 'expiring_soon').length,
    };
  }
}
