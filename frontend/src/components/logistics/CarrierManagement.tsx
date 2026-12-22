'use client';

import { Star } from 'lucide-react';
import { logisticsInsightsService, type CarrierScorecardRow } from '@/services/logistics-insights.service';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';

const pct = (v: number | null) => (v == null ? '—' : `${v}%`);

/** Carrier scorecard: volume, on-time rate and freight cost computed from each carrier's shipments. */
export default function CarrierManagement() {
  const { data, loading, error, retry } = useLoader<CarrierScorecardRow[]>(() => logisticsInsightsService.carrierScorecard());
  const rows = (data ?? []).slice().sort((a, b) => b.score.shipments - a.score.shipments);
  const shipments = rows.reduce((a, r) => a + (Number(r.score.shipments) || 0), 0);
  const measured = rows.reduce((a, r) => a + (Number(r.score.measured) || 0), 0);
  const onTime = rows.reduce((a, r) => a + (Number(r.score.onTime) || 0), 0);
  const cost = rows.reduce((a, r) => a + (Number(r.score.freightCost) || 0), 0);
  return (
    <LiveTabShell
      title="Carrier Management"
      description="On-time = delivered on or before the planned day. Cost = freight charges on the carrier's shipments."
      href="/logistics/carriers/performance"
      hrefLabel="Open carrier performance"
      loading={loading}
      error={error}
      empty={rows.length === 0}
      emptyText="No carriers yet. Add one under Logistics → Carriers."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Active carriers" value={rows.filter((r) => r.status === 'Active').length} tone="text-indigo-600" />
        <StatCard label="On-time (measured)" value={measured ? `${Math.round((onTime / measured) * 1000) / 10}%` : '—'} tone="text-green-600" />
        <StatCard label="Shipments" value={shipments} tone="text-purple-600" />
        <StatCard label="Avg cost / shipment" value={shipments ? money(cost / shipments) : '—'} tone="text-orange-600" />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Carrier</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Rating</th>
              <th className="px-3 py-2 text-right">Shipments</th>
              <th className="px-3 py-2 text-right">In transit</th>
              <th className="px-3 py-2 text-right">On-time</th>
              <th className="px-3 py-2 text-right">Failed</th>
              <th className="px-3 py-2 text-right">Avg transit (days)</th>
              <th className="px-3 py-2 text-right">Freight cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900">{r.companyName}</div>
                  <div className="text-xs text-gray-500">{r.companyCode}{r.city ? ` · ${r.city}` : ''}</div>
                </td>
                <td className="px-3 py-2">{r.status}</td>
                <td className="px-3 py-2 text-right">
                  {r.performanceRating != null ? (
                    <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />{Number(r.performanceRating).toFixed(1)}</span>
                  ) : '—'}
                </td>
                <td className="px-3 py-2 text-right">{r.score.shipments}</td>
                <td className="px-3 py-2 text-right">{r.score.active}</td>
                <td className="px-3 py-2 text-right">{pct(r.score.onTimeRate)}{r.score.measured ? <span className="text-xs text-gray-400"> ({r.score.onTime}/{r.score.measured})</span> : null}</td>
                <td className="px-3 py-2 text-right">{r.score.failed}</td>
                <td className="px-3 py-2 text-right">{r.score.avgTransitDays ?? '—'}</td>
                <td className="px-3 py-2 text-right">{money(r.score.freightCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </LiveTabShell>
  );
}
