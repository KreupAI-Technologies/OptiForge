'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Edit, Plus, Search, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { AGENT_STATUSES, AgentStats, fmtMinutes, supportDesk } from '@/services/support-desk.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const STATUS_TONE: Record<string, string> = {
  Available: 'bg-green-100 text-green-700',
  Busy: 'bg-red-100 text-red-700',
  Away: 'bg-yellow-100 text-yellow-700',
  Offline: 'bg-gray-100 text-gray-700',
};

function AgentDialog({ agent, onClose, onSaved }: { agent: AgentStats | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: agent?.name ?? '',
    email: agent?.email ?? '',
    phone: agent?.phone ?? '',
    role: agent?.role ?? 'Support Agent',
    team: agent?.team ?? '',
    status: agent?.status ?? 'Available',
    location: agent?.location ?? '',
    shift: agent?.shift ?? '',
    joinDate: agent?.joinDate ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = (k: keyof typeof f, label: string, type = 'text') => (
    <label className="text-sm">
      {label}
      <input type={type} className={input} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );

  const submit = async () => {
    if (!f.name.trim()) return setError('Enter the name');
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) return setError('Enter a valid email');
    setBusy(true);
    setError(null);
    const opt = (v: string) => v.trim() || null;
    try {
      await supportDesk.saveAgent(agent?.id ?? null, {
        name: (f.name ?? '').trim(),
        email: opt(f.email),
        phone: opt(f.phone),
        role: opt(f.role),
        team: opt(f.team),
        status: f.status,
        location: opt(f.location),
        shift: opt(f.shift),
        joinDate: opt(f.joinDate),
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={agent ? `Edit ${agent.name}` : 'New agent'} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error}>
      <div className="grid grid-cols-2 gap-3">
        {field('name', 'Name')}
        {field('role', 'Role')}
        {field('email', 'Email', 'email')}
        {field('phone', 'Phone')}
        {field('team', 'Team')}
        <label className="text-sm">
          Status
          <select className={input} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            {AGENT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {field('location', 'Location')}
        {field('shift', 'Shift')}
        {field('joinDate', 'Joined', 'date')}
      </div>
    </Shell>
  );
}

/** Support agents with their live ticket load and results. */
export function AgentsManager() {
  const [rows, setRows] = useState<AgentStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AgentStats | null | 'new'>(null);
  const [search, setSearch] = useState('');
  const [team, setTeam] = useState('');
  const [status, setStatus] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await supportDesk.agentStats());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const teams = useMemo(() => [...new Set(rows.map((r) => r.team).filter((t): t is string => !!t))].sort(), [rows]);
  const shown = rows.filter(
    (r) =>
      (!team || r.team === team) &&
      (!status || r.status === status) &&
      (!search || [r.name, r.email, r.role].some((v) => v?.toLowerCase().includes(search.toLowerCase()))),
  );

  const setAgentStatus = async (a: AgentStats, s: string) => {
    setError(null);
    try {
      await supportDesk.saveAgent(a.id, { name: a.name, status: s });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (a: AgentStats) => {
    if (a.openTickets) return setError(`${a.name} still has ${a.openTickets} open ticket(s). Reassign them first.`);
    if (!window.confirm(`Delete ${a.name}?`)) return;
    try {
      await supportDesk.deleteAgent(a.id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const totals = {
    agents: rows.length,
    available: rows.filter((r) => r.status === 'Available').length,
    open: rows.reduce((s, r) => s + (Number(r.openTickets) || 0), 0),
    overdue: rows.reduce((s, r) => s + (Number(r.overdueTickets) || 0), 0),
    resolvedToday: rows.reduce((s, r) => s + (Number(r.resolvedToday) || 0), 0),
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Team Agents</h1>
          <p className="text-sm text-gray-600">Support agents and their live ticket load</p>
        </div>
        <div className="flex gap-2">
          <Link href="/support/team/performance" className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <BarChart3 className="h-4 w-4" /> Performance
          </Link>
          <button onClick={() => setEditing('new')} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> Add Agent
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['Agents', totals.agents],
          ['Available now', totals.available],
          ['Open tickets', totals.open],
          ['Overdue', totals.overdue],
          ['Resolved today', totals.resolvedToday],
        ].map(([k, v]) => (
          <div key={String(k)} className="bg-white border rounded-lg p-3">
            <p className="text-xs text-gray-500">{k}</p>
            <p className="text-xl font-semibold">{v}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border rounded-lg">
        <div className="flex flex-wrap gap-2 p-3 border-b">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, email, role…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-56" />
          </div>
          <select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
            <option value="">Any status</option>
            {AGENT_STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {error && <p className="px-3 pt-2 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 bg-gray-50 border-b">
                {['Agent', 'Team', 'Status', 'Open', 'Overdue', 'Resolved (month)', 'Avg first response', 'Avg resolution', 'CSAT', 'SLA met', ''].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading && !shown.length && (
                <tr>
                  <td colSpan={11} className="px-3 py-8 text-center text-gray-500">
                    No agents yet.
                  </td>
                </tr>
              )}
              {shown.map((a) => (
                <tr key={a.id} className="border-b">
                  <td className="px-3 py-2">
                    <p className="font-medium">{a.name}</p>
                    <p className="text-xs text-gray-500">{[a.role, a.email].filter(Boolean).join(' · ')}</p>
                  </td>
                  <td className="px-3 py-2">{a.team ?? '—'}</td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Status of ${a.name}`}
                      value={a.status}
                      onChange={(e) => setAgentStatus(a, e.target.value)}
                      className={`text-xs rounded px-1 py-0.5 border-0 ${STATUS_TONE[a.status] ?? ''}`}
                    >
                      {AGENT_STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <Link href={`/support/tickets/assigned`} className="hover:text-blue-600">
                      {a.openTickets}
                    </Link>
                  </td>
                  <td className={`px-3 py-2 ${a.overdueTickets ? 'text-red-600' : ''}`}>{a.overdueTickets}</td>
                  <td className="px-3 py-2">{a.resolvedThisMonth}</td>
                  <td className="px-3 py-2">{fmtMinutes(a.averageFirstResponseMinutes)}</td>
                  <td className="px-3 py-2">{fmtMinutes(a.averageResolutionMinutes)}</td>
                  <td className="px-3 py-2">{a.csat ?? '—'}</td>
                  <td className="px-3 py-2">{a.slaCompliance == null ? '—' : `${a.slaCompliance}%`}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <button aria-label={`Edit ${a.name}`} onClick={() => setEditing(a)} className="p-1.5 rounded hover:bg-gray-100">
                        <Edit className="h-4 w-4" />
                      </button>
                      <button aria-label={`Delete ${a.name}`} onClick={() => remove(a)} className="p-1.5 rounded hover:bg-red-50 text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {editing && (
        <AgentDialog
          agent={editing === 'new' ? null : editing}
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
