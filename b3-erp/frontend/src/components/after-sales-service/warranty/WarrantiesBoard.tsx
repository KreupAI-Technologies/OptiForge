'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import {
  downloadCsv,
  fmtDate,
  humanise,
  Warranty,
  WARRANTY_STATE_LABEL,
  WARRANTY_STATE_TONE,
  warrantyService,
  WarrantyStats,
} from '@/services/warranty.service';
import { WARRANTY_ACTION_LABEL, WarrantyAction, WarrantyActionDialog, warrantyActions } from './WarrantyDialogs';

export type WarrantyPreset = 'all' | 'active' | 'expired';
const PRESETS: Record<WarrantyPreset, { title: string; subtitle: string; state?: string }> = {
  all: { title: 'Warranties', subtitle: 'Registered product warranties and their claim allowance' },
  active: { title: 'Active Warranties', subtitle: 'In force, including those expiring within 30 days', state: 'active,expiring' },
  expired: { title: 'Expired Warranties', subtitle: 'Past their end date, or void; extend within 90 days', state: 'expired,void' },
};

/** Warranty register with state, claim allowance, coverage check and the actions on each row. */
export function WarrantiesBoard({ preset = 'all' }: { preset?: WarrantyPreset }) {
  const p = PRESETS[preset];
  const [rows, setRows] = useState<Warranty[]>([]);
  const [stats, setStats] = useState<WarrantyStats | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ w: Warranty; action: WarrantyAction } | null>(null);
  const [serial, setSerial] = useState('');
  const [cover, setCover] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s] = await Promise.all([warrantyService.list({ state: p.state, search: search.trim() || undefined }), warrantyService.statistics()]);
      setRows(list);
      setStats(s);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [p.state, search]);
  useEffect(() => {
    load();
  }, [load]);

  const check = async () => {
    if (!serial.trim()) return;
    try {
      const r = await warrantyService.coverage(serial.trim());
      setCover(r.covered ? `Covered by ${r.warranty!.warrantyNumber} until ${fmtDate(r.warranty!.coverEnd)}` : `Not covered: ${r.reason}`);
    } catch (e: any) {
      setCover(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{p.title}</h1>
          <p className="text-sm text-gray-500">{p.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/after-sales-service/warranties/claims" className="px-3 py-2 text-sm rounded-lg border bg-white">Claims</Link>
          <button
            onClick={() =>
              downloadCsv(
                'warranties',
                ['Warranty', 'Customer', 'Product', 'Serial', 'Coverage', 'Start', 'Covered until', 'State', 'Claims used'],
                rows.map((w) => [w.warrantyNumber, w.customerName, w.productName, w.serialNumber, w.coverageType, w.warrantyStartDate.slice(0, 10), String(w.coverEnd).slice(0, 10), w.state, w.claimsUsed]),
              )
            }
            className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/after-sales-service/warranties/add" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white inline-flex items-center gap-1">
            <Plus className="h-4 w-4" /> Register warranty
          </Link>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            ['Active', stats.active],
            ['Expiring (30 d)', stats.expiring],
            ['Expired', stats.expired],
            ['Pending claims', stats.pendingClaims],
            ['Approval rate', stats.approvalRate != null ? `${stats.approvalRate}%` : '-'],
            ['Approved value', `₹${Number(stats.approvedValue).toLocaleString('en-IN')}`],
          ].map(([k, v]) => (
            <div key={String(k)} className="bg-white border rounded-lg p-3">
              <p className="text-xs text-gray-500">{k}</p>
              <p className="text-lg font-semibold">{v}</p>
            </div>
          ))}
        </div>
      )}
      <div className="bg-white border rounded-lg p-3 flex flex-wrap gap-2 items-center">
        <ShieldCheck className="h-4 w-4 text-gray-500" />
        <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Serial number" className="px-3 py-2 text-sm border rounded-lg" />
        <button onClick={check} className="px-3 py-2 text-sm rounded-lg border">Check coverage</button>
        {cover && <span className="text-sm text-gray-700">{cover}</span>}
      </div>
      <div className="bg-white border rounded-lg">
        <div className="flex gap-2 p-3 border-b">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Warranty, customer, serial, product…" className="w-full pl-8 pr-3 py-2 text-sm border rounded-lg" />
          </div>
          <button aria-label="Refresh" onClick={load} className="p-2 border rounded-lg"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Warranty</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Product / serial</th>
                <th className="px-3 py-2">Coverage</th>
                <th className="px-3 py-2">Covered until</th>
                <th className="px-3 py-2">Claims</th>
                <th className="px-3 py-2">State</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && (
                <tr><td colSpan={8} className="px-3 py-8 text-center text-gray-500">No warranties here.</td></tr>
              )}
              {rows.map((w) => (
                <tr key={w.id} className="border-t">
                  <td className="px-3 py-2"><Link className="text-blue-600 font-medium" href={`/after-sales-service/warranties/view/${w.id}`}>{w.warrantyNumber}</Link></td>
                  <td className="px-3 py-2">{w.customerName}</td>
                  <td className="px-3 py-2">{w.productName}<span className="block text-xs text-gray-500">{w.serialNumber}</span></td>
                  <td className="px-3 py-2 capitalize">{humanise(w.coverageType)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmtDate(w.coverEnd)}{w.daysLeft != null && w.daysLeft >= 0 && <span className="block text-xs text-gray-500">{w.daysLeft} days left</span>}</td>
                  <td className="px-3 py-2">{w.claimsUsed}{w.maxClaimsAllowed != null && ` / ${w.maxClaimsAllowed}`}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded text-xs ${WARRANTY_STATE_TONE[w.state]}`}>{WARRANTY_STATE_LABEL[w.state]}</span></td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {warrantyActions(w).slice(0, 2).map((a) => (
                        <button key={a} onClick={() => setDialog({ w, action: a })} className="px-2 py-1 text-xs rounded border hover:bg-gray-50">{WARRANTY_ACTION_LABEL[a]}</button>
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
        <WarrantyActionDialog
          action={dialog.action}
          warranty={dialog.w}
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
