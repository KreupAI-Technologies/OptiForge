// Non-Conformance Report (NCR) Service
// Handles NCR operations for the Quality Module

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
import { ncrFromApi, ncrCreateToApi, ncrStatusFromApi, rekey } from './quality-normalize';

// ==================== ENUMS ====================

export enum NCRStatus {
  DRAFT = 'draft',
  OPEN = 'open',
  UNDER_REVIEW = 'under_review',
  CONTAINMENT = 'containment',
  ROOT_CAUSE = 'root_cause',
  DISPOSITION = 'disposition',
  CAPA_REQUIRED = 'capa_required',
  CAPA_IN_PROGRESS = 'capa_in_progress',
  VERIFICATION = 'verification',
  CLOSED = 'closed',
  REJECTED = 'rejected',
}

export enum NCRCategory {
  MATERIAL = 'material',
  PROCESS = 'process',
  EQUIPMENT = 'equipment',
  HUMAN_ERROR = 'human_error',
  DESIGN = 'design',
  SUPPLIER = 'supplier',
  CUSTOMER_COMPLAINT = 'customer_complaint',
  DOCUMENTATION = 'documentation',
  ENVIRONMENTAL = 'environmental',
  OTHER = 'other',
}

export enum NCRSeverity {
  CRITICAL = 'critical',
  MAJOR = 'major',
  MINOR = 'minor',
}

export enum NCRPriority {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum DispositionType {
  USE_AS_IS = 'use_as_is',
  REWORK = 'rework',
  REPAIR = 'repair',
  SCRAP = 'scrap',
  RETURN_TO_SUPPLIER = 'return_to_supplier',
  SORT_AND_SCREEN = 'sort_and_screen',
  CUSTOMER_CONCESSION = 'customer_concession',
  DOWNGRADE = 'downgrade',
}

// ==================== INTERFACES ====================

export interface NCRDefect {
  id: string;
  code: string;
  description: string;
  quantity: number;
  location?: string;
  imageUrls?: string[];
}

export interface ContainmentAction {
  id: string;
  description: string;
  assignedTo: string;
  assignedToName: string;
  dueDate: Date;
  completedDate?: Date;
  status: 'pending' | 'in_progress' | 'completed';
  result?: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedDate?: Date;
}

export interface RootCauseAnalysis {
  method: string; // 5-Why, Fishbone, 8D, etc.
  description: string;
  findings: string[];
  rootCause: string;
  contributingFactors?: string[];
  analyzedBy: string;
  analyzedDate: Date;
  attachments?: string[];
}

export interface NCRDisposition {
  type: DispositionType;
  description: string;
  quantity: number;
  cost?: number;
  approvedBy: string;
  approvedDate: Date;
  executedBy?: string;
  executedDate?: Date;
  notes?: string;
}

export interface NCRAttachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedAt: Date;
  uploadedBy: string;
  category: 'evidence' | 'document' | 'photo' | 'report';
}

export interface NCR {
  id: string;
  ncrNumber: string;
  title: string;
  description: string;
  status: NCRStatus;
  category: NCRCategory;
  severity: NCRSeverity;
  priority: NCRPriority;

  // Source Information
  sourceType: 'inspection' | 'production' | 'customer' | 'supplier' | 'audit' | 'internal';
  sourceId?: string;
  sourceReference?: string;
  inspectionId?: string;
  inspectionNumber?: string;

  // Product Information
  productId?: string;
  productName: string;
  productCode: string;
  batchNumber?: string;
  lotNumber?: string;
  serialNumber?: string;

  // Quantity Details
  totalQuantity: number;
  affectedQuantity: number;
  defects: NCRDefect[];

  // Location
  discoveredLocation: string;
  workstation?: string;
  processStep?: string;

  // Discovery Information
  discoveredDate: Date;
  discoveredBy: string;
  discoveredByName: string;
  reportedDate: Date;

