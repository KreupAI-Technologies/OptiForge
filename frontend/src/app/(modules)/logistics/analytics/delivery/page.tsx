'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Delivery Analytics</span>
          </h1>
          <p className="text-gray-600 mt-1">
            Outbound shipments dispatched in the period. On time = delivered on or before the planned delivery day.
          </p>
        </div>
        <Button
          onClick={() => exportReport('Delivery Performance', { period: periodLabel, ...(data ?? {}) })}
          disabled={!data}
        >
          <Download />
          <span>Export Report</span>
        </Button>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading deliveries…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-8 rounded border border-gray-300 px-2 text-sm">
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <select value={state} onChange={(e) => setState(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="all">All destination states</option>
            {(data?.filters.states ?? []).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="all">All modes</option>
            {(data?.filters.modes ?? []).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <Delta value={change(cur?.onTimeRate ?? null, prev?.onTimeRate ?? null)} />
          </div>
          <div className="text-xl font-semibold text-gray-900">{show(cur?.onTimeRate, '%')}</div>
          <div className="text-sm font-medium text-gray-600">On-Time Delivery Rate</div>
          <div className="text-xs text-gray-600 mt-1">
            {cur?.onTime ?? 0} of {cur?.measured ?? 0} measured deliveries
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="h-4 w-4 text-gray-400" />
            <Delta value={change(cur?.avgTransitHours ?? null, prev?.avgTransitHours ?? null)} lowerIsBetter />
          </div>
          <div className="text-xl font-semibold text-gray-900">{show(cur?.avgTransitHours, 'h')}</div>
          <div className="text-sm font-medium text-gray-600">Avg Transit Time</div>
          <div className="text-xs text-gray-600 mt-1">Dispatch to delivery</div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <Delta value={change(cur?.shipments ?? null, prev?.shipments ?? null)} />
          </div>
          <div className="text-xl font-semibold text-gray-900">{show(cur?.shipments)}</div>
          <div className="text-sm font-medium text-gray-600">Shipments</div>
          <div className="text-xs text-gray-600 mt-1">
            {show(cur?.delivered)} delivered · {show(cur?.inTransit)} in transit · {show(cur?.totalDistance, ' km')}
          </div>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="h-4 w-4 text-gray-400" />
            <Delta value={change(cur?.failed ?? null, prev?.failed ?? null)} lowerIsBetter />
          </div>
          <div className="text-xl font-semibold text-gray-900">{show(cur?.failed)}</div>
          <div className="text-sm font-medium text-gray-600">Failed / Returned</div>
          <div className="text-xs text-gray-600 mt-1">
            {cur?.shipments ? `${percentText(cur.failed, cur.shipments, 1)}% of shipments` : 'No shipments'} · cost{' '}
            {cur?.costPerShipment === null || cur?.costPerShipment === undefined ? '—' : money(cur.costPerShipment)} each
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg p-3">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-gray-900">Last 6 Months</h2>
          <div className="flex items-center space-x-3 text-sm">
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

      <div className="bg-white rounded-lg overflow-hidden">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Lanes</h2>
          <p className="text-sm text-gray-600 mt-1">Origin city to destination city, {periodLabel.toLowerCase()}</p>
        </div>
        {!isLoading && (data?.lanes.length ?? 0) === 0 ? (
          <p className="p-3 text-sm text-gray-500">
            No shipments dispatched in this period. <Link href="/logistics/shipments" className="text-blue-600 hover:underline">Open shipments</Link>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid>
              <thead>
                <tr>
                  {['Lane', 'Shipments', 'On-Time %', 'Avg Transit', 'Avg Distance', 'Cost / Shipment', 'Rating'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data?.lanes ?? []).map((lane) => (
                  <tr key={lane.lane}>
                    <td className="font-medium text-gray-900">{lane.lane}</td>
                    <td>
                      <div className="text-gray-900">{lane.shipments}</div>
                      <div className="text-xs text-green-600">{lane.onTime} on-time · {lane.failed} failed</div>
                    </td>
                    <td>
                      <div className="text-base font-semibold text-green-600">{show(lane.onTimeRate, '%')}</div>
                      {lane.onTimeRate !== null && (
                        <div className="w-20 bg-gray-200 rounded-full h-2 mt-1">
                          <div className="bg-green-500 h-2 rounded-full" style={{ width: `${lane.onTimeRate}%` }} />
                        </div>
                      )}
                    </td>
                    <td className="text-gray-900">{show(lane.avgTransitHours, 'h')}</td>
                    <td className="text-gray-900">{show(lane.avgDistance, ' km')}</td>
                    <td className="text-gray-900">
                      {lane.costPerShipment === null ? '—' : money(lane.costPerShipment)}
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${RATING_STYLE[lane.rating]}`}>
                        {(lane.rating ?? '').toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    </div>
  );
}
