import { useEffect, useState } from 'react';
import { crmService } from '@/services/crm.service';

export interface CrmCustomerFacts {
  id: string;
  name: string;
  industry: string;
  website: string;
  email: string;
  phone: string;
  address: string;
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const same = (a: unknown, b: unknown) => !!text(a) && text(a).toLowerCase() === text(b).toLowerCase();

/** One address line from whatever a record holds: text, a location, or street/city/... fields. */
export function addressText(v: any): string {
  if (!v) return '';
  if (typeof v === 'string') return v.trim();
  return [v.street ?? v.addressLine1 ?? v.address, v.city, v.state, v.postalCode ?? v.pincode, v.country]
    .map(text)
    .filter(Boolean)
    .join(', ');
}

/**
 * The CRM customer a record belongs to, found by id or by name. Quotes,
 * proposals and contacts only carry the customer's name or id.
 */
export function useCrmCustomer(ref: { id?: string | null; name?: string | null }): CrmCustomerFacts | null {
  const [customer, setCustomer] = useState<CrmCustomerFacts | null>(null);
  const { id, name } = ref;
  useEffect(() => {
    if (!id && !name) return;
    let active = true;
    crmService.customers
      .getAll()
      .then((rows: any[]) => {
        const c = (rows ?? []).find((r) => (id && r.id === id) || same(r.customerName ?? r.name, name));
        if (!active) return;
        setCustomer(
          c
            ? {
                id: c.id,
                name: text(c.customerName ?? c.name),
                industry: text(c.industry),
                website: text(c.website),
                email: text(c.email),
                phone: text(c.phone),
                address: addressText(c.address) || addressText(c) || text(c.location),
              }
            : null,
        );
      })
      .catch(() => active && setCustomer(null));
    return () => {
      active = false;
    };
  }, [id, name]);
  return customer;
}
