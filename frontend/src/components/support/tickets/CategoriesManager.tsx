'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Edit, Plus, Tag, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  Agent,
  CategoryStats,
  fmtMinutes,
  humanise,
  PRIORITY_TONE,
  supportDesk,
  TICKET_PRIORITIES,
  TicketPriority,
} from '@/services/support-desk.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const COLORS = ['blue', 'green', 'red', 'orange', 'purple', 'gray'];
const SWATCH: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-600',
  green: 'bg-green-100 text-green-600',
  red: 'bg-red-100 text-red-600',
  orange: 'bg-orange-100 text-orange-600',
  purple: 'bg-purple-100 text-purple-600',
  gray: 'bg-gray-100 text-gray-600',
};

function CategoryDialog({ category, onClose, onSaved }: { category: CategoryStats | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: category?.name ?? '',
    description: category?.description ?? '',
    color: category?.color ?? 'blue',
    defaultPriority: (category?.defaultPriority ?? 'medium') as TicketPriority,
    defaultTeam: category?.defaultTeam ?? '',
    defaultAgentId: category?.defaultAgentId ?? '',
  });
  const [agents, setAgents] = useState<Agent[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supportDesk.agents().then(setAgents).catch(() => setAgents([]));
  }, []);

  const submit = async () => {
    if (!f.name.trim()) return setError('Name the category');
    setBusy(true);
    setError(null);
    try {
      await supportDesk.saveCategory(category?.id ?? null, {
        name: (f.name ?? '').trim(),
        description: (f.description ?? '').trim() || undefined,
        color: f.color,
        defaultPriority: f.defaultPriority,
        defaultTeam: (f.defaultTeam ?? '').trim() || null,
        defaultAgentId: f.defaultAgentId || null,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={category ? `Edit ${category.name}` : 'New category'} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error}>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm col-span-2">
          Name
          <input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </label>
        <label className="text-sm">
          Colour
          <select className={input} value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })}>
            {COLORS.map((c) => (
              <option key={c} value={c}>
                {humanise(c)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="text-sm block">
        Description
        <textarea className={input} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </label>
      <p className="text-xs text-gray-500">New tickets in this category take these defaults. The priority sets the SLA.</p>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Default priority
          <select className={input} value={f.defaultPriority} onChange={(e) => setF({ ...f, defaultPriority: e.target.value as TicketPriority })}>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Team
          <input className={input} value={f.defaultTeam} onChange={(e) => setF({ ...f, defaultTeam: e.target.value })} />
        </label>
        <label className="text-sm">
          Agent
          <select className={input} value={f.defaultAgentId} onChange={(e) => setF({ ...f, defaultAgentId: e.target.value })}>
            <option value="">Leave unassigned</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </Shell>
  );
}

/** Ticket categories with their routing defaults and live ticket figures. */
export function CategoriesManager() {
  const [rows, setRows] = useState<CategoryStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<CategoryStats | null | 'new'>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await supportDesk.categoryStats());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (c: CategoryStats) => {
    if (!window.confirm(`Delete ${c.name}? Its ${c.tickets} ticket(s) keep their details but lose the category.`)) return;
    setError(null);
    try {
      await supportDesk.deleteCategory(c.id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ticket Categories</h1>
          <p className="text-sm text-gray-600">How tickets are classified and routed</p>
        </div>
        <button onClick={() => setEditing('new')} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
          <Plus className="h-4 w-4" /> Add Category
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!loading && !rows.length && !error && <p className="text-sm text-gray-500">No categories yet.</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {rows.map((c) => (
          <div key={c.id} className="bg-white rounded-lg border p-4 space-y-2">
            <div className="flex items-start justify-between">
              <div className={`p-2 rounded-lg ${SWATCH[c.color ?? 'blue'] ?? SWATCH.blue}`}>
                <Tag className="h-5 w-5" />
              </div>
              <div className="flex gap-1">
                <button aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)} className="p-1.5 rounded hover:bg-gray-100">
                  <Edit className="h-4 w-4" />
                </button>
                <button aria-label={`Delete ${c.name}`} onClick={() => remove(c)} className="p-1.5 rounded hover:bg-red-50 text-red-600">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">
                {c.name} <span className="text-xs text-gray-400">{c.categoryCode}</span>
              </h3>
              {c.description && <p className="text-sm text-gray-600">{c.description}</p>}
            </div>
            <dl className="grid grid-cols-2 gap-1 text-sm">
              <dt className="text-gray-500">Tickets</dt>
              <dd className="text-right">
                <Link href={`/support/tickets`} className="hover:text-blue-600">
                  {c.tickets} ({c.open} open)
                </Link>
              </dd>
              <dt className="text-gray-500">SLA missed</dt>
              <dd className={`text-right ${c.breached ? 'text-red-600' : ''}`}>{c.breached}</dd>
              <dt className="text-gray-500">Avg resolution</dt>
              <dd className="text-right">{fmtMinutes(c.averageResolutionMinutes)}</dd>
              <dt className="text-gray-500">Default priority</dt>
              <dd className="text-right">
                <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${PRIORITY_TONE[c.defaultPriority] ?? ''}`}>{c.defaultPriority}</span>
              </dd>
              <dt className="text-gray-500">Routed to</dt>
              <dd className="text-right">{[c.defaultTeam, c.defaultAgentName].filter(Boolean).join(' · ') || '—'}</dd>
            </dl>
          </div>
        ))}
      </div>
      {editing && (
        <CategoryDialog
          category={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}
