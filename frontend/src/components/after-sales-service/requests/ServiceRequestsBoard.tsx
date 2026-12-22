'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Download, Plus, RefreshCw, Search, Zap } from 'lucide-react';
import {
  afterSalesRequests,
  fmtDateTime,
  humanise,
  ServiceRequest,
  SLA_LABEL,
  SLA_TONE,
  SR_PRIORITIES,
  SR_STATUS_LABEL,
  SR_STATUS_TONE,
} from '@/services/after-sales-requests.service';
import { ACTION_LABEL, availableActions, INSTANT, runInstant, ServiceRequestActionDialog, SrAction } from './ServiceRequestActions';

export type BoardPreset = 'all' | 'open' | 'in_progress' | 'resolved' | 'escalated';

const PRESETS: Record<BoardPreset, { title: string; subtitle: string; status?: string; escalated?: boolean }> = {
  all: { title: 'Service Requests', subtitle: 'Every service ticket with its SLA' },
  open: { title: 'Open Service Requests', subtitle: 'New and acknowledged requests waiting for work', status: 'open,acknowledged' },
  in_progress: { title: 'In-Progress Service Requests', subtitle: 'Being worked on or on hold', status: 'in_progress,on_hold' },
  resolved: { title: 'Resolved Service Requests', subtitle: 'Fixed, closed or cancelled', status: 'resolved,closed,cancelled' },
  escalated: { title: 'Escalated Service Requests', subtitle: 'Open requests raised above level 0', status: 'open,acknowledged,in_progress,on_hold', escalated: true },
};

const priorityTone: Record<string, string> = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-gray-100 text-gray-700',
};

function csv(rows: ServiceRequest[]) {
  const head = ['Request', 'Customer', 'Subject', 'Priority', 'Status', 'SLA', 'Technician', 'Escalation', 'Created', 'Resolution due'];
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const body = rows.map((r) =>
    [r.requestNumber, r.customerName, r.subject, r.priority, r.status, r.slaStatus, r.assignedTechnician, r.escalationLevel, r.createdAt, r.slaResolutionDue]
      .map(cell)
      .join(','),
  );
  const blob = new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `service-requests-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Service request list with SLA, filters and the lifecycle actions on each row. */
export function ServiceRequestsBoard({ preset = 'all' }: { preset?: BoardPreset }) {
  const p = PRESETS[preset];
  const [rows, setRows] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [sla, setSla] = useState('');
  const [dialog, setDialog] = useState<{ action: SrAction; request: ServiceRequest } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(
        await afterSalesRequests.list({
          status: p.status,
          escalated: p.escalated || undefined,
          priority: priority || undefined,
          slaStatus: sla || undefined,
          search: search.trim() || undefined,
        }),
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [p.status, p.escalated, priority, sla, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const counts = useMemo(
    () => ({
      total: rows.length,
      critical: rows.filter((r) => r.priority === 'critical').length,
      atRisk: rows.filter((r) => r.slaStatus === 'at_risk').length,
      breached: rows.filter((r) => r.slaStatus === 'breached').length,
      escalated: rows.filter((r) => r.escalationLevel > 0).length,
    }),
    [rows],
  );

  const act = async (r: ServiceRequest, a: SrAction) => {
    setError(null);
    if (INSTANT.includes(a)) {
      try {
        const updated = await runInstant(r, a);
        setNotice(`${updated.requestNumber}: ${ACTION_LABEL[a].toLowerCase()} done`);
        load();
      } catch (e: any) {
        setError(e.message);
      }
    } else setDialog({ action: a, request: r });
  };

  const runEscalations = async () => {
    setError(null);
    try {
      const res = await afterSalesRequests.runEscalations();
      setNotice(
        (res.escalated ?? []).length
          ? `Escalated ${(res.escalated ?? []).join(', ')} (${res.checked} open checked)`
          : `No escalations due (${res.checked} open checked)`,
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
          <button onClick={runEscalations} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1" title="Raise requests whose SLA escalation steps are reached">
            <Zap className="h-4 w-4" /> Run escalations
          </button>
          <button onClick={() => csv(rows)} disabled={!rows.length} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/after-sales-service/service-requests/add" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> New request
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          ['Requests', counts.total, ''],
          ['Critical', counts.critical, counts.critical ? 'text-red-600' : ''],
          ['SLA at risk', counts.atRisk, counts.atRisk ? 'text-amber-600' : ''],
          ['SLA breached', counts.breached, counts.breached ? 'text-red-600' : ''],
          ['Escalated', counts.escalated, counts.escalated ? 'text-purple-600' : ''],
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
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Number, customer, product…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-64" />
          </div>
          <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
            <option value="">All priorities</option>
            {SR_PRIORITIES.map((x) => (
              <option key={x} value={x}>
                {humanise(x)}
              </option>
            ))}
          </select>
          <select aria-label="SLA" value={sla} onChange={(e) => setSla(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
            <option value="">Any SLA state</option>
            {(['on_track', 'at_risk', 'breached', 'met'] as const).map((x) => (
              <option key={x} value={x}>
                {SLA_LABEL[x]}
              </option>
            ))}
          </select>
        </div>
        {notice && <p className="px-3 pt-2 text-sm text-green-700">{notice}</p>}
        {error && <p className="px-3 pt-2 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 bg-gray-50 border-b">
                {['Request', 'Customer', 'Priority', 'Status', 'SLA', 'Technician', 'Created', 'Actions'].map((h) => (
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
                    No service requests here.
                  </td>
                </tr>
              )}
              {rows.map((r) => {
                const actions = availableActions(r).filter((a) => a !== 'note');
                return (
                  <tr key={r.id} className="border-b align-top hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <Link href={`/after-sales-service/service-requests/view/${r.id}`} className="font-medium text-blue-600 hover:underline">
                        {r.requestNumber}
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
                      <p className="text-xs text-gray-500">{r.productName ?? humanise(r.serviceType)}</p>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${priorityTone[r.priority]}`}>{r.priority}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${SR_STATUS_TONE[r.status]}`}>{SR_STATUS_LABEL[r.status]}</span>
                    </td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${SLA_TONE[r.slaStatus]}`}>{SLA_LABEL[r.slaStatus]}</span>
                      {r.hoursToResolutionDue != null && (
                        <p className={`text-xs ${r.hoursToResolutionDue < 0 ? 'text-red-600' : 'text-gray-500'}`}>
                          {r.hoursToResolutionDue < 0 ? `${Math.abs(r.hoursToResolutionDue)} h over` : `${r.hoursToResolutionDue} h left`}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-2">{r.assignedTechnician ?? <span className="text-gray-400">Unassigned</span>}</td>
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
      </div>

      {dialog && (
        <ServiceRequestActionDialog
          action={dialog.action}
          request={dialog.request}
          onClose={() => setDialog(null)}
          onDone={(r) => {
            setDialog(null);
            setNotice(`${r.requestNumber}: ${ACTION_LABEL[dialog.action].toLowerCase()} done`);
            load();
          }}
        />
      )}
    </div>
  );
}
