'use client';

import { dateTimeText } from '@/lib/date-text';
import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft, Edit, Warehouse as WarehouseIcon, MapPin, Users, Phone, Mail,
  AlertTriangle, Info, Download, Loader2,
} from 'lucide-react';
import { inventoryService, type WarehouseInsights } from '@/services/InventoryService';
import { exportToCsv } from '@/lib/export';
import { StatCard, useLoader, money } from '@/components/ui/LiveTabShell';

type Tab = 'overview' | 'zones' | 'stock' | 'activity';

const qty = (n: number | null | undefined) => (n == null ? '—' : Number(n).toLocaleString(undefined, { maximumFractionDigits: 2 }));

const utilisationTone = (p: number) =>
  p >= 90 ? 'bg-red-500' : p >= 75 ? 'bg-orange-500' : p >= 50 ? 'bg-yellow-500' : 'bg-green-500';

const statusTone = (s: string) =>
  s === 'Active' ? 'bg-green-100 text-green-800' : s === 'Maintenance' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800';

const severityTone = {
  critical: 'border-red-200 bg-red-50 text-red-800',
  warning: 'border-orange-200 bg-orange-50 text-orange-800',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
} as const;

function Bar({ value }: { value: number }) {
  return (
    <div className="h-2 w-full rounded-full bg-gray-100">
      <div className={`h-2 rounded-full ${utilisationTone(value)}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export default function WarehouseViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = use(paramsPromise);
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');

  const { data, loading, error, retry } = useLoader(async () => {
    const [warehouse, insights] = await Promise.all([
      inventoryService.getWarehouse(id),
      inventoryService.getWarehouseInsights(id),
    ]);
    return { warehouse, insights: insights as WarehouseInsights };
  }, [id]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center p-12 text-gray-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading warehouse…
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error ?? 'Warehouse not found'}
          <button onClick={retry} className="ml-3 font-semibold underline">Retry</button>
        </div>
      </div>
    );
  }

  const { warehouse: wh, insights } = data;
  const address = [wh.addressLine1, wh.addressLine2, wh.city, wh.state, wh.postalCode, wh.country].filter(Boolean).join(', ');
  const maxMonthly = Math.max(1, ...insights.movement.monthly.map((m) => Math.max(m.received, m.issued)));

  const exportZones = () =>
    exportToCsv(
      `warehouse-${wh.warehouseCode || id}-zones`,
      (insights.zones ?? []).map((z) => ({
        warehouse: wh.warehouseCode,
        zone: z.zone,
        locations: z.locations,
        occupiedLocations: z.occupiedLocations,
        capacity: z.capacity,
        used: z.utilized,
        utilizationPercent: z.utilizationPercentage,
        items: z.itemsStored,
      })),
    );

  const tabs: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Overview' },
    { key: 'zones', label: `Zones (${(insights.zones ?? []).length})` },
    { key: 'stock', label: 'Stock' },
    { key: 'activity', label: 'Activity' },
  ];

  return (
    <div className="space-y-4 p-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-start gap-2">
          <button onClick={() => router.back()} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Back">
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold text-gray-900">{wh.warehouseName}</h1>
              {wh.status && <span className={`rounded-full px-3 py-1 text-sm font-semibold ${statusTone(wh.status)}`}>{wh.status}</span>}
              {wh.warehouseType && <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-700">{wh.warehouseType}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <WarehouseIcon className="h-4 w-4" />
                <span className="font-mono font-semibold">{wh.warehouseCode}</span>
              </span>
              {address && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" /> {address}
                </span>
              )}
              {wh.managerName && (
                <span className="flex items-center gap-1">
                  <Users className="h-4 w-4" /> Manager: {wh.managerName}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={exportZones} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 hover:bg-gray-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <button
            onClick={() => router.push(`/inventory/warehouse/edit/${id}`)}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
          >
            <Edit className="h-4 w-4" /> Edit Warehouse
          </button>
        </div>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Utilisation" value={`${insights.capacity.utilizationPercentage}%`} />
        <StatCard label="Locations in use" value={`${insights.layout.occupiedLocations} / ${insights.layout.locations}`} />
        <StatCard label="Items in stock" value={insights.stock.items} />
        <StatCard label="Stock value" value={money(insights.stock.value)} />
        <StatCard label="Entries (30 days)" value={insights.movement.entriesLast30} />
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-gray-200">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-3 font-semibold text-gray-900">Needs attention</h3>
              {(insights.attention ?? []).length === 0 ? (
                <p className="text-sm text-gray-500">Nothing to flag: no zone above 75% and no item below its reorder level.</p>
              ) : (
                <div className="space-y-2">
                  {(insights.attention ?? []).map((a, i) => (
                    <div key={i} className={`flex gap-2 rounded-lg border p-3 text-sm ${severityTone[a.severity]}`}>
                      {a.severity === 'info' ? <Info className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
                      <div>
                        <div className="font-semibold">{a.title}</div>
                        <div className="text-xs opacity-80">{a.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-3 font-semibold text-gray-900">Receipts and issues, last 6 months (quantity)</h3>
              <div className="flex h-40 items-end gap-3">
                {(insights.movement.monthly ?? []).map((m) => (
                  <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-32 w-full items-end justify-center gap-1">
                      <div className="w-1/3 rounded-t bg-green-500" style={{ height: `${(m.received / maxMonthly) * 100}%` }} title={`Received ${qty(m.received)}`} />
                      <div className="w-1/3 rounded-t bg-orange-500" style={{ height: `${(m.issued / maxMonthly) * 100}%` }} title={`Issued ${qty(m.issued)}`} />
                    </div>
                    <span className="text-xs text-gray-500">{m.month}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-4 text-xs text-gray-600">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-green-500" /> Received</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded bg-orange-500" /> Issued</span>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
              <h3 className="mb-3 font-semibold text-gray-900">Movement</h3>
              <dl className="space-y-2">
                <div className="flex justify-between"><dt className="text-gray-600">Received, 30 days</dt><dd className="font-semibold">{qty(insights.movement.receiptsLast30)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Issued, 30 days</dt><dd className="font-semibold">{qty(insights.movement.issuesLast30)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Consumed, 12 months</dt><dd className="font-semibold">{qty(insights.movement.consumedLast365)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Average stock, 12 months</dt><dd className="font-semibold">{qty(insights.movement.averageStock)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Turnover</dt><dd className="font-semibold">{insights.movement.turnover == null ? '—' : `${insights.movement.turnover}x`}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Days of cover</dt><dd className="font-semibold">{insights.movement.daysOfCover ?? '—'}</dd></div>
              </dl>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
              <h3 className="mb-3 font-semibold text-gray-900">Capacity and layout</h3>
              <dl className="space-y-2">
                <div className="flex justify-between"><dt className="text-gray-600">Warehouse capacity</dt><dd className="font-semibold">{qty(insights.capacity.storageCapacity)} {wh.capacityUnit ?? ''}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Location capacity</dt><dd className="font-semibold">{qty(insights.capacity.locationCapacity)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Quantity in bins</dt><dd className="font-semibold">{qty(insights.capacity.quantityInBins)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Quantity on hand</dt><dd className="font-semibold">{qty(insights.capacity.quantityOnHand)}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-600">Zones / aisles / racks / bins</dt><dd className="font-semibold">{insights.layout.zones} / {insights.layout.aisles} / {insights.layout.racks} / {insights.layout.bins}</dd></div>
              </dl>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
              <h3 className="mb-3 font-semibold text-gray-900">Contact</h3>
              <div className="space-y-2 text-gray-700">
                {wh.contactPerson && <div className="flex items-center gap-2"><Users className="h-4 w-4 text-gray-400" /> {wh.contactPerson}</div>}
                {wh.phone && <div className="flex items-center gap-2"><Phone className="h-4 w-4 text-gray-400" /> {wh.phone}</div>}
                {wh.email && <div className="flex items-center gap-2"><Mail className="h-4 w-4 text-gray-400" /> {wh.email}</div>}
                {!wh.contactPerson && !wh.phone && !wh.email && <p className="text-gray-500">No contact details recorded.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'zones' && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          {(insights.zones ?? []).length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No storage locations are defined for this warehouse.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Zone</th>
                  <th className="px-4 py-2 text-right">Locations</th>
                  <th className="px-4 py-2 text-right">In use</th>
                  <th className="px-4 py-2 text-right">Aisles</th>
                  <th className="px-4 py-2 text-right">Items</th>
                  <th className="px-4 py-2 text-right">Used / capacity</th>
                  <th className="w-48 px-4 py-2">Utilisation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(insights.zones ?? []).map((z) => (
                  <tr key={z.zone}>
                    <td className="px-4 py-2 font-medium text-gray-900">{z.zone}</td>
                    <td className="px-4 py-2 text-right">{z.locations}</td>
                    <td className="px-4 py-2 text-right">{z.occupiedLocations}</td>
                    <td className="px-4 py-2 text-right">{z.aisles}</td>
                    <td className="px-4 py-2 text-right">{z.itemsStored}</td>
                    <td className="px-4 py-2 text-right">{qty(z.utilized)} / {qty(z.capacity)}</td>
                    <td className="px-4 py-2">
                      {z.capacity > 0 ? (
                        <div className="flex items-center gap-2">
                          <Bar value={z.utilizationPercentage} />
                          <span className="w-12 text-right text-xs text-gray-600">{z.utilizationPercentage}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-gray-400">No capacity set</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'stock' && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          {(insights.stock.byCategory ?? []).length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No stock is held in this warehouse.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Category</th>
                  <th className="px-4 py-2 text-right">Items</th>
                  <th className="px-4 py-2 text-right">Quantity</th>
                  <th className="px-4 py-2 text-right">Value</th>
                  <th className="w-48 px-4 py-2">Share of value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(insights.stock.byCategory ?? []).map((c) => (
                  <tr key={c.category}>
                    <td className="px-4 py-2 font-medium text-gray-900">{c.category}</td>
                    <td className="px-4 py-2 text-right">{c.itemCount}</td>
                    <td className="px-4 py-2 text-right">{qty(c.totalQuantity)}</td>
                    <td className="px-4 py-2 text-right">{money(c.totalValue)}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-full rounded-full bg-gray-100">
                          <div className="h-2 rounded-full bg-blue-500" style={{ width: `${c.percentage}%` }} />
                        </div>
                        <span className="w-12 text-right text-xs text-gray-600">{c.percentage}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="bg-gray-50 font-semibold">
                  <td className="px-4 py-2">Total</td>
                  <td className="px-4 py-2 text-right">{insights.stock.items}</td>
                  <td className="px-4 py-2 text-right">{qty(insights.stock.quantity)}</td>
                  <td className="px-4 py-2 text-right">{money(insights.stock.value)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          {(insights.activity ?? []).length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No posted stock entries touch this warehouse yet.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Date</th>
                  <th className="px-4 py-2">Entry</th>
                  <th className="px-4 py-2">Type</th>
                  <th className="px-4 py-2 text-right">In</th>
                  <th className="px-4 py-2 text-right">Out</th>
                  <th className="px-4 py-2 text-right">Lines</th>
                  <th className="px-4 py-2">Posted by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(insights.activity ?? []).map((a) => (
                  <tr key={a.entryId}>
                    <td className="px-4 py-2 text-gray-600">{dateTimeText(a.at)}</td>
                    <td className="px-4 py-2">
                      <Link href={`/inventory/movements/view/${a.entryId}`} className="font-mono text-blue-600 hover:underline">{a.entryNumber}</Link>
                    </td>
                    <td className="px-4 py-2">{a.entryType}{a.transfer ? ' (transfer)' : ''}</td>
                    <td className="px-4 py-2 text-right text-green-700">{a.inQty ? qty(a.inQty) : ''}</td>
                    <td className="px-4 py-2 text-right text-orange-700">{a.outQty ? qty(a.outQty) : ''}</td>
                    <td className="px-4 py-2 text-right">{a.lines}</td>
                    <td className="px-4 py-2 text-gray-600">{a.postedBy ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
