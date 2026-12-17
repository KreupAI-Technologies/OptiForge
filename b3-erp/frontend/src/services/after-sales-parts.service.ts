/**
 * After-sales spare parts: catalog, requisitions (raise → approve / reject →
 * issue from stock) and consumption. Issuing records a consumption (SPC-…)
 * against the job and takes the quantities out of the spare-parts stock.
 */
import apiClient from '@/lib/api-client';

export interface CatalogPart {
  id: string;
  partNumber: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number | string;
  stockLevel: number;
  imageUrl: string | null;
  compatibility: string[] | null;
  leadTimeDays: number;
}

export interface RaiseRequisitionInput {
  items: { partId: string; quantity: number }[];
  priority?: 'low' | 'medium' | 'high' | 'urgent';
  department?: string;
  serviceRequestId?: string;
  customerName?: string;
  requiredDate?: string;
  deliveryLocation?: string;
  justification?: string;
}

/** Requisition / consumption records come back flattened (page fields + id, status, items). */
export type PartsRecord = Record<string, any> & { id: string; status: string; items: any[] };

const BASE = '/after-sales/parts';

export const AfterSalesPartsService = {
  async catalog(filters?: { category?: string; search?: string }): Promise<CatalogPart[]> {
    return (await apiClient.get<CatalogPart[]>('/after-sales/spare-parts', { params: filters })).data;
  },
  async requisitions(): Promise<PartsRecord[]> {
    return (await apiClient.get<PartsRecord[]>(`${BASE}/requisitions`)).data;
  },
  async consumption(): Promise<PartsRecord[]> {
    return (await apiClient.get<PartsRecord[]>(`${BASE}/consumption`)).data;
  },
  async raise(body: RaiseRequisitionInput): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/raise`, body)).data;
  },
  async approve(id: string, note?: string): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/${id}/approve`, { note })).data;
  },
  async reject(id: string, note: string): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/${id}/reject`, { note })).data;
  },
  async issue(id: string, note?: string): Promise<PartsRecord> {
    return (await apiClient.post<PartsRecord>(`${BASE}/requisitions/${id}/issue`, { note })).data;
  },
};
