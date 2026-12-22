'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, Download, RefreshCw, Settings } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { LoadState, StatCard, fmtDate, fmtNum, avg, useApiList } from './advanced/shared';

const pct = (v: number | null) => (v == null ? '—' : `${fmtNum(v, 1)}%`);

/** OEE by machine / work centre from /production/oee-records. GAP-23. */
export default function OEEAnalytics() {
  const router = useRouter();
  const records = useApiList(() => api.getOeeRecords());
  const [days, setDays] = useState<number>(30);

  const rows = useMemo(() => {
    const from = Date.now() - days * 86_400_000;
    return (records.items ?? []).filter((r: any) => !r.recordDate || new Date(r.recordDate).getTime() >= from);
  }, [records.items, days]);

  const byAsset = useMemo(() => {
    const groups = new Map<string, any[]>();
    for (const r of rows) {
      const key = r.machineName ?? r.workCenterName ?? r.machineId ?? r.workCenterId ?? 'Unassigned';
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
    return Array.from(groups.entries())
      .map(([name, list]) => ({
        name,
        records: list.length,
        availability: avg(list.map((x) => x.availability)),
        performance: avg(list.map((x) => x.performance)),
        quality: avg(list.map((x) => x.quality)),
        oee: avg(list.map((x) => x.oee)),
        goodCount: list.reduce((s, x) => s + Number(x.goodCount ?? 0), 0),
        rejectCount: list.reduce((s, x) => s + Number(x.rejectCount ?? 0), 0),
      }))
      .sort((a, b) => (a.oee ?? 0) - (b.oee ?? 0));
  }, [rows]);

  const handleExportOEE = () =>
    exportToCsv(`oee-${days}d`, rows, [
      { key: 'recordDate', label: 'Date' },
      { key: 'machineName', label: 'Machine' },
      { key: 'workCenterName', label: 'Work centre' },
      { key: 'availability', label: 'Availability %' },
      { key: 'performance', label: 'Performance %' },
      { key: 'quality', label: 'Quality %' },
      { key: 'oee', label: 'OEE %' },
      { key: 'goodCount', label: 'Good' },
      { key: 'rejectCount', label: 'Rejects' },
    ]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 p-3 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <BarChart3 className="h-8 w-8" />
          <div>
            <h2 className="text-2xl font-bold">OEE Analytics</h2>
            <p className="text-purple-100">Availability × performance × quality</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg bg-white/20 px-2 py-2 text-sm text-white">
            <option className="text-gray-900" value={7}>Last 7 days</option>
            <option className="text-gray-900" value={30}>Last 30 days</option>
            <option className="text-gray-900" value={90}>Last 90 days</option>
            <option className="text-gray-900" value={3650}>All</option>
          </select>
          <button onClick={records.reload} className="rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30" aria-label="Refresh">
            <RefreshCw className="h-4 w-4" />
          </button>
          <button onClick={handleExportOEE} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => router.push('/production/analytics')} className="rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30" aria-label="Production analytics">
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="OEE" value={pct(avg(rows.map((r: any) => r.oee)))} hint={`${rows.length} records`} />
        <StatCard label="Availability" value={pct(avg(rows.map((r: any) => r.availability)))} />
        <StatCard label="Performance" value={pct(avg(rows.map((r: any) => r.performance)))} />
        <StatCard label="Quality" value={pct(avg(rows.map((r: any) => r.quality)))} />
      </div>

      <LoadState loading={records.loading} error={records.error} empty={!rows.length} emptyText="No OEE records in this period." />
      {!records.loading && byAsset.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-gray-500">
                <th className="p-2">Machine / work centre</th>
                <th className="p-2">Records</th>
                <th className="p-2">Availability</th>
                <th className="p-2">Performance</th>
                <th className="p-2">Quality</th>
                <th className="p-2">OEE</th>
                <th className="p-2">Good / rejects</th>
              </tr>
            </thead>
            <tbody>
              {byAsset.map((a) => (
                <tr key={a.name} className="border-b border-gray-100">
                  <td className="p-2 font-medium">{a.name}</td>
                  <td className="p-2">{a.records}</td>
                  <td className="p-2">{pct(a.availability)}</td>
                  <td className="p-2">{pct(a.performance)}</td>
                  <td className="p-2">{pct(a.quality)}</td>
                  <td className="p-2">
                    <span className={`font-semibold ${(a.oee ?? 0) >= 85 ? 'text-green-700' : (a.oee ?? 0) >= 60 ? 'text-amber-700' : 'text-red-700'}`}>{pct(a.oee)}</span>
                  </td>
                  <td className="p-2">{fmtNum(a.goodCount)} / {fmtNum(a.rejectCount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="p-2 text-xs text-gray-400">Latest record: {fmtDate(rows[0]?.recordDate)}</p>
        </div>
      )}
    </div>
  );
}
