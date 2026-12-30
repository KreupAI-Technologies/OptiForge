'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { compactMoney } from '@/lib/currency';
import { ContactService, type Contact } from '@/services/contact.service';
import { crmService } from '@/services/crm.service';

export interface RoleContact {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  title: string | null;
  openDeals: number;
  wonDeals: number;
  /** Null when the deals are in different currencies. */
  totalValue: number | null;
  currency: string | null;
}

const messageOf = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** The contacts that have a role, with a picker to give the role to another contact. */
export function RoleContactsDialog({
  role,
  onClose,
  onChanged,
}: {
  role: { id: string; name: string };
  onClose: () => void;
  onChanged: () => void;
}) {
  const [members, setMembers] = useState<RoleContact[] | null>(null);
  const [all, setAll] = useState<Contact[]>([]);
  const [picked, setPicked] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([crmService.contactRoles.getById(role.id), ContactService.getAllContacts()])
      .then(([detail, contacts]) => {
        if (!active) return;
        setMembers(detail.contacts ?? []);
        setAll(contacts);
      })
      .catch((e) => active && setError(messageOf(e, 'The contacts could not be loaded.')));
    return () => {
      active = false;
    };
  }, [role.id]);

  const others = all.filter((c) => !members?.some((m) => m.id === c.id));

  const add = async () => {
    const contact = all.find((c) => c.id === picked);
    if (!contact) return;
    setSaving(true);
    setError(null);
    try {
      const roles = contact.roles ?? [];
      await ContactService.updateContact(contact.id, {
        roles: [
          ...roles,
          { id: `r${Date.now()}`, role: role.name, department: contact.department!, isPrimary: roles.length === 0 },
        ],
      });
      setMembers((await crmService.contactRoles.getById(role.id)).contacts ?? []);
      setPicked('');
      onChanged();
    } catch (e) {
      setError(messageOf(e, 'The contact could not be added.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3"
      role="dialog"
      aria-modal="true"
      aria-label={`Contacts with the role ${role.name}`}
    >
      <div className="flex max-h-[80vh] w-full max-w-3xl flex-col rounded-lg bg-white">
        <div className="flex items-start justify-between border-b border-gray-200 px-3 py-2">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{role.name}</h2>
            <p className="text-sm text-gray-600">Contacts with this role, or with it as their job title</p>
          </div>
          <Button variant="ghost" size="icon" type="button" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>

        <div className="space-y-2 overflow-y-auto p-3">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}
          {!members && !error && <p className="py-6 text-center text-sm text-gray-500">Loading contacts…</p>}
          {members?.length === 0 && (
            <p className="py-6 text-center text-sm text-gray-500">No contact has this role yet. Add one below.</p>
          )}
          {members?.map((c) => (
            <div key={c.id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-3">
              <div className="text-sm text-gray-600">
                <Link href={`/crm/contacts/view/${c.id}`} className="font-semibold text-blue-600 hover:underline">
                  {c.name || 'No name'}
                </Link>
                <p>{[c.title, c.company].filter(Boolean).join(', ')}</p>
                <p>{[c.email, c.phone].filter(Boolean).join(' · ')}</p>
              </div>
              <dl className="grid shrink-0 grid-cols-3 gap-3 text-right text-sm">
                {[
                  ['Open deals', c.openDeals],
                  ['Won deals', c.wonDeals],
                  ['Deal value', c.totalValue === null ? 'Several currencies' : compactMoney(c.totalValue, c.currency)],
                ].map(([label, figure]) => (
                  <div key={label}>
                    <dt className="text-xs text-gray-600">{label}</dt>
                    <dd className="font-semibold text-gray-900">{figure}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>

        <div className="flex gap-2 border-t border-gray-200 px-3 py-2">
          <select
            aria-label="Contact to add"
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="">Choose a contact</option>
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {[`${c.firstName ?? ''} ${c.lastName ?? ''}`.trim() || 'No name', c.company].filter(Boolean).join(', ')}
              </option>
            ))}
          </select>
          <Button type="button" onClick={add} disabled={!picked || saving}>
            {saving ? 'Adding…' : 'Add to role'}
          </Button>
        </div>
      </div>
    </div>
  );
}
