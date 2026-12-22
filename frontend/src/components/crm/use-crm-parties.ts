'use client';

import { useEffect, useMemo, useState } from 'react';
import { crmService } from '@/services/crm.service';

export interface CrmPartyCustomer {
  id: string;
  name: string;
}
export interface CrmPartyContact {
  id: string;
  name: string;
  customerId: string;
}

/** CRM customers and their contacts, for interaction / activity forms. */
export function useCrmParties() {
  const [customers, setCustomers] = useState<CrmPartyCustomer[]>([]);
  const [contacts, setContacts] = useState<CrmPartyContact[]>([]);

  useEffect(() => {
    let live = true;
    crmService.customers
      .getAll()
      .then((rows: any[]) => {
        if (!live) return;
        setCustomers(
          (Array.isArray(rows) ? rows : [])
            .map((c) => ({ id: String(c.id), name: c.customerName ?? c.name ?? c.companyName ?? '' }))
            .filter((c) => c.name)
            .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')),
        );
      })
      .catch(() => live && setCustomers([]));
    crmService.contacts
      .getAll()
      .then((rows: any[]) => {
        if (!live) return;
        setContacts(
          (Array.isArray(rows) ? rows : []).map((c: any) => ({
            id: String(c.id),
            name: [c.firstName, c.lastName].filter(Boolean).join(' ') || c.email || '',
            customerId: c.customerId ?? '',
          })),
        );
      })
      .catch(() => live && setContacts([]));
    return () => {
      live = false;
    };
  }, []);

  const byName = useMemo(() => new Map(customers.map((c) => [c.name, c.id])), [customers]);
  /** Contact names of the customer with this name. */
  const contactsOf = (customerName: string): string[] => {
    const id = byName.get(customerName);
    return id ? contacts.filter((c) => c.customerId === id).map((c) => c.name) : [];
  };

  return { customers: customers.map((c) => c.name), contactsOf };
}
