/**
 * Contact Service
 * Handles all contact-related API operations for the CRM module
 */

import { crmService } from './crm.service';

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

export type UpdateContactDto = Partial<Pick<Contact, 'roles' | 'status' | 'department' | 'position'>>;

// ============================================================================
// Contact Service Class
// ============================================================================

const toContact = (c: any): Contact => ({
  ...c,
  company: c.customerName ?? '',
  type: c.contactType ?? 'primary',
  roles: Array.isArray(c.roles) ? c.roles : [],
  location: [c.city, c.state].filter(Boolean).join(', ') || undefined,
});

/** The contact list's view of crmService.contacts. */
export class ContactService {
  static async getAllContacts(): Promise<Contact[]> {
    const rows = await crmService.contacts.getAll();
    return (Array.isArray(rows) ? rows : []).map(toContact);
  }

  static async updateContact(id: string, data: UpdateContactDto): Promise<Contact> {
    return toContact(await crmService.contacts.update(id, data));
  }

  static async deleteContact(id: string): Promise<void> {
    await crmService.contacts.delete(id);
  }
}

// Export singleton instance
export const contactService = ContactService;
