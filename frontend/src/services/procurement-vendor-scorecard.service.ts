// Procurement Vendor Scorecards service.
// Hits the NestJS domain backend (OptiForge) at NEXT_PUBLIC_API_URL.
// Endpoint source of truth: procurement/controllers/vendor-scorecard.controller.ts
//   @Controller('procurement/vendor-scorecards')

import { sessionFetch } from '@/lib/session';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-001';

export interface VendorScorecard {
  id: string;
  companyId: string;
  vendorCode?: string;
  vendorName: string;
  category?: string;
  overallScore: number;
  qualityScore: number;
  deliveryScore: number;
  costScore: number;
  serviceScore: number;
  tier?: string;
  riskScore: number;
  riskLevel: string;
  totalSpend: number;
  totalOrders: number;
  lastEvaluated?: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
}

export type UpsertVendorScorecardPayload = Partial<
  Omit<VendorScorecard, 'id' | 'createdAt' | 'updatedAt'>
> & { vendorName: string };

export type ScorecardTier = 'platinum' | 'gold' | 'silver' | 'bronze';

/** One vendor's card: latest final evaluation (or provisional draft / hand-entered row). */
export interface SupplierCard {
  vendorId: string | null;
  vendorCode: string | null;
  vendorName: string;
  category: string;
  overallScore: number;
  qualityScore: number;
  deliveryScore: number;
  priceScore: number;
  responsivenessScore: number;
  complianceScore: number;
  grade: string | null;
  tier: ScorecardTier;
  trend: 'up' | 'down' | 'stable' | 'new';
  previousScore: number | null;
  rank: number;
  lastEvaluation: string | null;
  evaluationNumber: string | null;
  evaluations: number;
  provisional: boolean;
  source: 'evaluation' | 'scorecard';
  onTimeDeliveryPct: number | null;
  rejectionRatePct: number | null;
}

export interface ScorecardOverview {
  summary: {
    suppliers: number;
    evaluated: number;
    provisional: number;
    averageScore: number | null;
    topTier: number;
    belowThreshold: number;
    improving: number;
    declining: number;
    reviewDue: number;
    openActions: number;
    overdueActions: number;
    reviewIntervalDays: number;
  };
  suppliers: SupplierCard[];
  criteria: { key: string; label: string; weight: number; average: number | null }[];
  history: {
    quarter: string;
    evaluations: number;
    overall: number | null;
    quality: number | null;
    delivery: number | null;
    price: number | null;
    responsiveness: number | null;
  }[];
  categories: { category: string; suppliers: number; averageScore: number; topScore: number; topSupplier: string }[];
  tiers: { tier: ScorecardTier; count: number }[];
  actions: {
    vendorId: string;
    vendorName: string;
    evaluationNumber: string | null;
    action: string;
    assignedTo: string | null;
    dueDate: string | null;
    status: string;
    overdue: boolean;
  }[];
  needsPlan: { vendorName: string; overallScore: number; vendorId: string | null }[];
  pendingApproval: {
    id: string;
    evaluationNumber: string | null;
    vendorName: string;
    overallScore: number;
    grade: string | null;
    evaluatorId: string | null;
    evaluatorName: string | null;
    evaluationDate: string | null;
    status: string;
  }[];
  reviewDue: { vendorName: string; lastEvaluation: string | null }[];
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

export const procurementVendorScorecardService = {
  /** Scorecards built from vendor evaluations. */
  async getOverview(): Promise<ScorecardOverview> {
    return request<ScorecardOverview>('/procurement/vendor-scorecards/overview');
  },

  async getScorecards(filters?: {
    category?: string;
    tier?: string;
    status?: string;
  }): Promise<VendorScorecard[]> {
    const params = new URLSearchParams();
    if (filters?.category && filters.category !== 'all')
      params.append('category', filters.category);
    if (filters?.tier && filters.tier !== 'all')
      params.append('tier', filters.tier);
    if (filters?.status && filters.status !== 'all')
      params.append('status', filters.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const data = await request<any>(`/procurement/vendor-scorecards${qs}`);
    return Array.isArray(data) ? data : data?.data ?? [];
  },

  async createScorecard(
    payload: UpsertVendorScorecardPayload,
  ): Promise<VendorScorecard> {
    return request<VendorScorecard>('/procurement/vendor-scorecards', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateScorecard(
    id: string,
    payload: Partial<UpsertVendorScorecardPayload>,
  ): Promise<VendorScorecard> {
    return request<VendorScorecard>(`/procurement/vendor-scorecards/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteScorecard(id: string): Promise<void> {
    await request<void>(`/procurement/vendor-scorecards/${id}`, {
      method: 'DELETE',
    });
  },
};
