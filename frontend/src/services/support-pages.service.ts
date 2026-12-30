// Support pages service — hits NestJS domain backend (OptiForge) at NEXT_PUBLIC_API_URL.
import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
const COMPANY_ID = process.env.NEXT_PUBLIC_COMPANY_ID || 'company-001';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new Error(msg || `Request failed (${res.status}) for ${path}`);
  }
  if (res.status === 204) return undefined as unknown as T;
  return res.json() as Promise<T>;
}
function asArray<T>(d: any): T[] { return Array.isArray(d) ? d : (d?.data ?? []); }

export interface SupportOverview {
  activePolicies: number;
  breachesLast30Days: number;
  complianceRate: number;
  totalTickets: number;
  breachedTickets: number;
}

export interface OnboardingTask {
  id: string;
  companyId?: string;
  title: string;
  description?: string;
  status: 'pending' | 'in_progress' | 'completed';
  category: 'setup' | 'training' | 'data' | 'security';
  estimatedTime?: string;
  sortOrder?: number;
}

// Onboarding seed rows are stored under companyId 'company-1'.
const ONBOARDING_COMPANY = 'company-1';

export const supportPagesService = {
  // --- Support KPI overview (SLA compliance dashboard) ---
  async getSupportOverview(): Promise<SupportOverview> {
    const d = await request<{
      targets: unknown[];
      breaches: unknown[];
      resolutionCompliance: number | null;
      totalTickets: number;
    }>('/support/sla/dashboard');
    return {
      activePolicies: d.targets?.length ?? 0,
      breachesLast30Days: d.breaches?.length ?? 0,
      complianceRate: d.resolutionCompliance ?? 100,
      totalTickets: d.totalTickets ?? 0,
      breachedTickets: d.breaches?.length ?? 0,
    };
  },

  // --- Onboarding checklist tasks (net-new: /support/onboarding/tasks) ---
  async getOnboardingTasks(): Promise<OnboardingTask[]> {
    const res = await sessionFetch(`${API_BASE_URL}/support/onboarding/tasks`, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Request failed (${res.status}) for /support/onboarding/tasks`);
    return asArray<OnboardingTask>(await res.json());
  },
  async updateOnboardingTask(id: string, data: Partial<OnboardingTask>): Promise<OnboardingTask> {
    const res = await sessionFetch(`${API_BASE_URL}/support/onboarding/tasks/${id}`, {
      credentials: 'include',
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(`Request failed (${res.status}) for onboarding task ${id}`);
    return res.json() as Promise<OnboardingTask>;
  },

  async getHardwareAssets(): Promise<any[]> { return asArray(await request('/support/assets/hardware')); },
  async getAutomationRules(): Promise<any[]> { return asArray(await request('/support/automation/rules')); },
  async getScheduledChanges(): Promise<any[]> { return asArray(await request('/support/changes/scheduled')); },
  async getFaqs(): Promise<any[]> { return asArray(await request('/support/knowledge/faqs')); },
  async createFaq(data: Record<string, any>): Promise<any> {
    return request('/support/knowledge/faqs', {
      method: 'POST',
      body: JSON.stringify({ companyId: COMPANY_ID, ...data }),
    });
  },
  async updateFaq(id: string, data: Record<string, any>): Promise<any> {
    return request(`/support/knowledge/faqs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
  async deleteFaq(id: string): Promise<any> {
    return request(`/support/knowledge/faqs/${id}`, { method: 'DELETE' });
  },
  async rateFaq(id: string, helpful: boolean, current: { helpful: number; notHelpful: number }): Promise<any> {
    const body = helpful
      ? { helpful: (current.helpful ?? 0) + 1 }
      : { notHelpful: (current.notHelpful ?? 0) + 1 };
    return request(`/support/knowledge/faqs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  },
  async getSlaSettings(): Promise<any> { return await request('/support/sla/settings'); },
  async getTeamAgents(): Promise<any[]> { return asArray(await request('/support/team/agents')); },
  async getOmnichannel(): Promise<any[]> { return asArray(await request('/support/omnichannel')); },
  async getReportTemplates(): Promise<any[]> { return asArray(await request('/support/report-templates')); },

  // --- Scheduled Reports (support/report-schedules) ---
  async getReportSchedules(): Promise<any[]> { return asArray(await request('/support/report-schedules')); },
  async createReportSchedule(data: any): Promise<any> {
    return request('/support/report-schedules', { method: 'POST', body: JSON.stringify(data) });
  },
  async toggleReportSchedule(id: string, isActive: boolean): Promise<any> {
    return request(`/support/report-schedules/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
  },
  /** Sends the report for the period ending now; the schedule keeps its next run. */
  async runReportSchedule(id: string): Promise<any> {
    return request(`/support/report-schedules/${id}/run`, { method: 'POST' });
  },
  async deleteReportSchedule(id: string): Promise<void> {
    await request(`/support/report-schedules/${id}`, { method: 'DELETE' });
  },

  // --- Custom Reports (support/custom-reports) ---
  async getCustomReports(): Promise<any[]> { return asArray(await request('/support/custom-reports')); },
  async createCustomReport(data: any): Promise<any> {
    return request('/support/custom-reports', { method: 'POST', body: JSON.stringify(data) });
  },
  async deleteCustomReport(id: string): Promise<void> {
    await request(`/support/custom-reports/${id}`, { method: 'DELETE' });
  },
};
