'use client';

import { dateText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  PieChart,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { useToast } from '@/hooks/use-toast';
import { AfterSalesAnalyticsService, type AnalyticsDashboard as DashboardData } from '@/services/after-sales-analytics.service';
import { apiErrorMessage } from '@/services/after-sales-knowledge.service';

const RANGES: Array<{ label: string; months: number }> = [
  { label: 'Last 3 Months', months: 3 },
  { label: 'Last 6 Months', months: 6 },
  { label: 'Last 12 Months', months: 12 },
  { label: 'This Year', months: new Date().getMonth() + 1 },
];

const RENEWAL_COLORS: Record<string, { bar: string; bg: string }> = {
  'Expiring Soon': { bar: 'bg-orange-500', bg: 'bg-orange-50' },
  'Renewal In Progress': { bar: 'bg-yellow-500', bg: 'bg-yellow-50' },
  Renewed: { bar: 'bg-green-500', bg: 'bg-green-50' },
  'Not Renewed': { bar: 'bg-red-500', bg: 'bg-red-50' },
};
const TYPE_HEX = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#06B6D4'];
const TYPE_BG = ['bg-blue-500', 'bg-green-500', 'bg-yellow-500', 'bg-red-500', 'bg-violet-500', 'bg-cyan-500'];

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0);

/** Last two non-null values of a series, for the month-on-month change. */
function trend(values: Array<number | null>): number | null {
  const xs = values.filter((v): v is number => v !== null);
  if (xs.length < 2) return null;
  return xs[xs.length - 1] - xs[xs.length - 2];
}
function latest<T>(values: Array<T | null>): T | null {
  for (let i = values.length - 1; i >= 0; i -= 1) if (values[i] !== null) return values[i];
  return null;
}

