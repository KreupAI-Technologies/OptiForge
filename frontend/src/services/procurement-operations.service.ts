// Typed client for net-new procurement endpoints (notifications, budgets,
// vendor-performance analytics) served by the NestJS backend.

import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

export interface ProcurementNotification {
  id: string;
  companyId: string;
  type: string;
  priority: string;
  title: string;
  message?: string;
  read: boolean;
  action?: string;
  actionUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProcurementBudget {
  id: string;
  companyId: string;
  fiscalYear?: string;
  name: string;
  budgetType: string;
  budget: number;
  spent: number;
  committed: number;
  available: number;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetSummary {
  overview: {
    totalBudget: number;
    allocated: number;
    spent: number;
    committed: number;
    available: number;
    utilizationRate: number;
    savingsAchieved: number;
  };
  departmentBudgets: {
    name: string;
    budget: number;
    spent: number;
    committed: number;
    available: number;
  }[];
  categoryBudgets: {
    category: string;
    budget: number;
    spent: number;
    variance: number;
  }[];
}

export type PerformancePeriod = 'month' | 'quarter' | 'year';

/** One vendor in GET /procurement/vendor-performance/overview. Null = no data in the period. */
export interface VendorPerformanceMetric {
  vendorId: string;
  vendorName: string;
  vendorCode: string;
  category: string;
  evaluatedAt: string | null;
  overallScore: number | null;
  qualityScore: number | null;
  deliveryScore: number | null;
  priceScore: number | null;
  serviceScore: number | null;
  complianceScore: number | null;
  orderVolume: number;
  totalSpend: number;
  receipts: number;
  onTimeDeliveryRate: number | null;
  averageLeadTime: number | null;
  acceptanceRate: number | null;
  inspections: number;
  defectRate: number | null;
  riskLevel: 'low' | 'medium' | 'high' | null;
  trend: 'improving' | 'stable' | 'declining' | null;
}

export interface VendorPerformanceOverview {
  period: { name: PerformancePeriod; from: string; to: string };
  categories: string[];
  stats: {
    avgScore: number | null;
    avgScoreChange: number | null;
    onTimeRate: number | null;
    onTimeChange: number | null;
    acceptanceRate: number | null;
    acceptanceChange: number | null;
    totalSpend: number;
    previousSpend: number;
    orders: number;
    receipts: number;
    timedReceipts: number;
    avgLeadTime: number | null;
    evaluated: number;
    highRiskVendors: number;
    improvingVendors: number;
    decliningVendors: number;
  };
  trend: Array<{ month: string; evaluations: number; quality: number | null; delivery: number | null; price: number | null; service: number | null }>;
  categoryPerformance: Array<{ category: string; score: number; vendors: number }>;
  deliveryDistribution: Array<{ name: string; key: string; value: number }>;
  inspectionResults: Array<{ supplier: string; passed: number; failed: number; defectRate: number | null }>;
  vendors: VendorPerformanceMetric[];
}

async function getJson<T>(url: string): Promise<T> {
  const res = await sessionFetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

class ProcurementOperationsService {
  async getNotifications(
    companyId = 'default',
  ): Promise<ProcurementNotification[]> {
    const data = await getJson<ProcurementNotification[]>(
      `${API_BASE_URL}/procurement/notifications?companyId=${encodeURIComponent(companyId)}`,
    );
    return Array.isArray(data) ? data : [];
  }

  async markNotificationRead(id: string): Promise<void> {
    const res = await sessionFetch(`${API_BASE_URL}/procurement/notifications/${id}/read`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
  }

  async deleteNotification(id: string): Promise<void> {
    const res = await sessionFetch(`${API_BASE_URL}/procurement/notifications/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
  }

  async getBudgets(
    companyId = 'default',
    budgetType?: string,
  ): Promise<ProcurementBudget[]> {
    const params = new URLSearchParams({ companyId });
    if (budgetType) params.append('budgetType', budgetType);
    const data = await getJson<ProcurementBudget[]>(
      `${API_BASE_URL}/procurement/budgets?${params.toString()}`,
    );
    return Array.isArray(data) ? data : [];
  }

  async createBudget(
    payload: Partial<ProcurementBudget> & { name: string; budget: number },
  ): Promise<ProcurementBudget> {
    const res = await sessionFetch(`${API_BASE_URL}/procurement/budgets`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
  }

  async updateBudget(
    id: string,
    payload: Partial<ProcurementBudget> & { adjustmentReason?: string },
  ): Promise<ProcurementBudget> {
    const res = await sessionFetch(`${API_BASE_URL}/procurement/budgets/${id}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    return res.json();
  }

  async deleteBudget(id: string): Promise<void> {
    const res = await sessionFetch(`${API_BASE_URL}/procurement/budgets/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
  }

  async getBudgetSummary(
    companyId = 'default',
    fiscalYear?: string,
  ): Promise<BudgetSummary> {
    const params = new URLSearchParams({ companyId });
    if (fiscalYear) params.append('fiscalYear', fiscalYear);
    const data = await getJson<BudgetSummary>(
      `${API_BASE_URL}/procurement/budgets/summary?${params.toString()}`,
    );
    const empty: BudgetSummary = {
      overview: {
        totalBudget: 0,
        allocated: 0,
        spent: 0,
        committed: 0,
        available: 0,
        utilizationRate: 0,
        savingsAchieved: 0,
      },
      departmentBudgets: [],
      categoryBudgets: [],
    };
    if (!data || typeof data !== 'object') return empty;
    return {
      overview: { ...empty.overview, ...(data.overview || {}) },
      departmentBudgets: Array.isArray(data.departmentBudgets)
        ? data.departmentBudgets
        : [],
      categoryBudgets: Array.isArray(data.categoryBudgets)
        ? data.categoryBudgets
        : [],
    };
  }

  async getVendorPerformanceOverview(
    period: PerformancePeriod,
    category?: string,
  ): Promise<VendorPerformanceOverview> {
    const params = new URLSearchParams({ period });
    if (category && category !== 'all') params.append('category', category);
    return getJson<VendorPerformanceOverview>(
      `${API_BASE_URL}/procurement/vendor-performance/overview?${params.toString()}`,
    );
  }
}

export const procurementOperationsService = new ProcurementOperationsService();
