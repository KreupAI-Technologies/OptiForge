'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, TrendingDown, TrendingUp } from 'lucide-react';
import { LogisticsService, type LogisticsSpendAnalytics } from '@/services/logistics.service';
import { toCsv } from '@/lib/csv';

/**
 * Logistics spend: carrier freight invoices (before tax), fuel fills,
 * completed maintenance jobs and own-fleet trip expenses, for the chosen
 * period against the period of equal length before it.
 */

const PERIODS = [
  { id: '1m', label: 'Last month', months: 1 },
  { id: '3m', label: 'Last 3 months', months: 3 },
  { id: '6m', label: 'Last 6 months', months: 6 },
  { id: '12m', label: 'Last 12 months', months: 12 },
  { id: 'ytd', label: 'Year to date', months: 0 },
] as const;

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Start/end of a preset: whole months back from the current month, or 1 Jan for year to date. */
function periodRange(id: string, today = new Date()): { startDate: string; endDate: string } {
  const p = PERIODS.find((x) => x.id === id) ?? PERIODS[2];
  const start =
    p.months === 0
      ? new Date(today.getFullYear(), 0, 1)
      : new Date(today.getFullYear(), today.getMonth() - p.months + 1, 1);
  return { startDate: localDay(start), endDate: localDay(today) };
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const money = (v: number | null | undefined) =>
  v === null || v === undefined ? '—' : `₹${inr.format(v)}`;
const monthLabel = (key: string) =>
  new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleString('en-IN', {
    month: 'short',
    year: '2-digit',
  });

const BAR_COLOURS = [
  'bg-blue-500',
  'bg-amber-500',
  'bg-purple-500',
  'bg-teal-500',
  'bg-rose-500',
  'bg-gray-400',
];

export default function SpendAnalyticsPage() {
  const [period, setPeriod] = useState('6m');
  const [data, setData] = useState<LogisticsSpendAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const { startDate, endDate } = periodRange(period);
    setIsLoading(true);
    setLoadError(null);
    LogisticsService.getSpendAnalytics(startDate, endDate)
      .then((d) => !cancelled && setData(d))
      .catch(
        (e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load spend')
      )
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [period]);

  const maxMonth = useMemo(() => Math.max(1, ...(data?.monthly ?? []).map((m) => m.total)), [data]);
  const categoryNames = data?.categories.map((c) => c.category) ?? [];

  const exportCsv = () => {
    if (!data) return;
    const rows: unknown[][] = [
      ['Logistics spend', `${data.period.from} to ${data.period.to}`],
      [],
      ['Category', 'Current', 'Previous', 'Share %', 'Change %'],
      ...data.categories.map((c) => [c.category, c.current, c.previous, c.share, c.change ?? '']),
      ['Total', data.total, data.previousTotal, 100, data.change ?? ''],
      [],
      ['Month', ...categoryNames, 'Total'],
      ...data.monthly.map((m) => [
        m.month,
        ...categoryNames.map((c) => m.byCategory[c] ?? 0),
        m.total,
      ]),
      [],
      ['Carrier', 'Invoices', 'Spend', 'Average invoice', 'Outstanding', 'Paid on time %'],
      ...data.vendors.map((v) => [
        v.vendor,
        v.invoices,
        v.spend,
        v.avgInvoice,
        v.outstanding,
        v.paidOnTime ?? '',
      ]),
    ];
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `logistics-spend-${data.period.from}-${data.period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="w-full p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Logistics Spend</h1>
          <p className="text-sm text-gray-600">
            Carrier freight invoices, fuel, maintenance and trip expenses
            {data
              ? ` · ${data.period.from} to ${data.period.to}, compared with ${data.period.previousFrom} to ${data.period.previousTo}`
              : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-lg border px-3 py-2 text-sm"
            aria-label="Period"
          >
            {PERIODS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <button
            onClick={exportCsv}
            disabled={!data}
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      {isLoading && <p className="text-sm text-gray-500">Loading…</p>}
      {loadError && (
        <p className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </p>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat
              label="Total spend"
              value={money(data.total)}
              change={data.change}
              sub={`Previous ${money(data.previousTotal)}`}
            />
            <Stat
              label="Cost per delivery"
              value={money(data.costPerDelivery)}
              sub={`${data.deliveries} deliveries`}
            />
            <Stat
              label="Fleet cost per km"
              value={data.costPerKm === null ? '—' : `₹${Number(data.costPerKm ?? 0).toFixed(2)}`}
              sub={`${inr.format(data.distanceKm)} km over ${data.trips} trips`}
            />
            <Stat
              label="Carriers billed"
              value={String((data.vendors ?? []).length)}
              sub={`${(data.vendors ?? []).reduce((s, v) => s + (Number(v.invoices) || 0), 0)} freight invoices`}
            />
          </div>

          {data.total === 0 && data.previousTotal === 0 && (
            <p className="rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              No logistics costs recorded for these periods. Spend comes from{' '}
              <Link href="/logistics/freight/invoicing" className="underline">
                freight invoices
              </Link>
              ,{' '}
              <Link href="/logistics/fleet/fuel" className="underline">
                fuel records
              </Link>
              ,{' '}
              <Link href="/logistics/fleet/maintenance" className="underline">
                completed maintenance jobs
              </Link>{' '}
              and trip expenses.
            </p>
          )}

          <div className="rounded-lg border bg-white">
            <h2 className="border-b px-4 py-3 font-semibold">Spend by category</h2>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2 text-left">Category</th>
                  <th className="px-4 py-2 text-right">This period</th>
                  <th className="px-4 py-2 text-right">Previous period</th>
                  <th className="px-4 py-2 text-right">Change</th>
                  <th className="px-4 py-2 text-left">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(data.categories ?? []).map((c, i) => (
                  <tr key={c.category}>
                    <td className="px-4 py-2">{c.category}</td>
                    <td className="px-4 py-2 text-right font-medium">{money(c.current)}</td>
                    <td className="px-4 py-2 text-right text-gray-600">{money(c.previous)}</td>
                    <td className="px-4 py-2 text-right">
                      <Change value={c.change} />
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-32 rounded bg-gray-100">
                          <div
                            className={`h-2 rounded ${BAR_COLOURS[i % BAR_COLOURS.length]}`}
                            style={{ width: `${c.share}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-600">{c.share}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="bg-gray-50 font-semibold">
                  <td className="px-4 py-2">Total</td>
                  <td className="px-4 py-2 text-right">{money(data.total)}</td>
                  <td className="px-4 py-2 text-right">{money(data.previousTotal)}</td>
                  <td className="px-4 py-2 text-right">
                    <Change value={data.change} />
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border bg-white">
            <h2 className="border-b px-4 py-3 font-semibold">Monthly spend</h2>
            <div className="space-y-2 p-4">
              {(data.monthly ?? []).map((m) => (
                <div key={m.month} className="flex items-center gap-3 text-sm">
                  <span className="w-16 text-gray-600">{monthLabel(m.month)}</span>
                  <div
                    className="flex h-4 flex-1 overflow-hidden rounded bg-gray-100"
                    title={money(m.total)}
                  >
                    {categoryNames.map((c, i) => {
                      const v = m.byCategory[c] ?? 0;
                      return v > 0 ? (
                        <div
                          key={c}
                          className={BAR_COLOURS[i % BAR_COLOURS.length]}
                          style={{ width: `${(v / maxMonth) * 100}%` }}
                          title={`${c}: ${money(v)}`}
                        />
                      ) : null;
                    })}
                  </div>
                  <span className="w-28 text-right font-medium">{money(m.total)}</span>
                </div>
              ))}
              <div className="flex flex-wrap gap-3 pt-2 text-xs text-gray-600">
                {categoryNames.map((c, i) => (
                  <span key={c} className="flex items-center gap-1">
                    <span
                      className={`inline-block h-2 w-2 rounded ${BAR_COLOURS[i % BAR_COLOURS.length]}`}
                    />
                    {c}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-white">
            <h2 className="border-b px-4 py-3 font-semibold">Carrier freight invoices</h2>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2 text-left">Carrier</th>
                  <th className="px-4 py-2 text-right">Invoices</th>
                  <th className="px-4 py-2 text-right">Spend (before tax)</th>
                  <th className="px-4 py-2 text-right">Average invoice</th>
                  <th className="px-4 py-2 text-right">Outstanding</th>
                  <th className="px-4 py-2 text-right">Paid on time</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(data.vendors ?? []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                      No freight invoices in this period.
                    </td>
                  </tr>
                )}
                {(data.vendors ?? []).map((v) => (
                  <tr key={v.vendor}>
                    <td className="px-4 py-2">{v.vendor}</td>
                    <td className="px-4 py-2 text-right">{v.invoices}</td>
                    <td className="px-4 py-2 text-right font-medium">{money(v.spend)}</td>
                    <td className="px-4 py-2 text-right">{money(v.avgInvoice)}</td>
                    <td className="px-4 py-2 text-right">{money(v.outstanding)}</td>
                    <td className="px-4 py-2 text-right">
                      {v.paidOnTime === null ? '—' : `${v.paidOnTime}%`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  change,
}: {
  label: string;
  value: string;
  sub?: string;
  change?: number | null;
}) {
  return (
    <div className="rounded-lg border bg-white p-4">
      <p className="text-sm text-gray-600">{label}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
      <div className="mt-1 flex items-center gap-2 text-xs text-gray-500">
        {change !== undefined && <Change value={change} />}
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

/** Spend going up is shown red, down green. */
function Change({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) return <span className="text-gray-400">—</span>;
  const up = value > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 ${up ? 'text-red-600' : value < 0 ? 'text-green-600' : 'text-gray-600'}`}
    >
      {up ? (
        <TrendingUp className="h-3 w-3" />
      ) : value < 0 ? (
        <TrendingDown className="h-3 w-3" />
      ) : null}
      {value > 0 ? '+' : ''}
      {value}%
    </span>
  );
}