function Trend({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return <span className="text-xs text-gray-400">No earlier month to compare</span>;
  const up = value >= 0;
  return (
    <div className="flex items-center gap-1 mt-1">
      {up ? <TrendingUp className="w-3 h-3 text-green-600" /> : <TrendingDown className="w-3 h-3 text-red-600" />}
      <span className={`text-xs ${up ? 'text-green-600' : 'text-red-600'}`}>
        {up ? '+' : ''}
        {value.toFixed(1)}
        {unit} vs previous month
      </span>
    </div>
  );
}

function Bars({
  data,
  max,
  color,
  height,
  format,
}: {
  data: Array<{ label: string; value: number | null }>;
  max: number;
  color: string;
  height: number;
  format: (v: number) => string;
}) {
  return (
    <div className="flex items-end justify-between gap-2" style={{ height: height + 24 }}>
      {data.map((d) => (
        <div key={d.label} className="flex-1 flex flex-col items-center gap-2">
          <div className="w-full bg-gray-100 rounded relative group" style={{ height }}>
            {d.value !== null && (
              <div
                className={`absolute bottom-0 w-full rounded ${color}`}
                style={{ height: `${Math.max(0, Math.min(1, d.value / max)) * height}px` }}
              />
            )}
            <div className="absolute -top-6 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 bg-gray-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
              {d.value === null ? 'No data' : format(d.value)}
            </div>
          </div>
          <span className="text-xs text-gray-600 font-medium">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsDashboard() {
  const { toast } = useToast();
  const [months, setMonths] = useState(6);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (m: number) => {
    setLoading(true);
    setError(null);
    try {
      setData(await AfterSalesAnalyticsService.dashboard(m));
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not load the analytics dashboard'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(months);
  }, [load, months]);

  const sla = data?.slaPerformance ?? [];
  const sat = data?.satisfaction ?? [];
  const renewals = data?.contractRenewals ?? [];
  const types = data?.serviceTypes ?? [];
  const engineers = data?.engineers ?? [];
  const totalContracts = renewals.reduce((s, r) => s + (Number(r.count) || 0), 0);
  const totalJobs = types.reduce((s, t) => s + (Number(t.count) || 0), 0);

  const kpis = useMemo(
    () => ({
      response: latest(sla.map((d) => d.responseTimeSLA)),
      resolution: latest(sla.map((d) => d.resolutionTimeSLA)),
      nps: latest(sat.map((d) => d.npsScore)),
      csat: latest(sat.map((d) => d.csatScore)),
      responseRate: latest(sat.map((d) => d.responseRate)),
      avgResponse: latest(sla.map((d) => d.avgResponseTime)),
      responseTrend: trend(sla.map((d) => d.responseTimeSLA)),
      resolutionTrend: trend(sla.map((d) => d.resolutionTimeSLA)),
      npsTrend: trend(sat.map((d) => d.npsScore)),
    }),
    [sla, sat],
  );

  const exportReport = () => {
    if (!data) return;
    const rows: Array<Record<string, unknown>> = [
      ...sla.map((d) => ({
        section: 'SLA performance',
        item: d.month,
        requests: d.requests,
        responseSlaPct: d.responseTimeSLA,
        resolutionSlaPct: d.resolutionTimeSLA,
        avgResponseHours: d.avgResponseTime,
        avgResolutionHours: d.avgResolutionTime,
      })),
      ...renewals.map((r) => ({ section: 'Contract renewals', item: r.status, count: r.count, value: r.value })),
      ...types.map((t) => ({ section: 'Service types', item: t.type, count: t.count, percentage: t.percentage, revenue: t.revenue })),
      ...sat.map((s) => ({
        section: 'Customer satisfaction',
        item: s.month,
        nps: s.npsScore,
        npsResponses: s.npsResponses,
        csat: s.csatScore,
        csatResponses: s.csatResponses,
        responseRatePct: s.responseRate,
      })),
      ...engineers.map((e) => ({
        section: 'Engineers',
        item: e.engineerName,
        code: e.engineerId,
        completedJobs: e.completedJobs,
        avgResolutionHours: e.avgResolutionTime,
        rating: e.customerRating,
        slaCompliancePct: e.slaCompliance,
      })),
    ];
    if (rows.length === 0) {
      toast({ title: 'Nothing to export', description: 'There is no after-sales activity in this period.' });
      return;
    }
    exportToCsv(`after-sales-analytics-${months}m`, rows);
  };

  const hasActivity = sla.some((d) => d.requests > 0) || totalJobs > 0 || totalContracts > 0 || sat.some((s) => s.npsResponses + s.csatResponses > 0);

  return (
    <div className="p-6 space-y-3 w-full">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics Dashboard</h1>
          <p className="text-sm text-gray-500 mt-1">
            Service requests, field jobs, contracts and feedback
            {data ? ` from ${dateText(data.from, 'en-IN')}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-400" />
            <select
              aria-label="Period"
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {RANGES.map((r) => (
                <option key={r.label} value={r.months}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => load(months)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={exportReport}
            disabled={!data || loading}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Export Report
          </button>
        </div>
      </div>

      {loading && !data && (
        <div className="flex items-center justify-center py-20 text-gray-500">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Loading analytics…
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => load(months)} className="text-sm font-medium underline">
            Try again
          </button>
        </div>
      )}

      {data && !hasActivity && !loading && (
        <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-600">
          <BarChart3 className="w-10 h-10 mx-auto text-gray-300 mb-2" />
          No after-sales activity in this period yet. Figures appear here as service requests, field jobs, contracts
          and feedback are recorded.
          <div className="mt-3">
            <Link href="/after-sales-service/service-requests" className="text-blue-600 hover:underline text-sm">
              Go to service requests
            </Link>
          </div>
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Response SLA</span>
                <Clock className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-bold text-gray-900">{kpis.response === null ? '—' : `${kpis.response}%`}</div>
              <Trend value={kpis.responseTrend} unit=" pts" />
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Resolution SLA</span>
                <CheckCircle2 className="w-4 h-4 text-green-600" />
              </div>
              <div className="text-2xl font-bold text-gray-900">
                {kpis.resolution === null ? '—' : `${kpis.resolution}%`}
              </div>
              <Trend value={kpis.resolutionTrend} unit=" pts" />
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">NPS Score</span>
                <Activity className="w-4 h-4 text-purple-600" />
              </div>
              <div className="text-2xl font-bold text-gray-900">{kpis.nps ?? '—'}</div>
              <Trend value={kpis.npsTrend} unit="" />
            </div>
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Avg Response Time</span>
                <Clock className="w-4 h-4 text-orange-600" />
              </div>
              <div className="text-2xl font-bold text-gray-900">
                {kpis.avgResponse === null ? '—' : `${Number(kpis.avgResponse ?? 0).toFixed(1)}h`}
              </div>
              <div className="text-xs text-gray-500 mt-1">Latest month with acknowledged requests</div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">SLA Performance Trend</h2>
                <p className="text-sm text-gray-500 mt-1">Share of requests that met the response and resolution SLA</p>
              </div>
              <BarChart3 className="w-5 h-5 text-gray-400" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="text-sm font-medium text-gray-700 mb-8">Response Time SLA Compliance</div>
                <Bars
                  data={sla.map((d) => ({ label: d.month, value: d.responseTimeSLA }))}
                  max={100}
                  color="bg-blue-500"
                  height={140}
                  format={(v) => `${v}%`}
                />
              </div>
              <div>
                <div className="text-sm font-medium text-gray-700 mb-8">Resolution Time SLA Compliance</div>
                <Bars
                  data={sla.map((d) => ({ label: d.month, value: d.resolutionTimeSLA }))}
                  max={100}
                  color="bg-green-500"
                  height={140}
                  format={(v) => `${v}%`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Contract Renewal Pipeline</h2>
                  <p className="text-sm text-gray-500 mt-1">Expiring in the next 60 days, renewals and lapses</p>
                </div>
                <Activity className="w-5 h-5 text-gray-400" />
              </div>
              {totalContracts === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">No contracts are due for renewal.</p>
              ) : (
                <div className="space-y-2">
                  {renewals.map((item) => {
                    const share = (item.count / totalContracts) * 100;
                    const c = RENEWAL_COLORS[item.status] ?? { bar: 'bg-gray-500', bg: 'bg-gray-50' };
                    return (
                      <div key={item.status} className={`p-4 rounded-lg ${c.bg}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-gray-900">{item.status}</span>
                          <span className="text-sm font-semibold text-gray-900">{item.count} contracts</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2 mb-2">
                          <div className={`h-2 rounded-full ${c.bar}`} style={{ width: `${share}%` }} />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-gray-600">{share.toFixed(1)}% of total</span>
                          <span className="text-xs font-medium text-gray-900">{formatCurrency(item.value)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Service Type Breakdown</h2>
                  <p className="text-sm text-gray-500 mt-1">Field jobs scheduled in the period, by type</p>
                </div>
                <PieChart className="w-5 h-5 text-gray-400" />
              </div>
              {totalJobs === 0 ? (
                <p className="text-sm text-gray-500 py-6 text-center">No field jobs in this period.</p>
              ) : (
                <>
                  <div className="flex items-center justify-center mb-3">
                    <div
                      className="relative w-48 h-48 rounded-full"
                      style={{
                        background: `conic-gradient(${types
                          .map((t, i) => {
                            const start = (types.slice(0, i).reduce((s, x) => s + (Number(x.count) || 0), 0) / totalJobs) * 360;
                            const end = start + (t.count / totalJobs) * 360;
                            return `${TYPE_HEX[i % TYPE_HEX.length]} ${start}deg ${end}deg`;
                          })
                          .join(', ')})`,
                      }}
                    >
                      <div className="absolute inset-8 bg-white rounded-full flex items-center justify-center">
                        <div className="text-center">
                          <div className="text-2xl font-bold text-gray-900">{totalJobs}</div>
                          <div className="text-xs text-gray-500">Total Jobs</div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {types.map((item, i) => (
                      <div key={item.type} className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-3 h-3 rounded-full ${TYPE_BG[i % TYPE_BG.length]}`} />
                          <span className="text-sm text-gray-700">{item.type}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-gray-900">
                            {item.count} ({item.percentage}%)
                          </span>
                          <span className="text-sm text-gray-600">{formatCurrency(item.revenue)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 pt-4 border-t border-gray-200 flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-700">Total job value</span>
                    <span className="text-lg font-bold text-gray-900">
                      {formatCurrency(types.reduce((s, t) => s + (Number(t.revenue) || 0), 0))}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Engineer Performance Leaderboard</h2>
                <p className="text-sm text-gray-500 mt-1">Jobs completed in the period, ratings and SLA compliance</p>
              </div>
              <Users className="w-5 h-5 text-gray-400" />
            </div>
            {engineers.length === 0 ? (
              <p className="text-sm text-gray-500 py-6 text-center">No engineer activity in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-y border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Rank</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Engineer</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Jobs Completed</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Avg Resolution Time</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Customer Rating</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">SLA Compliance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {engineers.map((e, index) => (
                      <tr key={e.engineerId} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-sm font-medium text-gray-600">{index + 1}</td>
                        <td className="px-4 py-3">
                          <div className="text-sm font-medium text-gray-900">{e.engineerName}</div>
                          <div className="text-xs text-gray-500">{e.engineerId}</div>
                        </td>
                        <td className="px-4 py-3 text-center text-sm font-semibold text-gray-900">{e.completedJobs}</td>
                        <td className="px-4 py-3 text-center text-sm text-gray-600">{Number(e.avgResolutionTime ?? 0).toFixed(1)}h</td>
                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-900">
                          {e.customerRating ? `${Number(e.customerRating ?? 0).toFixed(1)} ⭐` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          {e.slaCompliance === null ? (
                            <div className="text-center text-sm text-gray-400">—</div>
                          ) : (
                            <div className="flex items-center justify-center gap-2">
                              <div className="w-16 bg-gray-200 rounded-full h-2">
                                <div
                                  className={`h-2 rounded-full ${
                                    e.slaCompliance >= 95 ? 'bg-green-500' : e.slaCompliance >= 90 ? 'bg-yellow-500' : 'bg-red-500'
                                  }`}
                                  style={{ width: `${e.slaCompliance}%` }}
                                />
                              </div>
                              <span className="text-sm font-medium text-gray-900">{e.slaCompliance}%</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Customer Satisfaction Trends</h2>
                <p className="text-sm text-gray-500 mt-1">NPS answers, service ratings and the share of closed requests rated</p>
              </div>
              <Activity className="w-5 h-5 text-gray-400" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-8">Net Promoter Score (-100 to 100)</h3>
                <Bars
                  data={sat.map((d) => ({ label: d.month, value: d.npsScore === null ? null : d.npsScore + 100 }))}
                  max={200}
                  color="bg-purple-500"
                  height={160}
                  format={(v) => String(v - 100)}
                />
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-8">Customer Satisfaction (1 to 5)</h3>
                <Bars
                  data={sat.map((d) => ({ label: d.month, value: d.csatScore }))}
                  max={5}
                  color="bg-indigo-500"
                  height={160}
                  format={(v) => v.toFixed(2)}
                />
              </div>
              <div>
                <h3 className="text-sm font-medium text-gray-700 mb-8">Rating Response Rate</h3>
                <Bars
                  data={sat.map((d) => ({ label: d.month, value: d.responseRate }))}
                  max={100}
                  color="bg-teal-500"
                  height={160}
                  format={(v) => `${v}%`}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mt-6 pt-6 border-t border-gray-200">
              <div className="bg-purple-50 p-3 rounded-lg">
                <div className="text-sm text-gray-600 mb-1">Current NPS</div>
                <div className="text-2xl font-bold text-purple-600">{kpis.nps ?? '—'}</div>
              </div>
              <div className="bg-indigo-50 p-3 rounded-lg">
                <div className="text-sm text-gray-600 mb-1">Current CSAT</div>
                <div className="text-2xl font-bold text-indigo-600">
                  {kpis.csat === null ? '—' : `${Number(kpis.csat ?? 0).toFixed(1)} / 5.0`}
                </div>
              </div>
              <div className="bg-teal-50 p-3 rounded-lg">
                <div className="text-sm text-gray-600 mb-1">Response Rate</div>
                <div className="text-2xl font-bold text-teal-600">
                  {kpis.responseRate === null ? '—' : `${kpis.responseRate}%`}
                </div>
              </div>
            </div>
          </div>

          {error === null && renewals[0]?.count > 0 && (
            <div className="bg-orange-50 p-3 rounded-lg border border-orange-200 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-orange-600" />
              <span className="text-sm text-gray-700">
                {renewals[0].count} contract{renewals[0].count === 1 ? '' : 's'} worth {formatCurrency(renewals[0].value)}{' '}
                expire in the next 60 days.{' '}
                <Link href="/after-sales-service/service-contracts/expiring" className="text-blue-600 hover:underline">
                  Review contracts
                </Link>
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
