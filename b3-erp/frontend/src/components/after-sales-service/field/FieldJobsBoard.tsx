'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, MapPin, Plus, RefreshCw, Search, Truck, Users } from 'lucide-react';
import {
  FIELD_STATUS_LABEL,
  FIELD_STATUS_TONE,
  FieldJob,
  FieldStats,
  fieldService,
  fmtDate,
  fmtMoney,
  humanise,
  PRIORITY_TONE,
} from '@/services/field-service.service';
import { FIELD_ACTION_LABEL, FIELD_INSTANT, FieldAction, FieldJobActionDialog, fieldActions, runFieldInstant } from './FieldJobActions';

function csv(rows: FieldJob[]) {
  const head = ['Job', 'Customer', 'Type', 'Priority', 'Status', 'Technician', 'Date', 'Slot', 'Address', 'Total cost'];
  const cell = (v: unknown) => {
    let s = String(v ?? '');
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const body = rows.map((r) =>
    [r.jobNumber, r.customerName, r.jobType, r.priority, r.status, r.technicianName, r.scheduledDate.slice(0, 10), r.scheduledTimeSlot, r.serviceAddress, r.totalCost]
      .map(cell)
      .join(','),
  );
  const blob = new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `field-jobs-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

const TABS: Array<{ key: string; label: string; status?: string }> = [
  { key: 'active', label: 'Active', status: 'scheduled,assigned,dispatched,in_progress' },
  { key: 'scheduled', label: 'Unassigned', status: 'scheduled' },
  { key: 'field', label: 'In the field', status: 'dispatched,in_progress' },
  { key: 'completed', label: 'Completed', status: 'completed' },
  { key: 'all', label: 'All' },
];

/** Field service jobs with their dispatch status and the actions on each row. */
export function FieldJobsBoard() {
  const [tab, setTab] = useState('active');
  const [rows, setRows] = useState<FieldJob[]>([]);
  const [stats, setStats] = useState<FieldStats | null>(null);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ job: FieldJob; action: FieldAction } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = TABS.find((t) => t.key === tab)?.status;
      const [list, s] = await Promise.all([
        fieldService.list({ status, search: search.trim() || undefined, from: from || undefined, to: to || undefined }),
        fieldService.statistics(),
      ]);
      setRows(list);
      setStats(s);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [tab, search, from, to]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (job: FieldJob, a: FieldAction) => {
    if (!FIELD_INSTANT.includes(a)) return setDialog({ job, action: a });
    try {
      await runFieldInstant(job, a);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const tiles = stats
    ? [
        ['Today', stats.today],
        ['Unassigned', stats.unassigned],
        ['In the field', stats.inField],
        ['Overdue', stats.overdue],
        ['First-time fix', stats.firstTimeFixRate != null ? `${stats.firstTimeFixRate}%` : '-'],
        ['To invoice', `${stats.toInvoice} · ${fmtMoney(stats.revenueToInvoice)}`],
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Field Service</h1>
          <p className="text-sm text-gray-500">Technician visits: book, assign, dispatch, check in and complete</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/after-sales-service/field-service/dispatch" className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1">
            <Truck className="h-4 w-4" /> Dispatch board
          </Link>
          <Link href="/after-sales-service/field-service/tracking" className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1">
            <MapPin className="h-4 w-4" /> Routes
          </Link>
          <Link href="/after-sales-service/field-service/schedule" className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1">
            <Users className="h-4 w-4" /> Technicians
          </Link>
          <button onClick={() => csv(rows)} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/after-sales-service/field-service/add" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white inline-flex items-center gap-1">
            <Plus className="h-4 w-4" /> New job
          </Link>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {tiles.map(([k, v]) => (
            <div key={String(k)} className="bg-white rounded-lg border p-3">
              <p className="text-xs text-gray-500">{k}</p>
              <p className="text-lg font-semibold text-gray-900">{v}</p>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-lg border">
        <div className="flex flex-wrap gap-2 items-center p-3 border-b">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`px-3 py-1.5 text-sm rounded-lg ${tab === t.key ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}>
              {t.label}
            </button>
          ))}
          <div className="flex-1" />
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Job, customer, technician…" className="pl-8 pr-3 py-2 text-sm border rounded-lg" />
          </div>
          <input type="date" aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} className="px-2 py-2 text-sm border rounded-lg" />
          <input type="date" aria-label="To" value={to} onChange={(e) => setTo(e.target.value)} className="px-2 py-2 text-sm border rounded-lg" />
          <button onClick={load} aria-label="Refresh" className="p-2 border rounded-lg">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Job</th>
                <th className="px-3 py-2">Customer / site</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Technician</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-gray-500">No field jobs here yet.</td>
                </tr>
              )}
              {rows.map((j) => (
                <tr key={j.id} className="border-t align-top">
                  <td className="px-3 py-2">
                    <Link href={`/after-sales-service/field-service/view/${j.id}`} className="text-blue-600 font-medium">{j.jobNumber}</Link>
                    {j.isOverdue && <span className="block text-xs text-red-600">overdue</span>}
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium">{j.customerName}</p>
                    <p className="text-xs text-gray-500">{j.serviceAddress}</p>
                  </td>
                  <td className="px-3 py-2 capitalize">{humanise(j.jobType)}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs capitalize ${PRIORITY_TONE[j.priority] ?? ''}`}>{j.priority}</span>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {fmtDate(j.scheduledDate)}
                    <span className="block text-xs text-gray-500">{j.scheduledTimeSlot ?? 'any time'}</span>
                  </td>
                  <td className="px-3 py-2">{j.technicianName ?? <span className="text-gray-400">-</span>}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs ${FIELD_STATUS_TONE[j.status]}`}>{FIELD_STATUS_LABEL[j.status]}</span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {fieldActions(j)
                        .filter((a) => a !== 'note' && a !== 'delete')
                        .slice(0, 3)
                        .map((a) => (
                          <button key={a} onClick={() => act(j, a)} className="px-2 py-1 text-xs rounded border hover:bg-gray-50">
                            {FIELD_ACTION_LABEL[a]}
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {dialog && (
        <FieldJobActionDialog
          action={dialog.action}
          job={dialog.job}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </div>
  );
}
