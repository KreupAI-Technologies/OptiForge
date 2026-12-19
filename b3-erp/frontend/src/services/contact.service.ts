/**
 * Contact Service
 * Handles all contact-related API operations for the CRM module
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

// ============================================================================
// Interfaces
// ============================================================================

export type ContactType = 'primary' | 'secondary' | 'billing' | 'technical';
export type ContactStatus = 'active' | 'inactive' | 'vip';
export type ContactRole = 'Decision Maker' | 'Influencer' | 'User' | 'Gatekeeper' | 'Technical Buyer' | 'Economic Buyer';
export type Department = 'Sales' | 'Marketing' | 'IT' | 'Finance' | 'Operations' | 'HR' | 'Executive';

export interface ContactRoleData {
  id: string;
  role: ContactRole;
  department: Department;
  isPrimary: boolean;
}

export interface Contact {
  id: string;
  firstName: string;
  lastName: string;
  company: string;
  email: string;
  phone: string;
  position: string;
  type: ContactType;
  status: ContactStatus;
  value: number;
  createdAt: string;
  roles: ContactRoleData[];
  department?: Department;
  location?: string;
  lastContactDate?: string;
  linkedIn?: string;
}

export interface CreateContactDto {
  firstName: string;
  lastName: string;
  company: string;
  email: string;
  phone: string;
  position: string;
  type: ContactType;
  status?: ContactStatus;
  value?: number;
  roles?: ContactRoleData[];
  department?: Department;
  location?: string;
  linkedIn?: string;
}

export interface UpdateContactDto extends Partial<CreateContactDto> {}

export interface ContactFilters {
  status?: ContactStatus;
  role?: ContactRole;
  department?: Department;
  company?: string;
  location?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

// ============================================================================
// Contact Service Class
// ============================================================================

export class ContactService {
  private static async request<T>(
    endpoint: string,
    options?: RequestInit
  ): Promise<T> {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      throw new Error(`API Error: ${response.statusText}`);
    }

    // DELETE answers 204 No Content.
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }

  /**
   * Get all contacts with optional filters
   */
  static async getAllContacts(filters?: ContactFilters): Promise<Contact[]> {

    const queryParams = new URLSearchParams();
    if (filters?.status) queryParams.set('status', filters.status);
    if (filters?.role) queryParams.set('role', filters.role);
    if (filters?.department) queryParams.set('department', filters.department);
    if (filters?.company) queryParams.set('company', filters.company);
    if (filters?.search) queryParams.set('search', filters.search);
    if (filters?.page) queryParams.set('page', filters.page.toString());
    if (filters?.limit) queryParams.set('limit', filters.limit.toString());

    return this.request<Contact[]>(`/crm/contacts?${queryParams.toString()}`);
  }

  /**
   * Get contact by ID
   */
  static async getContactById(id: string): Promise<Contact> {
    return this.request<Contact>(`/crm/contacts/${id}`);
  }

  /**
   * Create a new contact
   */
  static async createContact(data: CreateContactDto): Promise<Contact> {
    return this.request<Contact>('/crm/contacts', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  /**
   * Update an existing contact
   */
  static async updateContact(id: string, data: UpdateContactDto): Promise<Contact> {
    return this.request<Contact>(`/crm/contacts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  /**
   * Delete a contact
   */
  static async deleteContact(id: string): Promise<void> {
    await this.request<void>(`/crm/contacts/${id}`, {
      method: 'DELETE',
    });
  }

  /**
   * Get contact statistics
   */
  static async getStatistics(): Promise<{
    totalContacts: number;
    activeContacts: number;
    vipContacts: number;
    totalValue: number;
    contactsByStatus: Record<string, number>;
    contactsByCompany: Record<string, number>;
  }> {

    return this.request<{
      totalContacts: number;
      activeContacts: number;
      vipContacts: number;
      totalValue: number;
      contactsByStatus: Record<string, number>;
      contactsByCompany: Record<string, number>;
    }>('/crm/contacts/statistics');
  }
}

// Export singleton instance
export const contactService = ContactService;
