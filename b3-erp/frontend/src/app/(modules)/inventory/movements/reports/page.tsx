'use client';

import React, { useMemo, useState } from 'react';
import { inventoryService, MovementSummary } from '@/services/InventoryService';
import { BarChart3, TrendingUp, TrendingDown, Download, Package, PackageCheck, PackageMinus, Warehouse } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { useLoader } from '@/components/ui/LiveTabShell';

type Period = 'today' | 'this-week' | 'this-month' | 'last-month' | 'this-quarter' | 'this-year';

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Inclusive start and end dates for a period, in local time. */
function periodDates(period: Period, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  switch (period) {
    case 'today':
      return { startDate: ymd(today), endDate: ymd(today) };
    case 'this-week': {
      const start = new Date(y, m, today.getDate() - ((today.getDay() + 6) % 7));
      return { startDate: ymd(start), endDate: ymd(today) };
    }
    case 'last-month':
      return { startDate: ymd(new Date(y, m - 1, 1)), endDate: ymd(new Date(y, m, 0)) };
    case 'this-quarter':
      return { startDate: ymd(new Date(y, Math.floor(m / 3) * 3, 1)), endDate: ymd(today) };
    case 'this-year':
      return { startDate: ymd(new Date(y, 0, 1)), endDate: ymd(today) };
    default:
      return { startDate: ymd(new Date(y, m, 1)), endDate: ymd(today) };
  }
}

