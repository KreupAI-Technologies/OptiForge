'use client';

import { Building2, Edit, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog';
import { RoleContactsDialog } from '@/components/crm/RoleContactsDialog';
import { Button } from '@/components/ui/button';
import { compactMoney } from '@/lib/currency';
import { dateText } from '@/lib/date-text';
import { codeText } from '@/lib/readable';
import { crmService } from '@/services/crm.service';

interface ContactRole {
  id: string;
  name: string;
  description: string | null;
  category: string;
  influenceLevel: number;
  isDecisionMaker: boolean;
  status: string;
  createdAt: string;
  contactCount: number;
  dealCount: number;
  avgDealSize: number | null;
  dealCurrency: string | null;
  winRate: number | null;
}

const ROLE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Role name', required: true },
  { key: 'category', label: 'Category', type: 'select', list: 'crm_contact_role_category', required: true },
  { key: 'description', label: 'Description', type: 'textarea', wide: true },
  { key: 'influenceLevel', label: 'Influence score (0-100)', type: 'number', min: 0 },
  { key: 'status', label: 'Status', type: 'select', options: ['active', 'inactive'], required: true },
  { key: 'isDecisionMaker', label: 'Decision maker', type: 'checkbox' },
];

type SortKey = 'influenceLevel' | 'name' | 'contactCount' | 'avgDealSize';

const influenceLabel = (score: number) =>
  score >= 90 ? 'Critical' : score >= 75 ? 'High' : score >= 60 ? 'Medium' : score >= 45 ? 'Moderate' : 'Low';

const messageOf = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export default function ContactRolesPage() {
  const [roles, setRoles] = useState<ContactRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('influenceLevel');
  const [viewing, setViewing] = useState<ContactRole | null>(null);
  const [editing, setEditing] = useState<Partial<ContactRole> | null>(null);

  const load = useCallback(async () => {
    try {
      setRoles(await crmService.contactRoles.getAll());
      setError(null);
    } catch (e) {
      setError(messageOf(e, 'The contact roles could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const remove = async (role: ContactRole) => {
    if (!window.confirm(`Delete the role ${role.name}?`)) return;
    try {
      await crmService.contactRoles.delete(role.id);
      await load();
    } catch (e) {
      setError(messageOf(e, 'The role could not be deleted.'));
    }
  };

  const term = searchTerm.toLowerCase();
  const shown = roles
    .filter((r) => category === 'all' || r.category === category)
    .filter((r) => [r.name, r.description, r.category].some((v) => (v ?? '').toLowerCase().includes(term)))
    .sort((a, b) =>
      sortBy === 'name' ? a.name.localeCompare(b.name) : (Number(b[sortBy]) || 0) - (Number(a[sortBy]) || 0),
    );

  const cards = [
    ['Active roles', roles.filter((r) => r.status === 'active').length],
    ['Decision maker roles', roles.filter((r) => r.isDecisionMaker).length],
    ['Roles without a contact', roles.filter((r) => r.contactCount === 0).length],
  ];

  return (
    <div className="space-y-2 p-3">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Contact Roles</h1>
        <Button type="button" onClick={() => setEditing({ status: 'active', influenceLevel: 50 })}>
          <Plus /> New Role
        </Button>
      </div>
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
            <p className="text-sm text-gray-600">{label}</p>
            <p className="text-xl font-semibold text-gray-900">{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 rounded-lg border border-gray-200 bg-white p-3">
        <div className="relative min-w-[240px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search roles"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-8 w-full rounded border border-gray-300 px-2 pl-8 text-sm"
          />
        </div>
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All categories</option>
          {[...new Set(roles.map((r) => r.category))].map((c) => (
            <option key={c} value={c}>
              {codeText(c)}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="influenceLevel">Sort by influence</option>
          <option value="name">Sort by name</option>
          <option value="contactCount">Sort by contacts</option>
          <option value="avgDealSize">Sort by deal size</option>
        </select>
      </div>

      {loading && <p className="py-6 text-center text-sm text-gray-500">Loading contact roles…</p>}
      {!loading && !error && shown.length === 0 && (
        <p className="py-6 text-center text-sm text-gray-500">No contact roles found.</p>
      )}

      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
        {shown.map((role) => (
          <div key={role.id} className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-gray-900">{role.name}</h2>
                <p className="text-sm text-gray-600">{role.description}</p>
                <p className="mt-1 flex items-center gap-1 text-sm text-gray-500">
                  <Building2 className="h-4 w-4" />
                  {codeText(role.category)}
                </p>
              </div>
              <div className="flex shrink-0 gap-1 text-xs font-medium">
                {role.isDecisionMaker && (
                  <span className="rounded bg-purple-100 px-1.5 py-0.5 text-purple-700">Decision maker</span>
                )}
                {role.status !== 'active' && (
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-gray-700">{codeText(role.status)}</span>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-4 gap-2 border-t border-gray-100 pt-2">
              {[
                ['Contacts', role.contactCount],
                ['Deals', role.dealCount],
                ['Average deal', role.avgDealSize !== null ? compactMoney(role.avgDealSize, role.dealCurrency) : role.dealCount ? 'Several currencies' : '-'],
                ['Won of closed', role.winRate === null ? '-' : `${role.winRate}%`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-gray-600">{label}</dt>
                  <dd className="text-base font-semibold text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>

            <div>
              <div className="mb-1 flex justify-between text-sm text-gray-700">
                <span>Influence score</span>
                <span className="font-semibold">
                  {role.influenceLevel}/100, {influenceLabel(role.influenceLevel)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-200">
                <div className="h-2 rounded-full bg-blue-600" style={{ width: `${role.influenceLevel}%` }} />
              </div>
            </div>

            <div className="mt-auto flex gap-2 border-t border-gray-100 pt-2">
              <Button className="flex-1" type="button" onClick={() => setViewing(role)}>
                <Eye /> View Contacts ({role.contactCount})
              </Button>
              <Button variant="outline" type="button" onClick={() => setEditing(role)}>
                <Edit /> Edit
              </Button>
              <Button variant="outline" type="button" className="text-red-700" onClick={() => remove(role)}>
                <Trash2 /> Delete
              </Button>
            </div>
            <p className="text-xs text-gray-500">Created: {dateText(role.createdAt)}</p>
          </div>
        ))}
      </div>

      {viewing && <RoleContactsDialog role={viewing} onClose={() => setViewing(null)} onChanged={load} />}
      {editing && (
        <RecordFormDialog
          title={editing.id ? 'Edit contact role' : 'New contact role'}
          fields={ROLE_FIELDS}
          initial={editing}
          onClose={() => setEditing(null)}
          onSave={async (values) => {
            if (values.influenceLevel !== null && (values.influenceLevel < 0 || values.influenceLevel > 100)) {
              throw new Error('Influence score must be between 0 and 100');
            }
            if (editing.id) await crmService.contactRoles.update(editing.id, values);
            else await crmService.contactRoles.create(values);
            setEditing(null);
            await load();
          }}
        />
      )}
    </div>
  );
}
