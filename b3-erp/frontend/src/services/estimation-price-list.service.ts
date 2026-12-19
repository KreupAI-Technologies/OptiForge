import { apiClient } from './api/client';

// ==================== TypeScript Interfaces ====================

export type PriceListStatus = 'active' | 'inactive' | 'draft' | 'expired';
export type PriceListType = 'standard' | 'promotional' | 'bulk' | 'custom';

export interface PriceList {
  id: string;
  companyId: string;
  priceListName: string;
  description?: string;
  currency: string;
  effectiveFrom?: string;
  effectiveTo?: string;
  status: PriceListStatus;
  totalItems: number;
  priceType: PriceListType;
  customerSegment?: string;
  lastUpdated?: string;
  updatedBy?: string;
  averageMargin: number;
  createdAt: string;
  updatedAt: string;
}

// ==================== Service Class ====================

class EstimationPriceListService {
  private baseUrl = '/estimation/price-lists';

  async create(companyId: string, data: Partial<PriceList>): Promise<PriceList> {
    const response = await apiClient.post<PriceList>(this.baseUrl, data);
    return response.data;
  }

  async findAll(
    companyId: string,
    filters?: { status?: PriceListStatus; priceType?: PriceListType }
  ): Promise<PriceList[]> {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.priceType) params.append('priceType', filters.priceType);
    const query = params.toString();
    const response = await apiClient.get<PriceList[]>(
      query ? `${this.baseUrl}?${query}` : this.baseUrl
    );
    return response.data;
  }

  async findOne(companyId: string, id: string): Promise<PriceList> {
    const response = await apiClient.get<PriceList>(`${this.baseUrl}/${id}`);
    return response.data;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<PriceList>
  ): Promise<PriceList> {
    const response = await apiClient.patch<PriceList>(`${this.baseUrl}/${id}`, data);
    return response.data;
  }

  async delete(companyId: string, id: string): Promise<void> {
    await apiClient.delete(`${this.baseUrl}/${id}`);
  }
}

export const estimationPriceListService = new EstimationPriceListService();
