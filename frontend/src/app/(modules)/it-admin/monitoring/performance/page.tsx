'use client';

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react';
import { Gauge, RefreshCw } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ItAdminService, PerformanceDto, PerformancePointDto } from '@/services/it-admin.service';

const SERIES_COLOR = '#257de0';
const RANGES = [
  { hours: 1, label: 'Last hour' },
  { hours: 6, label: '6 hours' },
  { hours: 24, label: '24 hours' },
  { hours: 168, label: '7 days' },
];

type MetricKey = keyof Omit<PerformancePointDto, 'at'>;

const CHARTS: Array<{ key: MetricKey; title: string; unit: string; note: string }> = [
  { key: 'requestsPerMin', title: 'Requests per minute', unit: '', note: 'All instances together' },
  { key: 'p95Ms', title: 'Response time p95', unit: ' ms', note: 'Slowest instance in each interval' },
  { key: 'avgMs', title: 'Average response time', unit: ' ms', note: 'Weighted by requests' },
  { key: 'errorRatePct', title: 'Server error rate (5xx)', unit: '%', note: 'Share of requests answered with 5xx' },
  { key: 'cpuPct', title: 'Process CPU', unit: '%', note: 'Average of instances, % of all cores' },
  { key: 'memPct', title: 'Host memory in use', unit: '%', note: 'Average of instances' },
  { key: 'heapUsedMb', title: 'Node heap used', unit: ' MB', note: 'Average of instances' },
  { key: 'eventLoopLagMs', title: 'Event loop delay p99', unit: ' ms', note: 'High values mean the process is blocked' },
  { key: 'dbLatencyMs', title: 'Database round trip', unit: ' ms', note: 'SELECT 1 from each instance' },
];

function timeLabel(iso: string, hours: number): string {
  const d = new Date(iso);
  return hours > 24
    ? d.toLocaleDateString(undefined, { weekday: 'short', hour: '2-digit' })
    : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function MetricChart({ data, hours, metric }: { data: PerformancePointDto[]; hours: number; metric: (typeof CHARTS)[number] }) {
  const values = data.map((p) => p[metric.key]).filter((v): v is number => v != null);
  const latest = values.length ? values[values.length - 1] : null;
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <div className="flex justify-between items-baseline">
        <h3 className="text-sm font-semibold text-gray-800">{metric.title}</h3>
        <span className="text-lg font-semibold text-gray-900 tabular-nums">
          {latest == null ? '-' : `${latest}${metric.unit}`}
        </span>
      </div>
      <p className="text-xs text-gray-500 mb-2">{metric.note}</p>
      {values.length ? (
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -12 }}>
              <CartesianGrid stroke="#eef0f3" vertical={false} />
              <XAxis
                dataKey="at"
                tickFormatter={(v: string) => timeLabel(v, hours)}
                tick={{ fontSize: 11, fill: '#6b7280' }}
                tickLine={false}
                axisLine={{ stroke: '#d1d5db' }}
                minTickGap={40}
              />
              <YAxis tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} width={48} />
              <Tooltip
                labelFormatter={(v: string) => dateTimeText(v)}
                formatter={(v: number) => [`${v}${metric.unit}`, metric.title]}
                cursor={{ stroke: '#9ca3af', strokeDasharray: '3 3' }}
              />
              <Line
                type="monotone"
                dataKey={metric.key}
                stroke={SERIES_COLOR}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="h-40 flex items-center justify-center text-xs text-gray-400">No samples in this range</p>
      )}
    </div>
  );
}

export default function PerformancePage() {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState<PerformanceDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showTable, setShowTable] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await ItAdminService.getPerformance(hours));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load performance data');
    } finally {
      setLoading(false);
    }
  }, [hours]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  const totals = data?.totals;

  return (
    <div className="p-6 max-w-[1600px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-100 rounded-lg">
            <Gauge className="w-6 h-6 text-blue-700" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Performance</h1>
            <p className="text-sm text-gray-600">
              Measured by every backend instance once a minute. System administrators only.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
          >
            {RANGES.map((r) => (
              <option key={r.hours} value={r.hours}>
                {r.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {[
              ['Requests', totals?.requests.toLocaleString()],
              ['Server errors (5xx)', totals?.errors5xx.toLocaleString()],
              ['Error rate', totals?.errorRatePct == null ? '-' : `${totals.errorRatePct}%`],
              ['Worst p95', totals?.p95Ms == null ? '-' : `${totals.p95Ms} ms`],
            ].map(([label, value]) => (
              <div key={label} className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="text-xs text-gray-600">{label}</div>
                <div className="text-2xl font-bold text-gray-900 tabular-nums">{value}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {CHARTS.map((m) => (
              <MetricChart key={m.key} data={data.series} hours={data.hours} metric={m} />
            ))}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-semibold text-gray-700">
                Data table ({data.bucketMinutes}-minute intervals)
              </h2>
              <button onClick={() => setShowTable((v) => !v)} className="text-sm text-blue-600 hover:underline">
                {showTable ? 'Hide' : 'Show'}
              </button>
            </div>
            {showTable && (
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-500 border-b border-gray-200">
                      <th className="py-1 pr-3">Time</th>
                      {CHARTS.map((m) => (
                        <th key={m.key} className="py-1 pr-3 text-right">
                          {m.title}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(data.series ?? []).map((p) => (
                      <tr key={p.at} className="border-b border-gray-100">
                        <td className="py-1 pr-3">{dateTimeText(p.at)}</td>
                        {CHARTS.map((m) => (
                          <td key={m.key} className="py-1 pr-3 text-right tabular-nums">
                            {p[m.key] ?? '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h2 className="text-sm font-semibold text-gray-700">Busiest routes</h2>
            <p className="text-xs text-gray-500 mb-2">
              Ranked by total time spent, on the instance that answered this page, since it started.
            </p>
            {(data.routes ?? []).length ? (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                    <th className="py-2 pr-3">Route</th>
                    <th className="py-2 pr-3 text-right">Requests</th>
                    <th className="py-2 pr-3 text-right">5xx</th>
                    <th className="py-2 pr-3 text-right">Average</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.routes ?? []).map((r) => (
                    <tr key={`${r.method} ${r.route}`} className="border-b border-gray-100">
                      <td className="py-1.5 pr-3 font-mono text-xs">
                        {r.method} {r.route}
                      </td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{(r.requests ?? 0).toLocaleString()}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.errors5xx}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">{r.avgMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-sm text-gray-500">No requests yet.</p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
