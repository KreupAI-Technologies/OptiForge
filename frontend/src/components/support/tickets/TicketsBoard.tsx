'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Download, Plus, RefreshCw, Search, Zap } from 'lucide-react';
import {
  fmtDateTime,
  fmtMinutes,
  humanise,
  PRIORITY_TONE,
  supportDesk,
  Ticket,
  TICKET_PRIORITIES,
  TICKET_SLA_LABEL,
  TICKET_SLA_TONE,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_TONE,
  type TicketPage,
} from '@/services/support-desk.service';
import { ACTION_LABEL, availableActions, INSTANT, runInstant, TicketAction, TicketActionDialog } from './TicketActions';

const PAGE_SIZE = 50;

export type TicketPreset = 'all' | 'open' | 'assigned' | 'resolved' | 'breached' | 'escalated';

const PRESETS: Record<TicketPreset, { title: string; subtitle: string; status?: string; sla?: string; escalated?: boolean }> = {
  all: { title: 'Support Tickets', subtitle: 'Every ticket with its SLA clock' },
  open: { title: 'Open Tickets', subtitle: 'New and in-flight tickets', status: 'new,assigned,in_progress,pending' },
  assigned: { title: 'Assigned Tickets', subtitle: 'Tickets with an agent, being worked on', status: 'assigned,in_progress,pending' },
  resolved: { title: 'Resolved Tickets', subtitle: 'Resolved, closed or cancelled', status: 'resolved,closed,cancelled' },
  breached: { title: 'SLA Breaches', subtitle: 'Tickets that missed their response or resolution target', sla: 'breached' },
  escalated: { title: 'Escalated Tickets', subtitle: 'Open tickets raised above level 0', status: 'new,assigned,in_progress,pending', escalated: true },
};

