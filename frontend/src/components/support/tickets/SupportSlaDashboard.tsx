'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, Settings, Zap } from 'lucide-react';
import {
  fmtDateTime,
  fmtMinutes,
  humanise,
  PRIORITY_TONE,
  SlaDashboardData,
  supportDesk,
  TICKET_PRIORITIES,
  TICKET_SLA_LABEL,
  TICKET_SLA_TONE,
  TICKET_STATUS_LABEL,
} from '@/services/support-desk.service';

const pct = (v: number | null) => (v == null ? '—' : `${v}%`);
const PRIORITY_CODE: Record<string, string> = { urgent: 'P0', high: 'P1', medium: 'P2', low: 'P3' };

/** SLA performance of support tickets against the company's SLA settings. */
export function SupportSlaDashboard({ view = 'overview' }: { view?: 'overview' | 'compliance' }) {
  const [d, setD] = useState<SlaDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setD(await supportDesk.slaDashboard());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const runChecks = async () => {
    setError(null);
    try {
      const r = await supportDesk.runSlaChecks();
      setNotice(
        `${r.checked} open checked: ${r.breachesFlagged} breach(es) flagged` +
          ((r.escalated ?? []).length ? `, escalated ${(r.escalated ?? []).join(', ')}` : ', no escalations due'),
      );
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{view === 'compliance' ? 'SLA Compliance' : 'SLA Management'}</h1>
          <p className="text-sm text-gray-600">
            Support tickets against the response and resolution targets in SLA settings
            {d?.usingDefaults ? ' (defaults: no settings saved yet)' : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={runChecks} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Zap className="h-4 w-4" /> Run SLA checks
          </button>
          <Link href="/support/sla/breaches" className="px-3 py-2 text-sm border rounded-lg">
            Breaches
          </Link>
          <Link href="/support/sla/settings" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Settings className="h-4 w-4" /> Configure SLA
          </Link>
        </div>
      </div>
      {notice && <p className="text-sm text-green-700">{notice}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {d && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            {[
              ['First response compliance', pct(d.firstResponseCompliance), ''],
              ['Resolution compliance', pct(d.resolutionCompliance), ''],
              ['Open tickets', d.openTickets, ''],
              ['At risk', d.atRisk, d.atRisk ? 'text-amber-600' : ''],
              ['Breached (open)', d.breachedOpen, d.breachedOpen ? 'text-red-600' : ''],
              ['Escalated (open)', d.escalatedOpen, d.escalatedOpen ? 'text-purple-600' : ''],
            ].map(([k, v, tone]) => (
              <div key={String(k)} className="bg-white border rounded-lg p-3">
                <p className="text-xs text-gray-500">{k}</p>
                <p className={`text-xl font-semibold ${tone || 'text-gray-900'}`}>{v}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border rounded-lg overflow-x-auto">
            <h2 className="font-semibold p-3 border-b">By priority</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 bg-gray-50 border-b">
                  {['Priority', 'Response target', 'Resolution target', 'Tickets', 'Open', 'Breached', 'Resolution compliance'].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TICKET_PRIORITIES.map((p) => {
                  const row = d.byPriority[p];
                  const target = (d.targets ?? []).find((t) => t.priority === PRIORITY_CODE[p]);
                  return (
                    <tr key={p} className="border-b">
                      <td className="px-3 py-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${PRIORITY_TONE[p]}`}>{p}</span>
                        <span className="text-xs text-gray-500 ml-1">{PRIORITY_CODE[p]}</span>
                      </td>
                      <td className="px-3 py-2">{target ? `${target.responseTime} ${target.responseUnit}` : '—'}</td>
                      <td className="px-3 py-2">
                        {target ? `${target.resolutionTime} ${target.resolutionUnit}` : '—'}
                        {target?.businessHoursOnly && <span className="text-xs text-gray-500"> (business hours)</span>}
                      </td>
                      <td className="px-3 py-2">{row?.total ?? 0}</td>
                      <td className="px-3 py-2">{row?.open ?? 0}</td>
                      <td className={`px-3 py-2 ${row?.breached ? 'text-red-600' : ''}`}>{row?.breached ?? 0}</td>
                      <td className="px-3 py-2">
                        {row?.compliance == null ? (
                          '—'
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-gray-200 rounded">
                              <div
                                className={`h-2 rounded ${row.compliance >= 90 ? 'bg-green-500' : row.compliance >= 75 ? 'bg-amber-500' : 'bg-red-500'}`}
                                style={{ width: `${row.compliance}%` }}
                              />
                            </div>
                            {row.compliance}%
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="text-xs text-gray-500 p-3">
              Average first response {fmtMinutes(d.averageFirstResponseMinutes)}, average resolution {fmtMinutes(d.averageResolutionMinutes)}, {d.totalTickets} tickets in all.
            </p>
          </div>

          <div className="bg-white border rounded-lg overflow-x-auto">
            <h2 className="font-semibold p-3 border-b">{view === 'compliance' ? 'Missed targets' : 'Watch list: open tickets at risk, breached or escalated'}</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500 bg-gray-50 border-b">
                  {['Ticket', 'Customer', 'Priority', 'Status', 'SLA', 'Resolution due', 'Agent'].map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(view === 'compliance' ? d.breaches : d.watchList).map((t) => (
                  <tr key={t.id} className="border-b">
                    <td className="px-3 py-2">
                      <Link href={`/support/tickets/view/${t.id}`} className="text-blue-600 hover:underline">
                        {t.ticketNumber}
                      </Link>
                      <p className="text-xs text-gray-600 truncate max-w-xs">{t.subject}</p>
                    </td>
                    <td className="px-3 py-2">{t.customerName}</td>
                    <td className="px-3 py-2 capitalize">{t.priority}</td>
                    <td className="px-3 py-2">{TICKET_STATUS_LABEL[t.status] ?? humanise(t.status)}</td>
                    <td className="px-3 py-2">
                      <span className={`text-xs px-2 py-0.5 rounded ${TICKET_SLA_TONE[t.slaStatus]}`}>{TICKET_SLA_LABEL[t.slaStatus]}</span>
                      {t.firstResponseBreached && <p className="text-xs text-red-600">Response late</p>}
                      {t.escalationLevel > 0 && <p className="text-xs text-purple-700">Escalated L{t.escalationLevel}</p>}
                    </td>
                    <td className="px-3 py-2 text-xs">{fmtDateTime(t.resolutionDue)}</td>
                    <td className="px-3 py-2">{t.assignedAgentName ?? '—'}</td>
                  </tr>
                ))}
                {!(view === 'compliance' ? d.breaches : d.watchList).length && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                      Nothing here.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
