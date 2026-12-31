'use client';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Edit,
  Package,
  MapPin,
  Calendar,
  TrendingUp,
  AlertTriangle,
  Banknote,
  ShoppingCart,
  CheckCircle,
  XCircle,
  Download,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { inventoryService, StockItemInsights } from '@/services/InventoryService';
import { CoreService } from '@/services/core.service';
import { exportToCsv } from '@/lib/export';
import { money, useLoader } from '@/components/ui/LiveTabShell';

type Tab = 'overview' | 'transactions' | 'locations' | 'analytics';

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '—');
const qty = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 4 });

export default function StockViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('overview');
  const { data, loading, error, retry } = useLoader<StockItemInsights>(() => inventoryService.getStockBalanceInsights(params.id), [params.id]);

  const b = data?.balance;
  const a = data?.analytics;
  // Where the item is normally kept, from the item master. Older stock may have no item record there.
  const [storageLocation, setStorageLocation] = useState('');
  const itemId = b?.itemId;
  useEffect(() => {
    if (!itemId) return;
    CoreService.getItemById(itemId)
      .then((item) => setStorageLocation((item as { customFields?: { storageLocation?: string } }).customFields?.storageLocation ?? ''))
      .catch(() => setStorageLocation(''));
  }, [itemId]);
  const total = num(b?.totalQuantity);
  const committed = num(b?.committedQuantity) + num(b?.reservedQuantity);
  const free = num(b?.freeQuantity ?? b?.availableQuantity);
  const reorderLevel = num(b?.reorderLevel);
  const safetyStock = num(b?.safetyStock);
  const maxLevel = num(b?.maximumOrderQuantity);
  const status = !b ? null : total <= 0 ? 'out_of_stock' : b.belowReorderLevel || (reorderLevel > 0 && total <= reorderLevel) ? 'low_stock' : maxLevel > 0 && total > maxLevel ? 'overstock' : 'in_stock';
  const statusClass =
    status === 'in_stock' ? 'bg-green-100 text-green-800' :
    status === 'low_stock' ? 'bg-yellow-100 text-yellow-800' :
    status === 'out_of_stock' ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800';
  const rows = data?.ledger.rows ?? [];
  const uom = b?.uom ?? '';

  if (loading && !data) return <div className="p-3 text-gray-600">Loading stock item…</div>;
  if (error || !b) {
    return (
      <div className="p-3 space-y-2">
        <button onClick={() => router.back()} className="flex items-center gap-2 text-gray-600"><ArrowLeft className="w-4 h-4" /> Back</button>
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm flex justify-between">
          <span>{error ?? 'Stock item not found'}</span>
          <button onClick={retry} className="underline">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-xl font-semibold text-gray-900">{b.itemName}</h1>
              {status && (
                <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold ${statusClass}`}>
                  {status === 'in_stock' ? <CheckCircle className="w-4 h-4" /> : status === 'out_of_stock' ? <XCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                  {status.replace('_', ' ').toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <span className="flex items-center gap-1"><Package className="w-4 h-4" /><span className="font-mono font-semibold">{b.itemCode}</span></span>
              {(b.itemCategory || b.itemGroup) && <><span>•</span><span>{[b.itemCategory, b.itemGroup].filter(Boolean).join(' / ')}</span></>}
              <span>•</span>
              <span className="flex items-center gap-1"><MapPin className="w-4 h-4" />{b.warehouseName}{b.locationName ? ` / ${b.locationName}` : ''}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={() => exportToCsv(`stock-ledger-${b.itemCode}-${b.warehouseName}`, rows.map((r) => ({
              date: r.at, entry: r.entryNumber, type: r.entryType, in: r.inQty, out: r.outQty, balance: r.balanceAfter, rate: r.rate, value: r.value, reference: r.reference ?? '', party: r.party ?? '', postedBy: r.postedBy ?? '',
            })))}
          >
            <Download />
            Export Ledger
          </Button>
          <Button
            onClick={() => router.push(`/inventory/stock/edit/${params.id}`)}
          >
            <Edit />
            Edit Stock Item
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-5 gap-2">
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <Package className="w-5 h-5 mb-2" />
          <div className="text-xl font-semibold mb-1">{qty(total)}</div>
          <div className="text-gray-600 text-sm">Current Stock ({uom})</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <CheckCircle className="w-5 h-5 mb-2" />
          <div className="text-xl font-semibold mb-1">{qty(free)}</div>
          <div className="text-gray-600 text-sm">Free to use</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <ShoppingCart className="w-5 h-5 mb-2" />
          <div className="text-xl font-semibold mb-1">{qty(committed)}</div>
          <div className="text-gray-600 text-sm">Committed / reserved</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <Banknote className="w-5 h-5 mb-2" />
          <div className="text-xl font-semibold mb-1">{money(num(b.stockValue))}</div>
          <div className="text-gray-600 text-sm">Stock value ({b.currency})</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <AlertTriangle className="w-5 h-5 mb-2" />
          <div className="text-xl font-semibold mb-1">{reorderLevel ? qty(reorderLevel) : '—'}</div>
          <div className="text-gray-600 text-sm">Reorder Level</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <div className="flex gap-3">
          {([
            ['overview', 'Overview'],
            ['transactions', `Stock Ledger (${rows.length})`],
            ['locations', `Other Locations (${(data?.locations.length ?? 1) - 1})`],
            ['analytics', 'Stock Analytics'],
          ] as Array<[Tab, string]>).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`pb-3 px-1 border-b-2 font-medium transition-colors ${activeTab === key ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">Stock Levels & Planning</h3>
              {maxLevel > 0 && (
                <div className="mb-2">
                  <div className="flex justify-between mb-2 text-sm"><span className="text-gray-600">Current vs maximum</span><span className="font-semibold">{qty(total)} / {qty(maxLevel)} {uom}</span></div>
                  <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full bg-green-600" style={{ width: `${Math.min((total / maxLevel) * 100, 100)}%` }} />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {([
                  ['Safety Stock', safetyStock ? `${qty(safetyStock)} ${uom}` : '—', 'bg-green-50 border-green-200 text-green-900'],
                  ['Reorder Level', reorderLevel ? `${qty(reorderLevel)} ${uom}` : '—', 'bg-yellow-50 border-yellow-200 text-yellow-900'],
                  ['Reorder Quantity', b.reorderQuantity ? `${qty(num(b.reorderQuantity))} ${uom}` : '—', 'bg-blue-50 border-blue-200 text-blue-900'],
                  ['Valuation', `${b.valuationMethod} @ ${num(b.valuationRate).toFixed(2)}`, 'bg-purple-50 border-purple-200 text-purple-900'],
                ] as const).map(([label, value, cls]) => (
                  <div key={label} className={`p-3 rounded-lg border ${cls}`}>
                    <div className="text-xs mb-1 opacity-75">{label}</div>
                    <div className="text-base font-semibold">{value}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="text-xs text-gray-600 mb-1">Turnover (12 months)</div>
                  <div className="text-xl font-semibold text-gray-900">{a?.turnover != null ? `${a.turnover}x` : '—'}</div>
                </div>
                <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="text-xs text-gray-600 mb-1">Days of cover</div>
                  <div className="text-xl font-semibold text-gray-900">{a?.daysOfCover ?? '—'}</div>
                </div>
                <div className="text-center rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="text-xs text-gray-600 mb-1">Days to reorder level</div>
                  <div className="text-xl font-semibold text-gray-900">{a?.daysToReorder ?? '—'}</div>
                </div>
              </div>
              <p className="text-xs text-gray-500 mt-2">From consumption in the last 90 days ({qty(a?.consumedLast90 ?? 0)} {uom}); transfers between locations are not consumption.</p>
            </div>

            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">Storage & Dates</h3>
              <div className="space-y-2 text-sm">
                {([
                  ['Warehouse', b.warehouseName],
                  ['Location', b.locationName || storageLocation || '—'],
                  ['Batch', b.batchNumber || '—'],
                  ['Serial', b.serialNumber || '—'],
                  ['First received', day(b.firstReceiptDate)],
                  ['Last received', day(b.lastReceiptDate)],
                  ['Last issued', day(b.lastIssueDate)],
                  ['Last counted', day(b.lastCycleCountDate)],
                  ['Last stock entry', b.lastStockEntryNumber || '—'],
                ] as const).map(([label, value]) => (
                  <div key={label} className="flex justify-between py-1 border-b border-gray-100">
                    <span className="text-gray-600">{label}</span>
                    <span className="font-medium text-gray-900 flex items-center gap-1">{label.startsWith('Last') || label.startsWith('First') ? <Calendar className="w-3 h-3" /> : null}{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">Recent Receipts</h3>
            {(a?.recentReceipts ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No posted receipts for this item in this warehouse.</p>
            ) : (
              <DataGrid emptyText={null}>
                <thead><tr className="text-gray-600"><th>Date</th><th>Entry</th><th>Type</th><th>Reference</th><th>Supplier</th><th className="text-right">Quantity</th><th className="text-right">Rate</th></tr></thead>
                <tbody>
                  {a!.recentReceipts.map((r) => (
                    <tr key={`${r.entryId}-${r.at}`}>
                      <td>{day(r.at)}</td><td className="font-mono">{r.entryNumber}</td><td>{r.entryType}</td><td>{r.reference ?? '—'}</td><td>{r.party ?? '—'}</td>
                      <td className="text-right">{qty(r.quantity)}</td><td className="text-right">{Number(r.rate ?? 0).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            )}
          </div>
        </div>
      )}

      {activeTab === 'transactions' && (
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">Stock Ledger ({b.warehouseName})</h3>
            <span className="text-sm text-gray-600">In {qty(data!.ledger.summary.totalIn)} · Out {qty(data!.ledger.summary.totalOut)} · Balance {qty(data!.ledger.summary.closingBalance)}</span>
          </div>
          {rows.length === 0 ? (
            <p className="text-sm text-gray-500">No posted stock entries for this item in this warehouse.</p>
          ) : (
            <div className="overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead><tr className="text-gray-600"><th>Date</th><th>Entry</th><th>Type</th><th>Location</th><th className="text-right">In</th><th className="text-right">Out</th><th className="text-right">Balance</th><th className="text-right">Value</th><th>Reference</th><th>Posted by</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={`${r.entryId}-${r.direction}-${i}`}>
                      <td>{r.at.slice(0, 16).replace('T', ' ')}</td>
                      <td className="font-mono">{r.entryNumber}</td>
                      <td>{r.entryType}{r.transfer ? ' (transfer)' : ''}</td>
                      <td>{r.location ?? '—'}</td>
                      <td className="text-right text-green-700">{r.inQty ? qty(r.inQty) : ''}</td>
                      <td className="text-right text-red-700">{r.outQty ? qty(r.outQty) : ''}</td>
                      <td className="text-right font-semibold">{qty(r.balanceAfter)}</td>
                      <td className="text-right">{money(r.value)}</td>
                      <td>{r.reference ?? '—'}{r.party ? ` · ${r.party}` : ''}</td>
                      <td>{r.postedBy ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
              <p className="text-xs text-gray-500 mt-2">Latest 100 movements. Balance is the running ledger balance for this warehouse.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'locations' && (
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">{b.itemCode} across warehouses and locations</h3>
          <DataGrid emptyText={null}>
            <thead><tr className="text-gray-600"><th>Warehouse</th><th>Location</th><th>Batch</th><th className="text-right">On hand</th><th className="text-right">Available</th><th>Last counted</th><th></th></tr></thead>
            <tbody>
              {(data?.locations ?? []).map((l) => (
                <tr key={l.id} className={`border-b border-gray-100 ${l.current ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                  <td>{l.warehouseName}</td><td>{l.locationName ?? '—'}</td><td>{l.batchNumber ?? '—'}</td>
                  <td className="text-right">{qty(l.quantity)}</td><td className="text-right">{qty(l.available)}</td><td>{day(l.lastCycleCountDate)}</td>
                  <td className="text-right">{l.current ? <span className="text-xs text-blue-700">this record</span> : <button onClick={() => router.push(`/inventory/stock/view/${l.id}`)} className="text-xs text-blue-600 hover:underline">Open</button>}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      )}

      {activeTab === 'analytics' && a && (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-2">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="text-sm text-gray-600 mb-1 flex items-center gap-1"><TrendingUp className="w-4 h-4" />Turnover (12 months)</div>
              <div className="text-xl font-semibold text-gray-900">{a.turnover != null ? `${a.turnover}x` : '—'}</div>
              <div className="text-xs text-gray-500 mt-1">{qty(a.consumedLast365)} {uom} consumed / average stock {qty(a.averageStock)}</div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="text-sm text-gray-600 mb-1">Average daily usage (90 days)</div>
              <div className="text-xl font-semibold text-gray-900">{qty(a.averageDailyUsage)}</div>
              <div className="text-xs text-gray-500 mt-1">{uom} per day</div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="text-sm text-gray-600 mb-1">Projected stock-out</div>
              <div className="text-xl font-semibold text-gray-900">{a.projectedStockOut ?? '—'}</div>
              <div className="text-xs text-gray-500 mt-1">{a.daysOfCover != null ? `${a.daysOfCover} days of cover at the current rate` : 'No consumption in the last 90 days'}</div>
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="text-sm text-gray-600 mb-1">Receipt rate (90 days)</div>
              <div className="text-xl font-semibold text-gray-900">{a.receiptRates ? Number(a.receiptRates.latest ?? 0).toFixed(2) : '—'}</div>
              <div className="text-xs text-gray-500 mt-1">
                {a.receiptRates ? `min ${Number(a.receiptRates.min ?? 0).toFixed(2)} · max ${Number(a.receiptRates.max ?? 0).toFixed(2)} · weighted avg ${a.receiptRates.average ?? '—'} (${a.receiptRates.receipts} receipts)` : 'No priced receipts'}
              </div>
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Received and Issued per Month ({uom})</h3>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={a.monthly}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="received" name="Received" fill="var(--chart-4)" />
                <Bar dataKey="issued" name="Issued" fill="var(--chart-6)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          {b.abcClassification && (
            <p className="text-sm text-gray-600">ABC class: <span className="font-semibold">{b.abcClassification}</span>{b.velocityClassification ? ` · velocity ${b.velocityClassification}` : ''}</p>
          )}
        </div>
      )}
    </div>
  );
}
