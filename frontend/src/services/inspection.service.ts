// Quality Inspection Service
// Handles quality inspection operations for the Quality Module

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
import { sessionFetch, responseError } from '@/lib/session';
import { inspectionFromApi, inspectionCreateToApi, inspectionStatusFromApi, inspectionTypeFromApi, inspectionResultFromApi, rekey, INSPECTION_RESULT_TO_API } from './quality-normalize';

// ==================== ENUMS ====================

export enum InspectionStatus {
  DRAFT = 'draft',
  SCHEDULED = 'scheduled',
  IN_PROGRESS = 'in_progress',
  PENDING_REVIEW = 'pending_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
}

export enum InspectionType {
  INCOMING = 'incoming',
  IN_PROCESS = 'in_process',
  FINAL = 'final',
  FIRST_ARTICLE = 'first_article',
  PERIODIC = 'periodic',
  SUPPLIER = 'supplier',
  CUSTOMER = 'customer',
}

export enum InspectionResult {
  PASS = 'pass',
  FAIL = 'fail',
  CONDITIONAL = 'conditional',
  PENDING = 'pending',
}

export enum DefectSeverity {
  CRITICAL = 'critical',
  MAJOR = 'major',
  MINOR = 'minor',
  COSMETIC = 'cosmetic',
}

// ==================== INTERFACES ====================

export interface InspectionCheckpoint {
  id: string;
  sequence: number;
  name: string;
  description: string;
  specification: string;
  tolerance?: string;
  unit?: string;
  method: string;
  result?: InspectionResult;
  measuredValue?: string;
  notes?: string;
  defects?: InspectionDefect[];
  inspectedAt?: Date;
  inspectedBy?: string;
}

export interface InspectionDefect {
  id: string;
  checkpointId: string;
  code: string;
  description: string;
  severity: DefectSeverity;
  quantity: number;
  location?: string;
  imageUrls?: string[];
  ncrId?: string;
  createdAt: Date;
}

export interface InspectionAttachment {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  fileUrl: string;
  uploadedAt: Date;
  uploadedBy: string;
}

export interface Inspection {
  id: string;
  inspectionNumber: string;
  type: InspectionType;
  status: InspectionStatus;

  // Reference Information
  workOrderId?: string;
  workOrderNumber?: string;
  productId?: string;
  productName: string;
  productCode: string;
  batchNumber?: string;
  lotNumber?: string;

  // Quantity Information
  totalQuantity: number;
  sampledQuantity: number;
  passedQuantity: number;
  failedQuantity: number;

  // Template Reference
  templateId?: string;
  templateName?: string;

  // Checkpoints and Results
  checkpoints: InspectionCheckpoint[];
  overallResult: InspectionResult;
  defectSummary: {
    critical: number;
    major: number;
    minor: number;
    cosmetic: number;
    total: number;
  };

  // Scheduling
  scheduledDate: Date;
  startedAt?: Date;
  completedAt?: Date;

  // Personnel
  inspectorId: string;
  inspectorName: string;
  reviewerId?: string;
  reviewerName?: string;
  approvedBy?: string;
  approvedAt?: Date;

  // Location
  location?: string;
  workstation?: string;

  // Related Records
  relatedNCRs?: string[];
  relatedCAPAs?: string[];

  // Notes and Attachments
  notes?: string;
  attachments: InspectionAttachment[];

  // Audit Fields
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy: string;
}

export interface InspectionStatistics {
  totalInspections: number;
  passRate: number;
  failRate: number;
  avgDefectsPerInspection: number;
  byStatus: Record<InspectionStatus, number>;
  byType: Record<InspectionType, number>;
  byResult: Record<InspectionResult, number>;
  defectsByType: {
    critical: number;
    major: number;
    minor: number;
    cosmetic: number;
  };
  recentTrend: {
    date: string;
    passRate: number;
    inspectionCount: number;
  }[];
}

export interface CreateInspectionDto {
  inspectionName?: string;
  priority?: string;
  type: InspectionType;
  workOrderId?: string;
  workOrderNumber?: string;
  productId?: string;
  productName: string;
  productCode: string;
  batchNumber?: string;
  lotNumber?: string;
  totalQuantity: number;
  sampledQuantity: number;
  templateId?: string;
  scheduledDate: Date;
  inspectorId: string;
  inspectorName: string;
  location?: string;
  workstation?: string;
  notes?: string;
}

export interface UpdateInspectionDto extends Partial<CreateInspectionDto> {
  status?: InspectionStatus;
  checkpoints?: InspectionCheckpoint[];
  overallResult?: InspectionResult;
  reviewerId?: string;
  reviewerName?: string;
}

export interface InspectionFilters {
  status?: InspectionStatus;
  type?: InspectionType;
  result?: InspectionResult;
  inspectorId?: string;
  productId?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
}

// ==================== SERVICE CLASS ====================