function csv(rows: Ticket[]) {
  const head = ['Ticket', 'Subject', 'Customer', 'Priority', 'Status', 'SLA', 'Agent', 'Escalation', 'Created', 'Resolution due', 'CSAT'];
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const body = rows.map((r) =>
    [r.ticketNumber, r.subject, r.customerName, r.priority, r.status, r.slaStatus, r.assignedAgentName, r.escalationLevel, r.createdAt, r.resolutionDue, r.csatScore]
      .map(cell)
      .join(','),
  );
  const blob = new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `support-tickets-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Ticket list with SLA, filters and the lifecycle actions on each row. */
export function TicketsBoard({ preset = 'all' }: { preset?: TicketPreset }) {
  const p = PRESETS[preset];
  const [rows, setRows] = useState<Ticket[]>([]);
  const [paging, setPaging] = useState<{ key: string; page: number }>({ key: '', page: 1 });
  const [total, setTotal] = useState(0);
  const [pageCounts, setPageCounts] = useState<TicketPage['counts']>({ urgent: 0, unassigned: 0, atRisk: 0, breached: 0 });
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [sla, setSla] = useState('');
  const [dialog, setDialog] = useState<{ action: TicketAction; ticket: Ticket } | null>(null);

  const filters = useMemo(
    () => ({
      status: p.status,
      escalated: p.escalated || undefined,
      priority: priority || undefined,
      sla: sla || p.sla || undefined,
      search: search.trim() || undefined,
    }),
    [p.status, p.escalated, p.sla, priority, sla, search],
  );

  // The page belongs to the filters it was picked under: new filters start at page 1.
  const filtersKey = JSON.stringify(filters);
  const page = paging.key === filtersKey ? paging.page : 1;
  const setPage = (fn: (n: number) => number) => setPaging({ key: filtersKey, page: fn(page) });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await supportDesk.listPage(filters, page, PAGE_SIZE);
      // The last page can empty out (tickets resolved, filters narrowed): step back.
      if (!res.items.length && page > 1 && res.total > 0) {
        setPaging({ key: filtersKey, page: Math.max(1, Math.ceil(res.total / PAGE_SIZE)) });
        return;
      }
      setRows(res.items);
      setTotal(res.total);
      setPageCounts(res.counts);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filters, filtersKey, page]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const counts = { total, ...pageCounts };
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // The export holds every match, not just the page on screen.
  const exportAll = async () => {
    setExporting(true);
    setError(null);
    try {
      csv(await supportDesk.list(filters));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setExporting(false);
    }
  };

  const act = async (r: Ticket, a: TicketAction) => {
    setError(null);
    if (INSTANT.includes(a)) {
      try {
        const updated = await runInstant(r, a);
        setNotice(`${updated.ticketNumber}: ${ACTION_LABEL[a].toLowerCase()} done`);
        load();
      } catch (e: any) {
        setError(e.message);
      }
    } else setDialog({ action: a, ticket: r });
  };

  const runChecks = async () => {
    setError(null);
    try {
      const res = await supportDesk.runSlaChecks();
      setNotice(
        `${res.checked} open checked: ${res.breachesFlagged} breach(es) flagged` +
          ((res.escalated ?? []).length ? `, escalated ${(res.escalated ?? []).join(', ')}` : ', no escalations due'),
      );
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{p.title}</h1>
          <p className="text-sm text-gray-600">{p.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={runChecks} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1" title="Flag missed targets and escalate by the SLA settings">
            <Zap className="h-4 w-4" /> Run SLA checks
          </button>
          <button onClick={exportAll} disabled={!total || exporting} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/support/tickets/create" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> New ticket
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['Tickets', counts.total, ''],
          ['Urgent', counts.urgent, counts.urgent ? 'text-red-600' : ''],
          ['Unassigned', counts.unassigned, counts.unassigned ? 'text-amber-600' : ''],
          ['SLA at risk', counts.atRisk, counts.atRisk ? 'text-amber-600' : ''],
          ['SLA breached', counts.breached, counts.breached ? 'text-red-600' : ''],
        ].map(([k, v, tone]) => (
          <div key={String(k)} className="bg-white border rounded-lg p-3">
            <p className="text-xs text-gray-500">{k}</p>
            <p className={`text-xl font-semibold ${tone || 'text-gray-900'}`}>{v}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border rounded-lg">
        <div className="flex flex-wrap gap-2 items-center p-3 border-b">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Number, subject, customer…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-64" />
          </div>
          <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
            <option value="">All priorities</option>
            {TICKET_PRIORITIES.map((x) => (
              <option key={x} value={x}>
                {humanise(x)}
              </option>
            ))}
          </select>
          {!p.sla && (
            <select aria-label="SLA" value={sla} onChange={(e) => setSla(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
              <option value="">Any SLA state</option>
              {(['on_track', 'at_risk', 'breached', 'met'] as const).map((x) => (
                <option key={x} value={x}>
                  {TICKET_SLA_LABEL[x]}
                </option>
              ))}
            </select>
          )}
        </div>
        {notice && <p className="px-3 pt-2 text-sm text-green-700">{notice}</p>}
        {error && <p className="px-3 pt-2 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 bg-gray-50 border-b">
                {['Ticket', 'Customer', 'Priority', 'Status', 'SLA', 'Agent', 'Created', 'Actions'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-gray-500">
                    No tickets here.
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const actions = availableActions(r).filter((a) => a !== 'note');
                return (
                  <tr key={r.id} className="border-b align-top hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <Link href={`/support/tickets/view/${r.id}`} className="font-medium text-blue-600 hover:underline">
                        {r.ticketNumber}
                      </Link>
                      <p className="text-xs text-gray-600 max-w-xs truncate">{r.subject}</p>
                      {r.escalationLevel > 0 && (
                        <p className="text-xs text-purple-700 flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Level {r.escalationLevel}
                          {r.escalatedTo ? ` · ${r.escalatedTo}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {r.customerId ? (
                        <Link href={`/crm/customers/360?id=${r.customerId}`} className="hover:text-blue-600">
                          {r.customerName}
                        </Link>
                      ) : (
                        r.customerName
                      )}
                      <p className="text-xs text-gray-500">{humanise(r.channel)}</p>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${PRIORITY_TONE[r.priority] ?? ''}`}>{r.priority}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${TICKET_STATUS_TONE[r.status]}`}>{TICKET_STATUS_LABEL[r.status]}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${TICKET_SLA_TONE[r.slaStatus]}`}>{TICKET_SLA_LABEL[r.slaStatus]}</span>
                      {r.minutesToResolutionDue != null && (
                        <p className={`text-xs ${r.minutesToResolutionDue < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                          {fmtMinutes(r.minutesToResolutionDue)} {r.minutesToResolutionDue < 0 ? 'over' : 'left'}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2">{r.assignedAgentName ?? <span className="text-gray-400">Unassigned</span>}</td>
                    <td className="px-3 py-2 text-xs text-gray-600">{fmtDateTime(r.createdAt)}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {actions.slice(0, 3).map((a) => (
                          <button
                            key={a}
                            onClick={() => act(r, a)}
                            className={`px-2 py-1 text-xs rounded border ${a === 'cancel' ? 'text-red-600' : 'text-gray-700'} hover:bg-gray-100`}
                          >
                            {ACTION_LABEL[a]}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between px-3 py-2 border-t text-sm text-gray-600">
            <span>
              {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
            </span>
            <div className="flex gap-2">
              <button onClick={() => setPage((n) => Math.max(1, n - 1))} disabled={page <= 1 || loading} className="px-3 py-1 border rounded-lg disabled:opacity-50">
                Previous
              </button>
              <span className="px-2 py-1">
                Page {page} of {pages}
              </span>
              <button onClick={() => setPage((n) => Math.min(pages, n + 1))} disabled={page >= pages || loading} className="px-3 py-1 border rounded-lg disabled:opacity-50">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {dialog && (
        <TicketActionDialog
          action={dialog.action}
          ticket={dialog.ticket}
          onClose={() => setDialog(null)}
          onDone={(t) => {
            setDialog(null);
            setNotice(`${t.ticketNumber}: ${ACTION_LABEL[dialog.action].toLowerCase()} done`);
            load();
          }}
        />
      )}
    </div>
  );
}