  // Containment
  containmentActions: ContainmentAction[];
  containmentStatus: 'not_required' | 'pending' | 'in_progress' | 'completed';

  // Root Cause Analysis
  rootCauseAnalysis?: RootCauseAnalysis;
  isRecurring: boolean;
  previousNCRs?: string[];

  // Disposition
  dispositions: NCRDisposition[];
  totalDispositionCost?: number;

  // CAPA Link
  capaRequired: boolean;
  capaId?: string;
  capaNumber?: string;

  // Customer Impact
  customerImpacted: boolean;
  customerName?: string;
  customerNotified?: boolean;
  customerNotifiedDate?: Date;

  // Supplier Impact
  supplierImpacted: boolean;
  supplierId?: string;
  supplierName?: string;
  supplierNotified?: boolean;
  supplierNotifiedDate?: Date;

  // Cost Impact
  estimatedCost?: number;
  actualCost?: number;
  costCategory?: string;

  // Closure
  closedBy?: string;
  closedByName?: string;
  closedDate?: Date;
  closureNotes?: string;
  effectivenessVerified?: boolean;
  effectivenessVerifiedBy?: string;
  effectivenessVerifiedDate?: Date;

  // Attachments
  attachments: NCRAttachment[];

  // Audit Fields
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}

export interface CreateNCRDto {
  title: string;
  description: string;
  category: NCRCategory;
  severity: NCRSeverity;
  priority: NCRPriority;
  sourceType: 'inspection' | 'production' | 'customer' | 'supplier' | 'audit' | 'internal';
  sourceId?: string;
  sourceReference?: string;
  inspectionId?: string;
  productId?: string;
  productName: string;
  productCode: string;
  batchNumber?: string;
  lotNumber?: string;
  totalQuantity: number;
  affectedQuantity: number;
  defects?: NCRDefect[];
  discoveredLocation: string;
  workstation?: string;
  processStep?: string;
  discoveredBy: string;
  discoveredByName: string;
  customerImpacted?: boolean;
  customerName?: string;
  supplierImpacted?: boolean;
  supplierId?: string;
  supplierName?: string;
}

export interface UpdateNCRDto extends Partial<CreateNCRDto> {
  status?: NCRStatus;
  containmentActions?: ContainmentAction[];
  rootCauseAnalysis?: RootCauseAnalysis;
  dispositions?: NCRDisposition[];
  capaRequired?: boolean;
  capaId?: string;
  closureNotes?: string;
}

export interface NCRFilters {
  status?: NCRStatus;
  category?: NCRCategory;
  severity?: NCRSeverity;
  priority?: NCRPriority;
  sourceType?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

// ==================== MOCK DATA ====================

// ==================== SERVICE CLASS ====================

export class NCRService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // Get all NCRs with optional filters
  static async getAllNCRs(filters?: NCRFilters): Promise<NCR[]> {

    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }

