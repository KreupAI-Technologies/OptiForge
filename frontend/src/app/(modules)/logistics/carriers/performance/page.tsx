'use client';

import { useMemo, useState } from 'react';
import { BarChart3, ChevronRight, Download, Star } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';
import { logisticsInsightsService, type CarrierScorecardRow } from '@/services/logistics-insights.service';

const PERIODS: Record<string, { label: string; days: number | null }> = {
  '30days': { label: 'Last 30 days', days: 30 },
  '3months': { label: 'Last 3 months', days: 91 },
  '6months': { label: 'Last 6 months', days: 182 },
  '1year': { label: 'Last year', days: 365 },
  all: { label: 'All time', days: null },
};

const sinceFor = (period: string) => {
  const days = PERIODS[period]?.days;
  return days ? new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10) : undefined;
};

const tone = (v: number | null) => (v == null ? 'text-gray-400' : v >= 95 ? 'text-green-600' : v >= 90 ? 'text-yellow-600' : 'text-red-600');

/** Carrier ranking computed from each carrier's shipments in the chosen period. */
export default function CarrierPerformancePage() {
  const [period, setPeriod] = useState('6months');
  const [sortBy, setSortBy] = useState<'onTime' | 'shipments' | 'cost' | 'rating'>('onTime');
  const [details, setDetails] = useState<Record<string, unknown> | null>(null);
  const { data, loading, error, retry } = useLoader<CarrierScorecardRow[]>(
    () => logisticsInsightsService.carrierScorecard(sinceFor(period)),
    [period],
  );

  const rows = useMemo(() => {
    const list = (data ?? []).slice();
    const key = (r: CarrierScorecardRow) =>
      sortBy === 'onTime' ? r.score.onTimeRate ?? -1
        : sortBy === 'shipments' ? r.score.shipments
          : sortBy === 'cost' ? -r.score.avgCostPerShipment
            : Number(r.performanceRating ?? -1);
    return list.sort((a, b) => key(b) - key(a));
  }, [data, sortBy]);

  const shipments = rows.reduce((a, r) => a + (Number(r.score.shipments) || 0), 0);
  const measured = rows.reduce((a, r) => a + (Number(r.score.measured) || 0), 0);
  const onTime = rows.reduce((a, r) => a + (Number(r.score.onTime) || 0), 0);
  const cost = rows.reduce((a, r) => a + (Number(r.score.freightCost) || 0), 0);
  const top = rows.filter((r) => r.score.measured > 0).sort((a, b) => (b.score.onTimeRate ?? 0) - (a.score.onTimeRate ?? 0))[0];

  const exportRows = () =>
    exportToCsv(
      'carrier-performance',
      rows.map((r) => ({
        code: r.companyCode,
        carrier: r.companyName,
        status: r.status,
        rating: r.performanceRating ?? '',
        shipments: r.score.shipments,
        delivered: r.score.delivered,
        onTime: r.score.onTime,
        late: r.score.late,
        onTimeRate: r.score.onTimeRate ?? '',
        failed: r.score.failed,
        avgTransitDays: r.score.avgTransitDays ?? '',
        freightCost: r.score.freightCost,
        avgCostPerShipment: r.score.avgCostPerShipment,
      })),
    );

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <BarChart3 className="h-7 w-7 text-orange-600" /> Carrier Performance
          </h1>
          <p className="text-sm text-gray-500">On-time = delivered on or before the planned day, over shipments created in the period.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
            {Object.entries(PERIODS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
          </select>
          <button onClick={exportRows} disabled={!rows.length} className="flex items-center gap-2 rounded-lg bg-orange-600 px-3 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <LiveTabShell
        title="Carrier ranking"
        description={`${rows.length} carriers`}
        href="/logistics/carriers"
        hrefLabel="Open carriers"
        loading={loading}
        error={error}
        empty={rows.length === 0}
        emptyText="No carriers yet."
        onRetry={retry}
      >
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <StatCard label="On-time" value={measured ? `${Math.round((onTime / measured) * 1000) / 10}%` : '—'} tone="text-green-600" />
          <StatCard label="Shipments" value={shipments} />
          <StatCard label="Active carriers" value={rows.filter((r) => r.status === 'Active').length} />
          <StatCard label="Freight cost" value={money(cost)} tone="text-orange-600" />
          <StatCard label="Best on-time" value={top ? <span className="text-base">{top.companyName}</span> : '—'} />
        </div>
        <div className="overflow-hidden rounded-lg bg-white shadow-sm">
          <div className="flex items-center justify-end border-b border-gray-100 p-3">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm">
              <option value="onTime">Sort by on-time %</option>
              <option value="shipments">Sort by shipments</option>
              <option value="cost">Sort by lowest cost / shipment</option>
              <option value="rating">Sort by rating</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Carrier</th>
                  <th className="px-3 py-2 text-center">Rating</th>
                  <th className="px-3 py-2 text-center">On-time</th>
                  <th className="px-3 py-2 text-center">Delivered</th>
                  <th className="px-3 py-2 text-center">Failed / returned</th>
                  <th className="px-3 py-2 text-center">Avg transit</th>
                  <th className="px-3 py-2 text-right">Cost / shipment</th>
                  <th className="px-3 py-2 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r, i) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-500">{i + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{r.companyName}</div>
                      <div className="text-xs text-gray-500">{r.companyCode} · {r.score.shipments} shipments, {r.score.active} in transit</div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {r.performanceRating != null ? (
                        <span className="inline-flex items-center gap-1">{Number(r.performanceRating).toFixed(1)} <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /></span>
                      ) : '—'}
                    </td>
                    <td className={`px-3 py-2 text-center font-semibold ${tone(r.score.onTimeRate)}`}>
                      {r.score.onTimeRate == null ? '—' : `${r.score.onTimeRate}%`}
                      {r.score.measured ? <span className="ml-1 text-xs font-normal text-gray-400">({r.score.onTime}/{r.score.measured})</span> : null}
                    </td>
                    <td className="px-3 py-2 text-center">{r.score.delivered}</td>
                    <td className="px-3 py-2 text-center">{r.score.failed}</td>
                    <td className="px-3 py-2 text-center">{r.score.avgTransitDays == null ? '—' : `${r.score.avgTransitDays} days`}</td>
                    <td className="px-3 py-2 text-right">{r.score.shipments ? money(r.score.avgCostPerShipment) : '—'}</td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => setDetails({ ...r, ...r.score, score: undefined } as Record<string, unknown>)} className="ml-auto flex items-center gap-1 text-xs font-medium text-orange-600 hover:text-orange-700">
                        View <ChevronRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </LiveTabShell>
      {details && <RecordDetailsDialog title="Carrier" record={details} onClose={() => setDetails(null)} />}
    </div>
  );
}