export interface QualityDashboardData {
  hours: number;
  inspectionCount: number;
  metrics: Array<{
    id: string;
    name: string;
    value: number | null;
    target: number;
    unit: string;
    higherIsBetter: boolean;
    previous: number | null;
    trend: 'up' | 'down' | 'stable';
    status: 'good' | 'warning' | 'critical' | 'unknown';
  }>;
  spc: {
    parameters: Array<{ code: string; name: string; readings: number }>;
    parameter: string | null;
    points: Array<{ id: string; timestamp: string; value: number; sampleNumber: number }>;
    specLimits: { lsl: number | null; usl: number | null };
  };
  pareto: Array<{ category: string; count: number; percentage: number; cumulative: number }>;
  inspections: Array<{
    id: string;
    inspectionNumber: string;
    partNumber: string;
    batchId: string;
    inspector: string;
    timestamp: string;
    status: 'pass' | 'fail' | 'hold';
    defects: string[];
    measurements: Array<{ name: string; value: number; spec: { min: number; max: number } }>;
  }>;
}

export class InspectionService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await sessionFetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw await responseError(response);
    }

    return response.json();
  }

  // Get all inspections with optional filters
  static async getAllInspections(filters?: InspectionFilters): Promise<Inspection[]> {

    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }

    const queryString = params.toString();
    const rows = await this.request<any[]>(`/quality/inspection${queryString ? `?${queryString}` : ''}`);
    return (Array.isArray(rows) ? rows : []).map((r) => inspectionFromApi<Inspection>(r));
  }

  // Get inspection by ID
  static async getInspectionById(id: string): Promise<Inspection> {
    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}`));
  }

  /** Quality control dashboard (metrics vs previous window, SPC, Pareto, latest inspections). */
  static async getDashboard(hours: number, parameter?: string): Promise<QualityDashboardData> {
    const params = new URLSearchParams({ hours: String(hours) });
    if (parameter) params.set('parameter', parameter);
    return this.request<QualityDashboardData>(`/quality/inspection/dashboard?${params.toString()}`);
  }

  // Get inspection statistics
  static async getInspectionStatistics(id?: string): Promise<InspectionStatistics> {

    const endpoint = id ? `/quality/inspection/${id}/statistics` : '/quality/inspection/statistics';
    if (id) return this.request<InspectionStatistics>(endpoint);
    const s = await this.request<any>(endpoint);
    const defects = s?.defectsByType ?? {};
    return {
      totalInspections: Number(s?.totalInspections ?? 0),
      passRate: Number(s?.passRate ?? 0),
      failRate: Number(s?.failRate ?? 0),
      avgDefectsPerInspection: Number(s?.avgDefectsPerInspection ?? 0),
      byStatus: rekey(s?.byStatus, inspectionStatusFromApi) as Record<InspectionStatus, number>,
      byType: rekey(s?.byType, inspectionTypeFromApi) as Record<InspectionType, number>,
      byResult: rekey(s?.byResult, inspectionResultFromApi) as Record<InspectionResult, number>,
      defectsByType: {
        critical: Number(defects.critical ?? 0),
        major: Number(defects.major ?? 0),
        minor: Number(defects.minor ?? 0),
        cosmetic: 0,
      },
      recentTrend: [],
    };
  }

  // Create a new inspection
  static async createInspection(data: CreateInspectionDto): Promise<Inspection> {

    return inspectionFromApi<Inspection>(await this.request<any>('/quality/inspection', {
      method: 'POST',
      body: JSON.stringify(inspectionCreateToApi(data)),
    }));
  }

  // Record the outcome of an inspection (completes it for QC approval).
  static async recordResult(
    id: string,
    data: {
      result: InspectionResult;
      acceptedQuantity: number;
      rejectedQuantity: number;
      criticalDefects?: number;
      majorDefects?: number;
      minorDefects?: number;
      notes?: string;
    },
  ): Promise<Inspection> {
    const { result, ...rest } = data;
    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}/record-result`, {
      method: 'POST',
      body: JSON.stringify({ ...rest, result: INSPECTION_RESULT_TO_API[result] ?? 'Passed' }),
    }));
  }

  // Update an inspection
  static async updateInspection(id: string, data: UpdateInspectionDto): Promise<Inspection> {

    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }));
  }

  // Start an inspection
  static async startInspection(id: string): Promise<Inspection> {

    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}/start`, {
      method: 'POST',
    }));
  }

  // Submit inspection for review
  static async submitInspection(id: string): Promise<Inspection> {

    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}/submit`, {
      method: 'POST',
    }));
  }

  // Approve an inspection
  static async approveInspection(id: string, approverId?: string): Promise<Inspection> {

    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approvedBy: approverId }),
    }));
  }

  // Reject an inspection
  static async rejectInspection(id: string, rejectedBy?: string, reason?: string): Promise<Inspection> {

    return inspectionFromApi<Inspection>(await this.request<any>(`/quality/inspection/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ rejectedBy, reason }),
    }));
  }

  // Delete an inspection
  static async deleteInspection(id: string): Promise<void> {

    await this.request<void>(`/quality/inspection/${id}`, {
      method: 'DELETE',
    });
  }
}

// Export singleton instance
export const inspectionService = InspectionService;
