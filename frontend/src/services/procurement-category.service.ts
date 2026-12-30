// Procurement Categories service.
// Hits the NestJS domain backend (OptiForge) at NEXT_PUBLIC_API_URL.
// Endpoint source of truth: procurement/controllers/procurement-category.controller.ts
//   @Controller('procurement/categories')

import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-001';

export interface ProcurementCategory {
  id: string;
  companyId: string;
  code?: string;
  name: string;
  description?: string;
  budget: number;
  spent: number;
  suppliers: number;
  items: number;
  manager?: string;
  priority: string;
  savingsTarget: number;
  actualSavings: number;
  status: string;
  supplierAssignments?: CategorySupplierAssignment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CategorySupplierAssignment {
  vendorId: string;
  vendorName?: string;
  role: 'primary' | 'secondary' | 'backup';
  allocationPct?: number;
}

export interface CategoryAnalytics {
  category: ProcurementCategory;
  budgetUtilizationPct: number;
  savingsAchievementPct: number;
  supplierSpendYtd: number;
  purchaseOrderCount: number;
  supplierSpend: Array<{
    vendorId: string;
    vendorName: string;
    role: string;
    allocationPct: number | null;
    spend: number;
    orders: number;
    sharePct: number;
  }>;
  savingsInitiatives: Array<{
    id: string;
    title: string;
    status: string;
    targetSavings: number;
    actualSavings: number;
  }>;
  sourcingStrategies: Array<{
    id: string;
    name: string;
    strategyType: string;
    status: string;
    progress: number;
  }>;
}

export type UpsertProcurementCategoryPayload = Partial<
  Omit<ProcurementCategory, 'id' | 'createdAt' | 'updatedAt'>
> & { name: string };

export interface CategoryOverview {
  year: number;
  categories: Array<{
    id: string;
    spentYtd: number;
    orders: number;
    utilization: number | null;
    actualSavings: number;
    initiatives: number;
    activeInitiatives: number;
    monthly: Array<{ month: string; spend: number }>;
    quarters: number[];
  }>;
  quarterly: Array<{ quarter: string; budget: number; spent: number }>;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status}) for ${path}`);
  }
  if (res.status === 204) return undefined as unknown as T;
  return res.json() as Promise<T>;
}

export const procurementCategoryService = {
  async getCategories(filters?: {
    priority?: string;
    status?: string;
  }): Promise<ProcurementCategory[]> {
    const params = new URLSearchParams();
    if (filters?.priority && filters.priority !== 'all')
      params.append('priority', filters.priority);
    if (filters?.status && filters.status !== 'all')
      params.append('status', filters.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const data = await request<any>(`/procurement/categories${qs}`);
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async createCategory(
    payload: UpsertProcurementCategoryPayload,
  ): Promise<ProcurementCategory> {
    return request<ProcurementCategory>('/procurement/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateCategory(
    id: string,
    payload: Partial<UpsertProcurementCategoryPayload>,
  ): Promise<ProcurementCategory> {
    return request<ProcurementCategory>(`/procurement/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  /** Replaces the category's supplier assignments. */
  async assignSuppliers(
    id: string,
    suppliers: CategorySupplierAssignment[],
  ): Promise<ProcurementCategory> {
    return request<ProcurementCategory>(`/procurement/categories/${id}/suppliers`, {
      method: 'PUT',
      body: JSON.stringify({ suppliers }),
    });
  },

  async setBudget(
    id: string,
    payload: { budget: number; savingsTarget?: number },
  ): Promise<ProcurementCategory> {
    return request<ProcurementCategory>(`/procurement/categories/${id}/budget`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  /** Live spend with assigned suppliers this year, budget use and savings per category. */
  async getOverview(): Promise<CategoryOverview> {
    return request<CategoryOverview>('/procurement/categories/overview');
  },

  async getAnalytics(id: string): Promise<CategoryAnalytics> {
    return request<CategoryAnalytics>(`/procurement/categories/${id}/analytics`);
  },

  async deleteCategory(id: string): Promise<void> {
    await request<void>(`/procurement/categories/${id}`, { method: 'DELETE' });
  },
};