const q = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function MovementReportsPage() {
  const [selectedPeriod, setSelectedPeriod] = useState<Period>('this-month');
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');
  const [selectedMovementType, setSelectedMovementType] = useState<'all' | 'receipts' | 'issues' | 'transfers'>('all');
  const range = useMemo(() => periodDates(selectedPeriod), [selectedPeriod]);

  const summary = useLoader<MovementSummary>(
    () => inventoryService.getMovementSummary({ ...range, warehouseId: selectedWarehouse === 'all' ? undefined : selectedWarehouse }),
    [range.startDate, range.endDate, selectedWarehouse],
  );
  const warehouses = useLoader<any[]>(() => inventoryService.getWarehouses(), []);
  const data = summary.data;
  const rows = (data?.warehouses ?? []).filter((w) =>
    selectedMovementType === 'all' ? true :
    selectedMovementType === 'receipts' ? w.receipts > 0 :
    selectedMovementType === 'issues' ? w.issues > 0 : w.transfersIn + w.transfersOut > 0,
  );
  const t = data?.totals;

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center space-x-2">
            <BarChart3 className="w-8 h-8 text-purple-600" />
            <span>Inventory Movement Reports</span>
          </h1>
          <p className="text-gray-600 mt-1">Posted stock entries from {range.startDate} to {range.endDate}, in stock units</p>
        </div>
        <button
          onClick={() => exportToCsv(`movement-report-${range.startDate}-${range.endDate}`, rows)}
          disabled={rows.length === 0}
          className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center space-x-2 disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>Export Report</span>
        </button>
      </div>

      {summary.error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm flex justify-between">
          <span>{summary.error}</span>
          <button onClick={summary.retry} className="underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {([
          ['Total Receipts', t?.receipts, 'Excluding transfers', PackageCheck, 'from-blue-50 to-blue-100 border-blue-200 text-blue-900'],
          ['Total Issues', t?.issues, 'Excluding transfers', PackageMinus, 'from-orange-50 to-orange-100 border-orange-200 text-orange-900'],
          ['Total Transfers', t?.transfers, 'Moved between locations', TrendingUp, 'from-purple-50 to-purple-100 border-purple-200 text-purple-900'],
          ['Closing Stock', t?.closing, `Opening ${q(t?.opening ?? 0)}`, Package, 'from-green-50 to-green-100 border-green-200 text-green-900'],
        ] as const).map(([label, value, sub, Icon, cls]) => (
          <div key={label} className={`bg-gradient-to-br rounded-lg p-3 border ${cls}`}>
            <div className="flex items-center justify-between mb-2">
              <Icon className="w-8 h-8 opacity-70" />
              <span className="text-2xl font-bold">{summary.loading && !data ? '…' : q(value ?? 0)}</span>
            </div>
            <div className="text-sm font-medium">{label}</div>
            <div className="text-xs opacity-75 mt-1">{sub}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow p-3 grid grid-cols-1 md:grid-cols-3 gap-2">
        <select value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value as Period)} className="px-4 py-2 border border-gray-300 rounded-lg">
          <option value="today">Today</option>
          <option value="this-week">This Week</option>
          <option value="this-month">This Month</option>
          <option value="last-month">Last Month</option>
          <option value="this-quarter">This Quarter</option>
          <option value="this-year">This Year</option>
        </select>
        <select value={selectedWarehouse} onChange={(e) => setSelectedWarehouse(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
          <option value="all">All Warehouses</option>
          {(warehouses.data ?? []).map((w: any) => (
            <option key={w.id} value={w.id}>{w.warehouseName ?? w.name ?? w.warehouseCode ?? w.id}</option>
          ))}
        </select>
        <select value={selectedMovementType} onChange={(e) => setSelectedMovementType(e.target.value as typeof selectedMovementType)} className="px-4 py-2 border border-gray-300 rounded-lg">
          <option value="all">All Movement Types</option>
          <option value="receipts">With receipts</option>
          <option value="issues">With issues</option>
          <option value="transfers">With transfers</option>
        </select>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-lg font-semibold text-gray-900">Movement Summary by Warehouse</h3>
        </div>
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-gray-500">{summary.loading ? 'Loading…' : 'No posted stock movements in this period.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50">
                <tr className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  <th className="px-3 py-2">Warehouse</th><th className="px-3 py-2">Opening</th><th className="px-3 py-2">Receipts</th><th className="px-3 py-2">Issues</th>
                  <th className="px-3 py-2">Transfers in / out</th><th className="px-3 py-2">Net Movement</th><th className="px-3 py-2">Closing</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {rows.map((w) => (
                  <tr key={w.warehouseId} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-medium text-gray-900"><span className="flex items-center gap-2"><Warehouse className="w-5 h-5 text-gray-400" />{w.warehouse}</span></td>
                    <td className="px-3 py-2">{q(w.opening)}</td>
                    <td className="px-3 py-2 text-blue-600 font-medium">{q(w.receipts)}</td>
                    <td className="px-3 py-2 text-orange-600 font-medium">{q(w.issues)}</td>
                    <td className="px-3 py-2 text-purple-600">{q(w.transfersIn)} / {q(w.transfersOut)}</td>
                    <td className={`px-3 py-2 font-bold ${w.net >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      <span className="flex items-center gap-1">{w.net >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}{w.net >= 0 ? '+' : ''}{q(w.net)}</span>
                    </td>
                    <td className="px-3 py-2 font-bold text-gray-900">{q(w.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {([
          ['Receipts by Entry Type', data?.receiptsByType ?? [], PackageCheck, 'text-blue-600'],
          ['Issues by Entry Type', data?.issuesByType ?? [], PackageMinus, 'text-orange-600'],
        ] as const).map(([title, list, Icon, cls]) => (
          <div key={title} className="bg-white rounded-lg shadow p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
              <Icon className={`w-6 h-6 ${cls}`} />
            </div>
            {list.length === 0 && <p className="text-sm text-gray-500">None in this period.</p>}
            <div className="space-y-3">
              {list.map((r) => (
                <div key={r.entryType} className="flex items-center justify-between">
                  <span className="text-sm text-gray-600">{r.entryType}</span>
                  <span className="text-sm font-medium text-gray-900">{q(r.quantity)} units</span>
                </div>
              ))}
            </div>
          </div>
        ))}
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-lg font-semibold text-gray-900">Top Movers</h3>
            <BarChart3 className="w-6 h-6 text-purple-600" />
          </div>
          {(data?.topItems ?? []).length === 0 && <p className="text-sm text-gray-500">None in this period.</p>}
          <div className="space-y-3">
            {(data?.topItems ?? []).map((it) => (
              <div key={it.itemId} className="flex items-center justify-between">
                <span className="text-sm text-gray-600">{it.itemName} <span className="text-xs font-mono text-gray-400">{it.itemCode}</span></span>
                <span className="text-sm font-medium text-gray-900">{it.movements} movements</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
