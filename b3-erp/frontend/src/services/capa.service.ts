// Corrective and Preventive Action (CAPA) Service
// Handles CAPA operations for the Quality Module

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
import { capaFromApi, capaCreateToApi, capaStatusFromApi, capaTypeFromApi, rekey } from './quality-normalize';

// ==================== ENUMS ====================

export enum CAPAStatus {
  DRAFT = 'draft',
  PENDING_APPROVAL = 'pending_approval',
  APPROVED = 'approved',
  INITIATED = 'initiated',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTATION = 'implementation',
  VERIFICATION = 'verification',
  EFFECTIVENESS_REVIEW = 'effectiveness_review',
  CLOSED = 'closed',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

export enum CAPAType {
  CORRECTIVE = 'corrective',
  PREVENTIVE = 'preventive',
  BOTH = 'both',
}

export enum CAPASource {
  NCR = 'ncr',
  AUDIT = 'audit',
  CUSTOMER_COMPLAINT = 'customer_complaint',
  INSPECTION = 'inspection',
  MANAGEMENT_REVIEW = 'management_review',
  INTERNAL_OBSERVATION = 'internal_observation',
  SUPPLIER_ISSUE = 'supplier_issue',
  REGULATORY = 'regulatory',
  CONTINUOUS_IMPROVEMENT = 'continuous_improvement',
  OTHER = 'other',
}

export enum CAPAPriority {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum ActionStatus {
  NOT_STARTED = 'not_started',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  DELAYED = 'delayed',
  CANCELLED = 'cancelled',
}

// ==================== INTERFACES ====================

export interface CAPAAction {
  id: string;
  sequence: number;
  type: 'root_cause' | 'corrective' | 'preventive' | 'verification';
  description: string;
  expectedOutcome: string;
  assignedTo: string;
  assignedToName: string;
  department?: string;
  plannedStartDate: Date;
  plannedEndDate: Date;
  actualStartDate?: Date;
  actualEndDate?: Date;
  status: ActionStatus;
  completionPercentage: number;
  evidence?: string[];
  resources?: string[];
  estimatedCost?: number;
  actualCost?: number;
  notes?: string;
  verifiedBy?: string;
  verifiedDate?: Date;
  verificationNotes?: string;
}

export interface RootCauseAnalysis {
  method: string;
  description: string;
  problemStatement: string;
  findings: string[];
  rootCause: string;
  contributingFactors: string[];
  impactAnalysis: string;
  analyzedBy: string;
  analyzedDate: Date;
  reviewedBy?: string;
  reviewedDate?: Date;
  attachments?: string[];
}

export interface EffectivenessReview {
  id: string;
  reviewDate: Date;
  reviewedBy: string;
  reviewerName: string;
  criteria: string[];
  metricsEvaluated: {
    metric: string;
    targetValue: string;
    actualValue: string;
    status: 'met' | 'not_met' | 'partially_met';
    comments?: string;
  }[];
  recurrenceCheck: boolean;
  recurrenceDetails?: string;
  overallEffective: boolean;
  additionalActionsRequired: boolean;
  additionalActions?: string[];
  conclusion: string;
  nextReviewDate?: Date;
}

export interface CAPAAttachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedAt: Date;
  uploadedBy: string;
  category: 'evidence' | 'document' | 'photo' | 'report' | 'procedure';
}

export interface CAPAApproval {
  id: string;
  stage: 'initiation' | 'implementation' | 'closure';
  approver: string;
  approverName: string;
  approverRole: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedDate: Date;
  actionDate?: Date;
  comments?: string;
}

export interface CAPA {
  id: string;
  capaNumber: string;
  title: string;
  description: string;
  status: CAPAStatus;
  type: CAPAType;
  source: CAPASource;
  priority: CAPAPriority;

  // Source Reference
  sourceId?: string;
  sourceReference?: string;
  ncrId?: string;
  ncrNumber?: string;
  auditId?: string;
  auditReference?: string;

  // Problem Definition
  problemStatement: string;
  impactDescription: string;
  affectedAreas: string[];
  affectedProducts?: string[];
  affectedProcesses?: string[];

  // Root Cause Analysis
  rootCauseAnalysis?: RootCauseAnalysis;

