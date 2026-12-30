/**
 * Lead Service
 * Handles all lead-related API operations for the CRM module
 */

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

export interface Lead {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  status: LeadStatus;
  source: string;
  value: number;
  assignedTo: string;
  createdAt: string;
  lastContact: string;
}

export interface CreateLeadDto {
  name: string;
  company: string;
  email: string;
  phone: string;
  status?: LeadStatus;
  source: string;
  value: number;
  assignedTo: string;
}

export interface UpdateLeadDto extends Partial<CreateLeadDto> { }

export interface LeadFilters {
  status?: LeadStatus;
  source?: string;
  assignedTo?: string;
  search?: string;
  valueMin?: number;
  valueMax?: number;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface LeadActivity {
  id: string;
  leadId: string;
  type: 'call' | 'email' | 'meeting' | 'note' | 'status_change' | 'task' | 'proposal' | 'video_call';
  title: string;
  description: string;
  performedBy: string;
  timestamp: string;
  metadata?: {
    previousStatus?: string;
    newStatus?: string;
    duration?: string;
    outcome?: string;
    attachments?: number;
  };
}

/** The API keeps first/last name, leadSource and estimatedValue; the screens show name, source and value. */
function toLead(row: any): Lead {
  return {
    ...row,
    name: row.name ?? [row.firstName, row.lastName].filter((x) => x && x !== '-').join(' '),
    company: row.company ?? '',
    source: row.source ?? row.leadSource ?? '',
    value: Number(row.value ?? row.estimatedValue) || 0,
    assignedTo: row.assignedTo ?? '',
    lastContact: row.lastContact ?? row.lastContactDate ?? row.updatedAt ?? '',
  };
}

// ============================================================================
// Lead Service Class
// ============================================================================

export class LeadService {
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
      let message = `API Error: ${response.status} ${response.statusText}`;
      try {
        const body = await response.json();
        const m = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
        if (m) message = String(m);
      } catch {
        /* not JSON */
      }
      throw new Error(message);
    }

    if (response.status === 204) return undefined as T;
    return response.json();
  }

  /**
   * Get all leads with optional filters
   */
  static async getAllLeads(filters?: LeadFilters): Promise<Lead[]> {

    const queryParams = new URLSearchParams();
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.source) queryParams.set('source', filters.source);
    if (filters?.assignedTo) queryParams.set('assignedTo', filters.assignedTo);
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    // The API pages at 10 by default; the lead screens filter and page the full list themselves.
    queryParams.set('limit', (filters?.limit ?? 1000).toString());

    const res = await this.request<Lead[] | { data?: Lead[] }>(`/crm/leads?${queryParams.toString()}`);
    return (Array.isArray(res) ? res : (res?.data ?? [])).map(toLead);
  }

  /**
   * Get lead by ID
   */
  static async getLeadById(id: string): Promise<Lead> {
    return toLead(await this.request<Lead>(`/crm/leads/${id}`));
  }

  /**
   * Create a new lead
   */
  static async createLead(data: CreateLeadDto): Promise<Lead> {
    return this.request<Lead>('/crm/leads', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing lead
   */
  static async updateLead(id: string, data: UpdateLeadDto): Promise<Lead> {
    return this.request<Lead>(`/crm/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a lead
   */
  static async deleteLead(id: string): Promise<void> {
    await this.request<void>(`/crm/leads/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get lead activities
   */
  /** Stamp the lead's last-contact date (after a call, email or meeting). */
  static async updateLastContactDate(id: string): Promise<void> {
    await this.request<unknown>(`/crm/leads/${id}/update-contact-date`, { method: 'POST' });
  }

  /**
   * Create leads from CSV rows (headers: Name, Company, Email, Phone and
   * optionally Status, Source, Value, Assigned To). Rows are posted one by one
   * so a bad row is reported without stopping the rest.
   */
  static async importLeads(
    rows: Array<Record<string, string>>,
  ): Promise<{ created: number; failed: string[] }> {
    const pick = (row: Record<string, string>, ...keys: string[]) => {
      for (const k of Object.keys(row)) {
        if (keys.includes(k.trim().toLowerCase())) return (row[k] ?? '').trim();
      }
      return '';
    };
    const statuses: LeadStatus[] = ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
    let created = 0;
    const failed: string[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const name = pick(row, 'name', 'full name', 'contact');
      const company = pick(row, 'company', 'company name');
      const email = pick(row, 'email', 'email address');
      const phone = pick(row, 'phone', 'phone number');
      if (!name || !company || !email) {
        failed.push(`Row ${i + 2}: Name, Company and Email are required`);
        continue;
      }
      const [firstName, ...rest] = name.split(/\s+/);
      const status = pick(row, 'status').toLowerCase() as LeadStatus;
      const value = Number(pick(row, 'value', 'estimated value').replace(/[^0-9.]/g, ''));
      const payload: Record<string, unknown> = {
        firstName,
        lastName: rest.join(' ') || '-',
        company,
        email,
        leadSource: pick(row, 'source', 'lead source') || 'import',
      };
      if (phone) payload.phone = phone;
      if (statuses.includes(status)) payload.status = status;
      if (Number.isFinite(value) && value > 0) payload.estimatedValue = value;
      const assignedTo = pick(row, 'assigned to', 'owner');
      if (assignedTo) payload.assignedTo = assignedTo;
      try {
        await this.request('/crm/leads', { method: 'POST', body: JSON.stringify(payload) });
        created++;
      } catch (e) {
        failed.push(`Row ${i + 2} (${email}): ${e instanceof Error ? e.message : 'failed'}`);
      }
    }
    return { created, failed };
  }

  static async getLeadActivities(leadId: string): Promise<LeadActivity[]> {
    return this.request<LeadActivity[]>(`/crm/leads/${leadId}/activities`);
  }

  /**
   * Get lead statistics
   */
  static async getStatistics(): Promise<{
    totalLeads: number;
    newLeads: number;
    qualifiedLeads: number;
    totalValue: number;
    leadsByStatus: Record<string, number>;
    leadsBySource: Record<string, number>;
  }> {

    return this.request<{
      totalLeads: number;
      newLeads: number;
      qualifiedLeads: number;
      totalValue: number;
      leadsByStatus: Record<string, number>;
      leadsBySource: Record<string, number>;
    }>('/crm/leads/stats');
  }

  /**
   * Get source analytics
   */
  static async getSourceAnalytics(): Promise<any[]> {
    return this.request<any[]>('/crm/leads/analytics/sources');
  }

  /**
   * Get conversion stats
   */
  static async getConversionStats(): Promise<any> {
    return this.request<any>('/crm/leads/analytics/conversion');
  }

  /**
   * Trigger auto-assignment for a lead
   */
  static async autoAssign(id: string): Promise<Lead> {
    return this.request<Lead>(`/crm/leads/${id}/auto-assign`, {
      method: 'POST',
    });
  }
}

// Export singleton instance
export const leadService = LeadService;
