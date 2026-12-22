'use client';

import { percentText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Clock,
  Download,
  Package,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { exportReport } from '@/lib/report-export';
import { money } from '@/components/ui/LiveTabShell';
import {
  logisticsInsightsService,
  type DeliveryAnalytics,
  type DeliveryLane,
} from '@/services/logistics-insights.service';

const PERIODS = [
  { value: 7, label: 'Last 7 Days' },
  { value: 30, label: 'Last 30 Days' },
  { value: 90, label: 'Last 90 Days' },
  { value: 182, label: 'Last 6 Months' },
  { value: 365, label: 'Last Year' },
];

const RATING_STYLE: Record<DeliveryLane['rating'], string> = {
  excellent: 'text-green-600 bg-green-50 border-green-200',
  good: 'text-blue-600 bg-blue-50 border-blue-200',
  average: 'text-yellow-600 bg-yellow-50 border-yellow-200',
  poor: 'text-red-600 bg-red-50 border-red-200',
  unmeasured: 'text-gray-600 bg-gray-50 border-gray-200',
};

/** Percent change vs the previous period; null when there is nothing to compare. */
function change(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function Delta({ value, lowerIsBetter = false }: { value: number | null; lowerIsBetter?: boolean }) {
  if (value === null) return <span className="text-xs text-gray-400">no prior data</span>;
  const good = lowerIsBetter ? value <= 0 : value >= 0;
  const Icon = value >= 0 ? TrendingUp : TrendingDown;
  return (
    <span className={`flex items-center gap-1 text-sm ${good ? 'text-green-600' : 'text-red-600'}`}>
      <Icon className="w-4 h-4" />
      {Math.abs(value)}%
    </span>
  );
}

const show = (n: number | null | undefined, suffix = '') => (n === null || n === undefined ? '—' : `${n.toLocaleString('en-IN')}${suffix}`);

export default function DeliveryAnalyticsPage() {
  const [days, setDays] = useState(30);
  const [state, setState] = useState('all');
  const [mode, setMode] = useState('all');
  const [data, setData] = useState<DeliveryAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    logisticsInsightsService
      .deliveryAnalytics(days, state, mode)
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setLoadError(err instanceof Error ? err.message : 'Failed to load delivery analytics');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days, state, mode]);

  const cur = data?.current;
  const prev = data?.previous;
  const periodLabel = PERIODS.find((p) => p.value === days)?.label ?? `Last ${days} days`;

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center space-x-2">
            <Package className="w-8 h-8 text-blue-600" />
            <span>Delivery Analytics</span>
          </h1>
          <p className="text-gray-600 mt-1">
            Outbound shipments dispatched in the period. On time = delivered on or before the planned delivery day.
          </p>
        </div>
        <button
          onClick={() => exportReport('Delivery Performance', { period: periodLabel, ...(data ?? {}) })}
          disabled={!data}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 flex items-center space-x-2"
        >
          <Download className="w-4 h-4" />
          <span>Export Report</span>
        </button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading deliveries…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="bg-white rounded-lg shadow p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="px-4 py-2 border border-gray-300 rounded-lg">
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <select value={state} onChange={(e) => setState(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="all">All destination states</option>
            {(data?.filters.states ?? []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="all">All modes</option>
            {(data?.filters.modes ?? []).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-8 h-8 text-green-600" />
            <Delta value={change(cur?.onTimeRate ?? null, prev?.onTimeRate ?? null)} />
          </div>
          <div className="text-3xl font-bold text-green-900">{show(cur?.onTimeRate, '%')}</div>
          <div className="text-sm font-medium text-green-700">On-Time Delivery Rate</div>
          <div className="text-xs text-green-600 mt-1">
            {cur?.onTime ?? 0} of {cur?.measured ?? 0} measured deliveries
          </div>
        </div>
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-8 h-8 text-blue-600" />
            <Delta value={change(cur?.avgTransitHours ?? null, prev?.avgTransitHours ?? null)} lowerIsBetter />
          </div>
          <div className="text-3xl font-bold text-blue-900">{show(cur?.avgTransitHours, 'h')}</div>
          <div className="text-sm font-medium text-blue-700">Avg Transit Time</div>
          <div className="text-xs text-blue-600 mt-1">Dispatch to delivery</div>
        </div>
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="w-8 h-8 text-purple-600" />
            <Delta value={change(cur?.shipments ?? null, prev?.shipments ?? null)} />
          </div>
          <div className="text-3xl font-bold text-purple-900">{show(cur?.shipments)}</div>
          <div className="text-sm font-medium text-purple-700">Shipments</div>
          <div className="text-xs text-purple-600 mt-1">
            {show(cur?.delivered)} delivered · {show(cur?.inTransit)} in transit · {show(cur?.totalDistance, ' km')}
          </div>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="w-8 h-8 text-orange-600" />
            <Delta value={change(cur?.failed ?? null, prev?.failed ?? null)} lowerIsBetter />
          </div>
          <div className="text-3xl font-bold text-orange-900">{show(cur?.failed)}</div>
          <div className="text-sm font-medium text-orange-700">Failed / Returned</div>
          <div className="text-xs text-orange-600 mt-1">
            {cur?.shipments ? `${percentText(cur.failed, cur.shipments, 1)}% of shipments` : 'No shipments'} · cost{' '}
            {cur?.costPerShipment === null || cur?.costPerShipment === undefined ? '—' : money(cur.costPerShipment)} each
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-3">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-gray-900">Last 6 Months</h2>
          <div className="flex items-center space-x-4 text-sm">
            <span className="flex items-center gap-2"><span className="w-3 h-3 bg-green-500 rounded"></span>On-Time</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 bg-yellow-500 rounded"></span>Late</span>
            <span className="flex items-center gap-2"><span className="w-3 h-3 bg-red-500 rounded"></span>Failed</span>
          </div>
        </div>
        <div className="space-y-2">
          {(data?.trend ?? []).map((t) => {
            const base = Math.max(1, t.onTime + t.late + t.failed);
            return (
              <div key={t.month} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-700 w-24">{t.month}</span>
                  <span className="text-gray-600">{t.shipments} shipments</span>
                  <span className="font-semibold text-green-600">{show(t.onTimeRate, '%')} on-time</span>
                </div>
                <div className="flex items-center h-6 bg-gray-100 rounded overflow-hidden">
                  <div className="bg-green-500 h-full" style={{ width: `${(t.onTime / base) * 100}%` }} />
                  <div className="bg-yellow-500 h-full" style={{ width: `${(t.late / base) * 100}%` }} />
                  <div className="bg-red-500 h-full" style={{ width: `${(t.failed / base) * 100}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Lanes</h2>
          <p className="text-sm text-gray-600 mt-1">Origin city to destination city, {periodLabel.toLowerCase()}</p>
        </div>
        {!isLoading && (data?.lanes.length ?? 0) === 0 ? (
          <p className="p-6 text-sm text-gray-500">
            No shipments dispatched in this period. <Link href="/logistics/shipments" className="text-blue-600 hover:underline">Open shipments</Link>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['Lane', 'Shipments', 'On-Time %', 'Avg Transit', 'Avg Distance', 'Cost / Shipment', 'Rating'].map((h) => (
                    <th key={h} className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {(data?.lanes ?? []).map((lane) => (
                  <tr key={lane.lane} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-medium text-gray-900">{lane.lane}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{lane.shipments}</div>
                      <div className="text-xs text-green-600">{lane.onTime} on-time · {lane.failed} failed</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-lg font-bold text-green-600">{show(lane.onTimeRate, '%')}</div>
                      {lane.onTimeRate !== null && (
                        <div className="w-20 bg-gray-200 rounded-full h-2 mt-1">
                          <div className="bg-green-500 h-2 rounded-full" style={{ width: `${lane.onTimeRate}%` }} />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{show(lane.avgTransitHours, 'h')}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{show(lane.avgDistance, ' km')}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                      {lane.costPerShipment === null ? '—' : money(lane.costPerShipment)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium border ${RATING_STYLE[lane.rating]}`}>
                        {(lane.rating ?? '').toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