  // Actions
  actions: CAPAAction[];
  totalActions: number;
  completedActions: number;
  overallProgress: number;

  // Timeline
  targetCompletionDate: Date;
  actualCompletionDate?: Date;
  initiatedDate?: Date;
  implementationStartDate?: Date;
  verificationStartDate?: Date;

  // Cost Tracking
  estimatedCost?: number;
  actualCost?: number;
  costSavings?: number;

  // Personnel
  ownerId: string;
  ownerName: string;
  ownerDepartment: string;
  sponsorId?: string;
  sponsorName?: string;
  teamMembers?: { id: string; name: string; role: string }[];

  // Approvals
  approvals: CAPAApproval[];

  // Effectiveness Review
  effectivenessReviews: EffectivenessReview[];
  effectivenessVerified: boolean;
  effectivenessVerifiedDate?: Date;
  effectivenessVerifiedBy?: string;

  // Risk Assessment
  riskLevel?: 'high' | 'medium' | 'low';
  riskMitigation?: string;

  // Documentation
  relatedProcedures?: string[];
  updatedProcedures?: string[];
  trainingRequired?: boolean;
  trainingCompleted?: boolean;
  trainingDetails?: string;

  // Attachments
  attachments: CAPAAttachment[];

  // Notes and Comments
  notes?: string;
  internalComments?: string;

  // Closure
  closedBy?: string;
  closedByName?: string;
  closedDate?: Date;
  closureNotes?: string;
  lessonsLearned?: string;

  // Audit Fields
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}

export interface CreateCAPADto {
  title: string;
  description: string;
  type: CAPAType;
  source: CAPASource;
  priority: CAPAPriority;
  sourceId?: string;
  sourceReference?: string;
  ncrId?: string;
  ncrNumber?: string;
  problemStatement: string;
  impactDescription: string;
  affectedAreas: string[];
  affectedProducts?: string[];
  affectedProcesses?: string[];
  targetCompletionDate: Date;
  ownerId: string;
  ownerName: string;
  ownerDepartment: string;
  sponsorId?: string;
  sponsorName?: string;
  estimatedCost?: number;
  riskLevel?: 'high' | 'medium' | 'low';
  notes?: string;
}

export interface UpdateCAPADto extends Partial<CreateCAPADto> {
  status?: CAPAStatus;
  rootCauseAnalysis?: RootCauseAnalysis;
  actions?: CAPAAction[];
  teamMembers?: { id: string; name: string; role: string }[];
  closureNotes?: string;
  lessonsLearned?: string;
}

export interface CAPAFilters {
  status?: CAPAStatus;
  type?: CAPAType;
  source?: CAPASource;
  priority?: CAPAPriority;
  ownerId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

// ==================== MOCK DATA ====================

// ==================== SERVICE CLASS ====================

export class CAPAService {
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

  // Get all CAPAs with optional filters
  static async getAllCAPAs(filters?: CAPAFilters): Promise<CAPA[]> {

    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }

    const queryString = params.toString();
    const rows = await this.request<any[]>(`/quality/capa${queryString ? `?${queryString}` : ''}`);
    return (Array.isArray(rows) ? rows : []).map((r) => capaFromApi<CAPA>(r));
  }

  // Create a CAPA matching the backend CreateCAPADto (quality/capa POST).
  // Backend requires: capaNumber, title, description, problemStatement,
  // rootCauseAnalysis, actionPlan, targetDate. Optional: priority, capaType, notes.
  static async create(data: {
    title: string;
    description: string;
    priority?: string;
    capaType?: string;
    problemStatement: string;
    rootCauseAnalysis: string;
    actionPlan: string;
    targetDate: string;
    notes?: string;
  }): Promise<CAPA> {
    return capaFromApi<CAPA>(await this.request<any>('/quality/capa', {
      method: 'POST',
      body: JSON.stringify({
        title: data.title,
        description: data.description,
        problemStatement: data.problemStatement,
        rootCauseAnalysis: data.rootCauseAnalysis,
        actionPlan: data.actionPlan,
        targetDate: data.targetDate,
        ...(data.priority ? { priority: data.priority } : {}),
        ...(data.capaType ? { capaType: data.capaType } : {}),
        ...(data.notes ? { notes: data.notes } : {}),
      }),
    }));
  }

