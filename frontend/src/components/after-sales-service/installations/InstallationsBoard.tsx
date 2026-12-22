'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Download, Plus, RefreshCw, Search } from 'lucide-react';
import {
  Installation,
  installations,
  InstallationStats,
  INSTALL_STATUS_LABEL,
  INSTALL_STATUS_TONE,
} from '@/services/installation.service';
import { downloadCsv, fmtDate } from '@/services/warranty.service';
import { INSTALL_ACTION_LABEL, InstallAction, InstallationActionDialog, installActions } from './InstallationDialogs';

export type InstallPreset = 'all' | 'pending' | 'completed';
const PRESETS: Record<InstallPreset, { title: string; subtitle: string; status?: string }> = {
  all: { title: 'Installations', subtitle: 'Equipment installations from site survey to customer handover' },
  pending: {
    title: 'Pending Installations',
    subtitle: 'Awaiting survey, scheduling or work on site',
    status: 'pending,scheduled,in_progress',
  },
  completed: {
    title: 'Completed Installations',
    subtitle: 'Finished on site; hand over to the customer to register warranties',
    status: 'completed,handed_over',
  },
};

/** Installation register with status, schedule, progress and the actions open on each row. */
export function InstallationsBoard({ preset = 'all' }: { preset?: InstallPreset }) {
  const p = PRESETS[preset];
  const [rows, setRows] = useState<Installation[]>([]);
  const [stats, setStats] = useState<InstallationStats | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ inst: Installation; action: InstallAction } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s] = await Promise.all([
        installations.list({ status: status || p.status, search: search.trim() || undefined }),
        installations.statistics(),
      ]);
      setRows(list);
      setStats(s);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [p.status, search, status]);
  useEffect(() => {
    load();
  }, [load]);

  const statuses = (p.status ?? 'pending,scheduled,in_progress,completed,handed_over,cancelled').split(',');
  const cards: Array<[string, number | string]> = stats
    ? [
        ['Pending', stats.pending],
        ['Scheduled', stats.scheduled],
        ['This week', stats.thisWeek],
        ['Overdue', stats.overdue],
        ['In progress', stats.inProgress],
        ['Awaiting handover', stats.awaitingHandover],
        ['Avg days on site', stats.avgInstallDays],
        ['Avg rating', stats.avgRating ?? '-'],
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{p.title}</h1>
          <p className="text-sm text-gray-500">{p.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/after-sales-service/installations/calendar" className="px-3 py-2 text-sm rounded-lg border bg-white flex items-center gap-1">
            <CalendarDays className="w-4 h-4" /> Calendar
          </Link>
          <button
            onClick={() =>
              downloadCsv(
                'installations',
                ['Installation', 'Customer', 'Address', 'Units', 'Scheduled', 'Slot', 'Lead', 'Status', 'Progress %'],
                rows.map((r) => [
                  r.installationNumber,
                  r.customerName,
                  r.installationAddress,
                  r.totalItems,
                  r.scheduledDate?.slice(0, 10) ?? '',
                  r.scheduledTimeSlot ?? '',
                  r.leadTechnician ?? '',
                  r.status,
                  r.completionPercentage,
                ]),
              )
            }
            className="px-3 py-2 text-sm rounded-lg border bg-white flex items-center gap-1"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={load} className="px-3 py-2 text-sm rounded-lg border bg-white flex items-center gap-1">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <Link href="/after-sales-service/installations/add" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="w-4 h-4" /> New installation
          </Link>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
          {cards.map(([label, v]) => (
            <div key={label} className="bg-white rounded-lg border p-3">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="text-xl font-semibold text-gray-900">{v}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2 top-2.5 text-gray-400" />
          <input
            className="pl-8 pr-3 py-2 border rounded-lg text-sm w-72"
            placeholder="Number, customer, address, order…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="border rounded-lg px-3 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {INSTALL_STATUS_LABEL[s as keyof typeof INSTALL_STATUS_LABEL]}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="bg-white rounded-lg border overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-3 py-2">Installation</th>
              <th className="px-3 py-2">Customer / site</th>
              <th className="px-3 py-2">Units</th>
              <th className="px-3 py-2">Schedule</th>
              <th className="px-3 py-2">Lead</th>
              <th className="px-3 py-2">Progress</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-gray-500">No installations</td>
              </tr>
            )}
            {!loading &&
              rows.map((r) => (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-3 py-2">
                    <Link href={`/after-sales-service/installations/view/${r.id}`} className="text-blue-600 font-medium">
                      {r.installationNumber}
                    </Link>
                    {r.salesOrderNumber && <div className="text-xs text-gray-500">SO {r.salesOrderNumber}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.customerName}</div>
                    <div className="text-xs text-gray-500">{r.installationAddress}</div>
                  </td>
                  <td className="px-3 py-2">
                    {r.totalItems}
                    <div className="text-xs text-gray-500">{(r.equipmentItems ?? []).map((i) => i.productName).join(', ')}</div>
                  </td>
                  <td className="px-3 py-2">
                    {r.scheduledDate ? fmtDate(r.scheduledDate) : <span className="text-gray-400">Not scheduled</span>}
                    {r.scheduledTimeSlot && <div className="text-xs text-gray-500">{r.scheduledTimeSlot}</div>}
                    {r.overdue && <div className="text-xs text-red-600">Overdue</div>}
                    {r.status === 'pending' && (
                      <div className={`text-xs ${r.siteReady ? 'text-green-600' : 'text-amber-600'}`}>
                        {r.siteSurvey ? (r.siteReady ? 'Site ready' : 'Site not ready') : 'Survey pending'}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2">{r.leadTechnician ?? '-'}</td>
                  <td className="px-3 py-2 w-32">
                    <div className="h-2 bg-gray-100 rounded">
                      <div className="h-2 bg-blue-500 rounded" style={{ width: `${r.completionPercentage}%` }} />
                    </div>
                    <span className="text-xs text-gray-500">{r.completionPercentage}%</span>
                    {r.hasIssues && <div className="text-xs text-red-600">Issue on site</div>}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs ${INSTALL_STATUS_TONE[r.status]}`}>{INSTALL_STATUS_LABEL[r.status]}</span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {installActions(r).map((a) => (
                        <button
                          key={a}
                          onClick={() => setDialog({ inst: r, action: a })}
                          className={`px-2 py-1 rounded border text-xs ${a === 'cancel' ? 'text-red-600' : 'text-gray-700'}`}
                        >
                          {INSTALL_ACTION_LABEL[a]}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {dialog && (
        <InstallationActionDialog
          action={dialog.action}
          inst={dialog.inst}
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
