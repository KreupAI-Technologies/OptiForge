import { sessionFetch } from '@/lib/session';
import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type CostEstimateStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Converted to Order';

export type CostEstimateType = 'Preliminary' | 'Detailed' | 'Final' | 'Revised';

export interface CostEstimate {
  id: string;
  companyId: string;
  estimateNumber: string;
  title: string;
  description?: string;
  boqId?: string;
  projectId?: string;
  customerId?: string;
  customerName?: string;
  contactPerson?: string;
  category?: string;
  estimateType: CostEstimateType;
  status: CostEstimateStatus;
  version: number;
  currency: string;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  equipmentCost: number;
  subcontractorCost: number;
  directCost: number;
  indirectCost: number;
  contingency: number;
  contingencyPercentage: number;
  manufacturingOverheadPercent?: number;
  administrativeOverheadPercent?: number;
  totalCost: number;
  estimateDate?: string;
  validUntil?: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CostEstimateItem {
  id: string;
  costEstimateId: string;
  itemNumber: string;
  description: string;
  category: string;
  costType: 'Material' | 'Labor' | 'Equipment' | 'Overhead' | 'Subcontractor';
  unit: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  notes?: string;
  resourceRateId?: string;
}

export interface CostBreakdown {
  materialCost: number;
  laborCost: number;
  equipmentCost: number;
  overheadCost: number;
  subcontractorCost: number;
  directCost: number;
  indirectCost: number;
  contingency: number;
  totalCost: number;
  breakdown: { category: string; amount: number; percentage: number }[];
}

// ==================== Service Class ====================

class CostEstimateService {
  private baseUrl = '/estimation/cost-estimates';

  async create(
    companyId: string,
    data: Partial<CostEstimate>,
    items?: Partial<CostEstimateItem>[]
  ): Promise<CostEstimate> {
    const response = await apiClient.post<CostEstimate>(this.baseUrl, {
      estimate: data,
      items,
    });
    return response.data;
  }

  async findAll(
    companyId: string,
    filters?: {
      status?: CostEstimateStatus;
      customerId?: string;
      fromDate?: string;
      toDate?: string;
    }
  ): Promise<CostEstimate[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.customerId) params.append('customerId', filters.customerId);
    if (filters?.fromDate) params.append('fromDate', filters.fromDate);
    if (filters?.toDate) params.append('toDate', filters.toDate);

    const response = await apiClient.get<CostEstimate[]>(
      `${this.baseUrl}?${params.toString()}`
    );
    return response.data;
  }

  async findOne(companyId: string, id: string): Promise<CostEstimate> {
    const response = await apiClient.get<CostEstimate>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  /** The estimate's lines (GET /:id/items). */
  async findItems(id: string): Promise<CostEstimateItem[]> {
    const response = await apiClient.get<CostEstimateItem[]>(`${this.baseUrl}/${id}/items`);
    return Array.isArray(response.data) ? response.data : [];
  }

  /** Replace the lines of a draft or rejected estimate; totals are recalculated. */
  async replaceItems(id: string, items: Partial<CostEstimateItem>[]): Promise<CostEstimateItem[]> {
    const response = await apiClient.patch<CostEstimateItem[]>(`${this.baseUrl}/${id}/items`, items);
    return response.data;
  }

  async getCostBreakdown(companyId: string, id: string): Promise<CostBreakdown> {
    const response = await apiClient.get<CostBreakdown>(
      `${this.baseUrl}/${id}/cost-breakdown`
    );
    return response.data;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<CostEstimate>
  ): Promise<CostEstimate> {
    const response = await apiClient.patch<CostEstimate>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async submitForApproval(
    companyId: string,
    id: string,
    submittedBy: string
  ): Promise<CostEstimate> {
    const response = await apiClient.post<CostEstimate>(`${this.baseUrl}/${id}/submit`, {
      submittedBy,
    });
    return response.data;
  }

  async approve(
    companyId: string,
    id: string,
    approvedBy: string,
    notes?: string
  ): Promise<CostEstimate> {
    const response = await apiClient.post<CostEstimate>(`${this.baseUrl}/${id}/approve`, {
      approvedBy,
      notes,
    });
    return response.data;
  }

  async reject(
    companyId: string,
    id: string,
    rejectedBy: string,
    notes?: string
  ): Promise<CostEstimate> {
    const response = await apiClient.post<CostEstimate>(`${this.baseUrl}/${id}/reject`, {
      rejectedBy,
      notes,
    });
    return response.data;
  }

  async createVersion(
    companyId: string,
    id: string,
    createdBy: string
  ): Promise<CostEstimate> {
    const response = await apiClient.post<CostEstimate>(
      `${this.baseUrl}/${id}/create-version`,
      { createdBy }
    );
    return response.data;
  }

  async delete(companyId: string, id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }

  /**
   * Download an estimate as a rendered file (PDF by default). Returns the
   * binary Blob + a suggested filename derived from the Content-Disposition
   * header so the caller can trigger a browser download.
   */
  async downloadExport(
    companyId: string,
    id: string,
    format: 'pdf' | 'excel' | 'csv' = 'pdf'
  ): Promise<{ blob: Blob; filename: string }> {
    const base =
      process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const tenant =
      process.env.NEXT_PUBLIC_COMPANY_ID ||
      process.env.NEXT_PUBLIC_DEFAULT_COMPANY_ID ||
      companyId ||
      'default';
    const res = await sessionFetch(
      `${base}${this.baseUrl}/${id}/export?format=${encodeURIComponent(format)}`,
      {
        method: 'GET',
        credentials: 'include',
        headers: {},
      }
    );
    if (!res.ok) {
      throw new Error(`Export failed: ${res.status} ${res.statusText}`);
    }
    const blob = await res.blob();
    const disposition = res.headers.get('content-disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/);
    const ext = format === 'excel' ? 'xlsx' : format;
    const filename = match?.[1] || `estimate-${id}.${ext}`;
    return { blob, filename };
  }

  // Emails the estimate PDF to the customer; the returned record says whether
  // it was delivered (status 'sent') or not ('failed').
  async sendToCustomer(
    companyId: string,
    estimateId: string,
    data: {
      channel: 'email';
      recipient?: string;
      subject?: string;
      message?: string;
      includeTerms?: boolean;
      includePaymentSchedule?: boolean;
      validityDays?: number;
      sentBy?: string;
    }
  ): Promise<EstimateSendRecord> {
    const response = await apiClient.post<EstimateSendRecord>(
      `/estimation/workflow/send/${estimateId}`,
      data
    );
    return response.data;
  }
}

export interface EstimateSendRecord {
  id: string;
  companyId: string;
  estimateId: string;
  channel: string;
  recipient?: string;
  subject?: string;
  message?: string;
  includeTerms: boolean;
  includePaymentSchedule: boolean;
  validityDays?: number;
  status: string;
  sentAt?: string;
  sentBy?: string;
  createdAt: string;
}

export const costEstimateService = new CostEstimateService();