  // Get CAPA by ID
  static async getCAPAById(id: string): Promise<CAPA> {
    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}`));
  }

  // Create a new CAPA
  static async createCAPA(data: CreateCAPADto): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>('/quality/capa', {
      method: 'POST',
      body: JSON.stringify(capaCreateToApi(data)),
    }));
  }

  // Update a CAPA
  static async updateCAPA(id: string, data: UpdateCAPADto): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }));
  }

  // Initiate a CAPA (move to initiated status)
  static async initiateCAPA(id: string, initiatorId?: string): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/initiate`, {
      method: 'POST',
      body: JSON.stringify({ initiatedBy: initiatorId }),
    }));
  }

  // Move CAPA to implementation phase
  static async implementCAPA(id: string, implementedBy?: string): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/implement`, {
      method: 'POST',
      body: JSON.stringify({ implementedBy }),
    }));
  }

  // Move CAPA to verification phase
  static async verifyCAPA(id: string, verifiedBy?: string, isEffective = true): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ verifiedBy, isEffective }),
    }));
  }

  // Close a CAPA
  static async closeCAPA(
    id: string,
    closureData: {
      closedBy: string;
      closedByName: string;
      closureNotes: string;
      lessonsLearned?: string;
    }
  ): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/close`, {
      method: 'POST',
      body: JSON.stringify({ closedBy: (closureData as any)?.closedByName ?? (closureData as any)?.closedBy }),
    }));
  }

  // Add action to CAPA
  static async addAction(id: string, action: Omit<CAPAAction, 'id'>): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/actions`, {
      method: 'POST',
      body: JSON.stringify(action),
    }));
  }

  // Add effectiveness review
  static async addEffectivenessReview(
    id: string,
    review: Omit<EffectivenessReview, 'id'>
  ): Promise<CAPA> {

    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/effectiveness-review`, {
      method: 'POST',
      body: JSON.stringify(review),
    }));
  }

  // Delete CAPA
  // Approve a CAPA that was submitted for approval.
  static async approveCAPA(id: string, approvedBy?: string): Promise<CAPA> {
    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(approvedBy ? { approvedBy } : {}),
    }));
  }

  // Reject a submitted CAPA; a reason is required.
  static async rejectCAPA(id: string, reason: string): Promise<CAPA> {
    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }));
  }

  // The owner starts work on an approved CAPA.
  static async startCAPA(id: string): Promise<CAPA> {
    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/start`, {
      method: 'POST',
      body: JSON.stringify({}),
    }));
  }

  // Actions done: hand the CAPA to quality for verification.
  static async submitForVerification(id: string): Promise<CAPA> {
    return capaFromApi<CAPA>(await this.request<any>(`/quality/capa/${id}/submit-verification`, {
      method: 'POST',
      body: JSON.stringify({}),
    }));
  }

  static async deleteCAPA(id: string): Promise<void> {

    await this.request<void>(`/quality/capa/${id}`, {
      method: 'DELETE',
    });
  }

  // Get CAPA statistics
  static async getCAPAStatistics(): Promise<{
    total: number;
    open: number;
    closed: number;
    overdue: number;
    byStatus: Record<CAPAStatus, number>;
    byType: Record<CAPAType, number>;
    byPriority: Record<CAPAPriority, number>;
    avgCompletionDays: number;
    effectivenessRate: number;
  }> {

    const s = await this.request<any>('/quality/capa/statistics');
    return {
      total: Number(s?.total ?? 0),
      open: Number(s?.open ?? 0),
      closed: Number(s?.closed ?? 0),
      overdue: Number(s?.overdue ?? 0),
      byStatus: rekey(s?.byStatus, capaStatusFromApi) as Record<CAPAStatus, number>,
      byType: rekey(s?.byType, capaTypeFromApi) as Record<CAPAType, number>,
      byPriority: rekey(s?.byPriority, (k) => k.toLowerCase()) as Record<CAPAPriority, number>,
      avgCompletionDays: Number(s?.avgCompletionDays ?? 0),
      effectivenessRate: Number(s?.effectivenessRate ?? 0),
    };
  }
}

// Export singleton instance
export const capaService = CAPAService;
