/**
 * Advanced Features Service: AI Insights and OCR documents.
 * The server scopes everything to the signed-in company.
 */
import apiClient from '@/lib/api-client';

async function request<T>(path: string): Promise<T> {
  return call<T>(() => apiClient.get(path), 'Advanced Features request failed');
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err: any) {
    const msg = err?.response?.data?.message;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg || fallback);
  }
}

// ---------------------------------------------------------------------------
// AI Insights
// ---------------------------------------------------------------------------
export interface AiInsight {
  id: string;
  companyId: string;
  category: string;
  title: string;
  description?: string | null;
  severity: string;
  confidence: number;
  module?: string | null;
  status: string;
  createdAt: string;
}

export interface AiInsightListResponse {
  data: AiInsight[];
  total: number;
}

export interface AiInsightStats {
  total: number;
  byCategory: Record<string, number>;
  bySeverity: Record<string, number>;
  avgConfidence: number;
}

// ---------------------------------------------------------------------------
// OCR Documents
// ---------------------------------------------------------------------------
export interface OcrField {
  name: string;
  label: string;
  value: string;
  /** The text line the value was read from. */
  source: string;
}

export const OCR_DOC_TYPES = [
  { value: 'invoice', label: 'Invoice' },
  { value: 'purchase_order', label: 'Purchase order' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'delivery_challan', label: 'Delivery challan' },
  { value: 'other', label: 'Other' },
] as const;

export interface OcrDocument {
  id: string;
  fileName: string;
  docType: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | string;
  /** 0..1 */
  confidence: number;
  uploadedAt: string;
  processedAt?: string | null;
  fileUrl?: string | null;
  fields: OcrField[];
  pages?: number | null;
  method?: 'tesseract' | 'pdf-text' | 'pdf-ocr' | string | null;
  error?: string | null;
  uploadedBy?: string | null;
  /** Only on the detail call. */
  text?: string;
}

export interface OcrDocumentListResponse {
  data: OcrDocument[];
  total: number;
}

export interface OcrStats {
  total: number;
  byStatus: Record<string, number>;
  completed: number;
  processing: number;
  queued: number;
  failed: number;
  avgConfidence: number;
}

export const advancedFeaturesService = {
  async listInsights(): Promise<AiInsightListResponse> {
    const res = await request<Partial<AiInsightListResponse>>(
      '/advanced-features/ai-insights',
    );
    const data = Array.isArray(res?.data) ? (res!.data as AiInsight[]) : [];
    return { data, total: res?.total ?? data.length };
  },

  async insightStats(): Promise<AiInsightStats> {
    const res = await request<Partial<AiInsightStats>>(
      '/advanced-features/ai-insights/stats',
    );
    return {
      total: res?.total ?? 0,
      byCategory: res?.byCategory ?? {},
      bySeverity: res?.bySeverity ?? {},
      avgConfidence: res?.avgConfidence ?? 0,
    };
  },

  async listOcrDocuments(): Promise<OcrDocumentListResponse> {
    const res = await request<Partial<OcrDocumentListResponse>>(
      '/advanced-features/ocr-documents',
    );
    const data = Array.isArray(res?.data) ? (res!.data as OcrDocument[]) : [];
    return { data, total: res?.total ?? data.length };
  },

  async ocrStats(): Promise<OcrStats> {
    const res = await request<Partial<OcrStats>>(
      '/advanced-features/ocr-documents/stats',
    );
    return {
      total: res?.total ?? 0,
      byStatus: res?.byStatus ?? {},
      completed: res?.completed ?? 0,
      processing: res?.processing ?? 0,
      queued: res?.queued ?? 0,
      failed: res?.failed ?? 0,
      avgConfidence: res?.avgConfidence ?? 0,
    };
  },

  async uploadOcrDocument(file: File, docType: string): Promise<OcrDocument> {
    const form = new FormData();
    form.append('file', file);
    form.append('docType', docType);
    return call<OcrDocument>(() => apiClient.post('/advanced-features/ocr-documents', form), `Failed to upload ${file.name}`);
  },

  async getOcrDocument(id: string): Promise<OcrDocument> {
    return call<OcrDocument>(() => apiClient.get(`/advanced-features/ocr-documents/${id}`), 'OCR document not found');
  },

  async reprocessOcrDocument(id: string): Promise<OcrDocument> {
    return call<OcrDocument>(() => apiClient.post(`/advanced-features/ocr-documents/${id}/reprocess`), 'Failed to read the document again');
  },
};