    const queryString = params.toString();
    const rows = await this.request<any[]>(`/quality/ncr${queryString ? `?${queryString}` : ''}`);
    return (Array.isArray(rows) ? rows : []).map((r) => ncrFromApi<NCR>(r));
  }

  // Create an NCR matching the backend CreateNCRDto (quality/ncr POST).
  // Backend expects: title, source, severity, description, reportedBy, reportedDate, assignedTo?
  static async create(data: {
    title: string;
    description: string;
    severity: string;
    source: string;
    reportedBy: string;
    reportedDate?: string;
    assignedTo?: string;
  }): Promise<NCR> {
    const created = await this.request<any>('/quality/ncr', {
      method: 'POST',
      body: JSON.stringify({
        title: data.title,
        description: data.description,
        severity: data.severity,
        source: data.source,
        reportedBy: data.reportedBy,
        reportedDate: data.reportedDate || new Date().toISOString().slice(0, 10),
        ...(data.assignedTo ? { assignedTo: data.assignedTo } : {}),
      }),
    });
    return ncrFromApi<NCR>(created);
  }

  // Get NCR by ID
  static async getNCRById(id: string): Promise<NCR> {
    return ncrFromApi<NCR>(await this.request<any>(`/quality/ncr/${id}`));
  }

  // Create a new NCR
  static async createNCR(data: CreateNCRDto): Promise<NCR> {

    const created = await this.request<any>('/quality/ncr', {
      method: 'POST',
      body: JSON.stringify(ncrCreateToApi(data)),
    });
    return ncrFromApi<NCR>(created);
  }

  // Update an NCR
  static async updateNCR(id: string, data: UpdateNCRDto): Promise<NCR> {

    // Only the fields the backend NCR record keeps; workflow moves go through assignNCR / closeNCR.
    const body: Record<string, unknown> = {};
    if (data.title) body.title = data.title;
    if (data.description) body.description = data.description;
    if (data.severity) body.severity = data.severity;
    if (data.containmentActions?.length) {
      body.containmentAction = data.containmentActions.map((c) => c.description).join('\n');
    }
    if (data.rootCauseAnalysis?.rootCause) body.rootCause = data.rootCauseAnalysis.rootCause;
    const updated = await this.request<any>(`/quality/ncr/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return ncrFromApi<NCR>(updated);
  }

  // Move an open NCR to another workflow stage and/or owner.
  static async assignNCR(id: string, data: { status?: NCRStatus; assignedTo?: string }): Promise<NCR> {
    const updated = await this.request<any>(`/quality/ncr/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return ncrFromApi<NCR>(updated);
  }

  // Reject an NCR raised in error.
  static async rejectNCR(id: string, reason: string): Promise<NCR> {
    const updated = await this.request<any>(`/quality/ncr/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return ncrFromApi<NCR>(updated);
  }

  // Add containment action
  static async addContainmentAction(id: string, action: Omit<ContainmentAction, 'id'>): Promise<NCR> {

    return this.request<NCR>(`/quality/ncr/${id}/containment`, {
      method: 'POST',
      body: JSON.stringify(action),
    });
  }

  // Add disposition
  static async addDisposition(id: string, disposition: Omit<NCRDisposition, 'id'>): Promise<NCR> {

    return this.request<NCR>(`/quality/ncr/${id}/disposition`, {
      method: 'POST',
      body: JSON.stringify(disposition),
    });
  }

  // Close NCR
  static async closeNCR(id: string, closureData: { closedBy: string; closedByName: string; closureNotes: string }): Promise<NCR> {

    const closed = await this.request<any>(`/quality/ncr/${id}/close`, {
      method: 'POST',
      body: JSON.stringify({ closureNotes: closureData.closureNotes }),
    });
    return ncrFromApi<NCR>(closed);
  }

  // Delete NCR
  static async deleteNCR(id: string): Promise<void> {

    await this.request<void>(`/quality/ncr/${id}`, {
      method: 'DELETE',
    });
  }

  // Get NCR statistics
  static async getNCRStatistics(): Promise<{
    total: number;
    open: number;
    closed: number;
    byStatus: Record<NCRStatus, number>;
    byCategory: Record<NCRCategory, number>;
    bySeverity: Record<NCRSeverity, number>;
    totalCost: number;
    avgResolutionDays: number;
  }> {

    const s = await this.request<any>('/quality/ncr/statistics');
    return {
      total: Number(s?.total ?? 0),
      open: Number(s?.open ?? 0),
      closed: Number(s?.closed ?? 0),
      byStatus: rekey(s?.byStatus, ncrStatusFromApi) as Record<NCRStatus, number>,
      byCategory: {} as Record<NCRCategory, number>,
      bySeverity: (s?.bySeverity ?? {}) as Record<NCRSeverity, number>,
      totalCost: 0,
      avgResolutionDays: Number(s?.avgResolutionDays ?? 0),
    };
  }
}

// Export singleton instance
export const ncrService = NCRService;
