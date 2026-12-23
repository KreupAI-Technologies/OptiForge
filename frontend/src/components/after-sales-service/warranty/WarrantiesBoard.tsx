'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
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
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{p.title}</h1>
          <p className="text-sm text-gray-500">{p.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/after-sales-service/warranties/claims" className={buttonVariants({ variant: 'outline' })}>Claims</Link>
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                'warranties',
                ['Warranty', 'Customer', 'Product', 'Serial', 'Coverage', 'Start', 'Covered until', 'State', 'Claims used'],
                rows.map((w) => [w.warrantyNumber, w.customerName, w.productName, w.serialNumber, w.coverageType, w.warrantyStartDate.slice(0, 10), String(w.coverEnd).slice(0, 10), w.state, w.claimsUsed]),
              )
            }
          >
            <Download /> Export
          </Button>
          <Link href="/after-sales-service/warranties/add" className={buttonVariants()}>
            <Plus /> Register warranty
          </Link>
        </div>
      </div>
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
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
              <p className="text-base font-semibold">{v}</p>
            </div>
          ))}
        </div>
      )}
      <div className="bg-white border rounded-lg p-3 flex flex-wrap gap-2 items-center">
        <ShieldCheck className="h-4 w-4 text-gray-500" />
        <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Serial number" className="h-8 rounded border border-gray-300 px-2 text-sm" />
        <Button variant="outline" onClick={check}>Check coverage</Button>
        {cover && <span className="text-sm text-gray-700">{cover}</span>}
      </div>
      <div className="bg-white border rounded-lg">
        <div className="flex gap-2 p-3 border-b">
          <div className="relative flex-1">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Warranty, customer, serial, product…" className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm" />
          </div>
          <Button variant="ghost" size="icon" aria-label="Refresh" onClick={load}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></Button>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <DataGrid>
            <thead className="text-gray-600">
              <tr>
                <th>Warranty</th>
                <th>Customer</th>
                <th>Product / serial</th>
                <th>Coverage</th>
                <th>Covered until</th>
                <th>Claims</th>
                <th>State</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && (
                <tr><td colSpan={8} className="text-center text-gray-500">No warranties here.</td></tr>
              )}
              {rows.map((w) => (
                <tr key={w.id} className="border-t">
                  <td><Link className="text-blue-600 font-medium" href={`/after-sales-service/warranties/view/${w.id}`}>{w.warrantyNumber}</Link></td>
                  <td>{w.customerName}</td>
                  <td>{w.productName}<span className="block text-xs text-gray-500">{w.serialNumber}</span></td>
                  <td className="capitalize">{humanise(w.coverageType)}</td>
                  <td>{fmtDate(w.coverEnd)}{w.daysLeft != null && w.daysLeft >= 0 && <span className="block text-xs text-gray-500">{w.daysLeft} days left</span>}</td>
                  <td>{w.claimsUsed}{w.maxClaimsAllowed != null && ` / ${w.maxClaimsAllowed}`}</td>
                  <td><span className={`px-2 py-0.5 rounded text-xs ${WARRANTY_STATE_TONE[w.state]}`}>{WARRANTY_STATE_LABEL[w.state]}</span></td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {warrantyActions(w).slice(0, 2).map((a) => (
                        <Button variant="outline" size="sm" key={a} onClick={() => setDialog({ w, action: a })}>{WARRANTY_ACTION_LABEL[a]}</Button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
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
