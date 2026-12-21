// Supplier onboarding applications.
// Endpoint source of truth: procurement/controllers/supplier-onboarding.controller.ts
//   @Controller('procurement/supplier-onboarding')
import apiClient from '@/lib/api-client';

export type OnboardingStatus =
  | 'submitted'
  | 'screening'
  | 'documentation'
  | 'verification'
  | 'approval'
  | 'approved'
  | 'rejected';

export const ONBOARDING_STAGES: OnboardingStatus[] = [
  'submitted',
  'screening',
  'documentation',
  'verification',
  'approval',
  'approved',
];

export interface OnboardingDocument {
  name: string;
  required: boolean;
  status: 'pending' | 'requested' | 'received' | 'verified' | 'rejected';
  reference?: string | null;
  expiryDate?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface OnboardingApplication {
  id: string;
  applicationNumber: string;
  companyName: string;
  contactName?: string | null;
  email?: string | null;
  phone?: string | null;
  category?: string | null;
  gstNumber?: string | null;
  panNumber?: string | null;
  address?: string | null;
  priority: 'high' | 'medium' | 'low';
  assignedTo?: string | null;
  riskScore?: number | null;
  status: OnboardingStatus;
  documents: OnboardingDocument[];
  history: Array<{ from: string | null; to: string; at: string; by: string | null; notes?: string | null }>;
  notes?: string | null;
  rejectionReason?: string | null;
  vendorId?: string | null;
  createdBy?: string | null;
  decidedAt?: string | null;
  decidedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingDetails {
  companyName?: string;
  contactName?: string;
  email?: string;
  phone?: string;
  category?: string;
  gstNumber?: string;
  panNumber?: string;
  address?: string;
  priority?: 'high' | 'medium' | 'low';
  assignedTo?: string;
  riskScore?: number;
  notes?: string;
}

/** The message the backend gave for a failed request, if any. */
export function onboardingError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  const m = data?.message;
  if (Array.isArray(m)) return m.join('; ');
  if (typeof m === 'string' && m) return m;
  return err instanceof Error && err.message ? err.message : fallback;
}

const BASE = '/procurement/supplier-onboarding';

export const supplierOnboardingService = {
  async list(filters?: { status?: string; search?: string }): Promise<OnboardingApplication[]> {
    const { data } = await apiClient.get<OnboardingApplication[]>(BASE, { params: filters });
    return Array.isArray(data) ? data : [];
  },
  async get(id: string): Promise<OnboardingApplication> {
    return (await apiClient.get<OnboardingApplication>(`${BASE}/${id}`)).data;
  },
  async create(payload: OnboardingDetails & { companyName: string; requiredDocuments?: string[] }): Promise<OnboardingApplication> {
    return (await apiClient.post<OnboardingApplication>(BASE, payload)).data;
  },
  async update(id: string, payload: OnboardingDetails): Promise<OnboardingApplication> {
    return (await apiClient.patch<OnboardingApplication>(`${BASE}/${id}`, payload)).data;
  },
  async advance(id: string, notes?: string): Promise<OnboardingApplication> {
    return (await apiClient.post<OnboardingApplication>(`${BASE}/${id}/advance`, { notes })).data;
  },
  async requestDocuments(id: string, payload: { documents?: string[]; message?: string }): Promise<OnboardingApplication> {
    return (await apiClient.post<OnboardingApplication>(`${BASE}/${id}/request-documents`, payload)).data;
  },
  async updateDocument(
    id: string,
    payload: { name: string; status: OnboardingDocument['status']; reference?: string; expiryDate?: string; required?: boolean },
  ): Promise<OnboardingApplication> {
    return (await apiClient.post<OnboardingApplication>(`${BASE}/${id}/documents`, payload)).data;
  },
  async approve(id: string, notes?: string): Promise<{ application: OnboardingApplication; vendor: { id: string } }> {
    return (await apiClient.post(`${BASE}/${id}/approve`, { notes })).data;
  },
  async reject(id: string, reason: string): Promise<OnboardingApplication> {
    return (await apiClient.post<OnboardingApplication>(`${BASE}/${id}/reject`, { reason })).data;
  },
};
