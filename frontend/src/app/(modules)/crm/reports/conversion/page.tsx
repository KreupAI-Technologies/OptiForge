'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { TrendingUp, Target, Users, ArrowUpRight, ArrowDownRight, Calendar, Download, AlertCircle, Trophy } from 'lucide-react';
import { crmService, type ConversionReport } from '@/services/crm.service';
import { useAuth } from '@/context/AuthContext';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';

const PERIODS = [
  { days: 7, label: 'Last 7 Days' },
  { days: 30, label: 'Last 30 Days' },
  { days: 90, label: 'Last 90 Days' },
  { days: 365, label: 'Last 12 Months' },
];

function Change({ value, unit, invert }: { value: number | null; unit: string; invert?: boolean }) {
  if (value === null || value === 0) return <span className="text-sm text-gray-500">no change</span>;
  const good = invert ? value < 0 : value > 0;
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`text-sm flex items-center ${good ? 'text-green-600' : 'text-red-600'}`}>
      <Icon className="h-3 w-3" />
      {value > 0 ? '+' : ''}
      {value}
      {unit} vs previous period
    </span>
  );
}

export default function ConversionReportsPage() {
  const { user } = useAuth();
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<ConversionReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [recipients, setRecipients] = useState('');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduled, setScheduled] = useState<string | null>(null);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    setError(null);
    try {
      setStats(await crmService.analyticsViews.getConversion(d));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load conversion data');
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(days);
  }, [days, load]);

  const periodLabel = PERIODS.find((p) => p.days === days)?.label ?? `Last ${days} days`;

  const exportReport = () => {
    if (!stats) return;
    const rows: Record<string, string | number>[] = [
      { section: 'Summary', item: 'Total leads', leads: stats.totalLeads, won: stats.wonLeads, rate: stats.conversionRate },
      { section: 'Summary', item: 'Previous period', leads: stats.previous.totalLeads, won: stats.previous.wonLeads, rate: stats.previous.conversionRate },
      { section: 'Summary', item: 'Win rate (won / closed)', leads: stats.wonLeads + stats.lostLeads, won: stats.wonLeads, rate: stats.winRate },
      { section: 'Summary', item: 'Avg days to won', leads: '', won: '', rate: stats.avgDaysToWon ?? '' },
      ...stats.byStatus.map((s) => ({ section: 'Funnel', item: s.status, leads: s.count, won: '', rate: s.percentage })),
      ...stats.bySource.map((s) => ({ section: 'Source', item: s.source, leads: s.totalLeads, won: s.wonLeads, rate: s.conversionRate })),
      ...stats.weekly.map((w) => ({ section: 'Week', item: w.weekStart, leads: w.totalLeads, won: w.wonLeads, rate: w.conversionRate })),
    ];
    exportToCsv(`lead-conversion-${days}d-${new Date().toISOString().slice(0, 10)}`, rows, [
      { key: 'section', label: 'Section' },
      { key: 'item', label: 'Item' },
      { key: 'leads', label: 'Leads' },
      { key: 'won', label: 'Won' },
      { key: 'rate', label: 'Rate / value (%)' },
    ]);
  };

  const openSchedule = () => {
    setRecipients(user?.email ?? '');
    setScheduleError(null);
    setScheduleOpen(true);
  };

  const scheduleWeekly = async () => {
    const list = recipients
      .split(/[,;\s]+/)
      .map((r) => r.trim())
      .filter(Boolean);
    if (!list.length) return setScheduleError('Add at least one recipient email.');
    setScheduleBusy(true);
    setScheduleError(null);
    try {
      await crmService.savedReports.create({
        name: 'Weekly lead conversion',
        description: 'Leads created in the last 7 days by status, with their estimated value',
        category: 'sales',
        reportType: 'table',
        module: 'leads',
        definition: JSON.stringify({
          dataSource: 'leads',
          metrics: ['count', 'sum:estimatedValue'],
          dimensions: ['status'],
          filters: [],
          dateRange: 'last_7_days',
          dateField: 'createdAt',
          status: 'active',
        }),
        schedule: 'weekly',
        recipients: list,
        createdBy: user?.fullName ?? null,
      });
      setScheduleOpen(false);
      setScheduled(list.join(', '));
    } catch (e) {
      setScheduleError(e instanceof Error ? e.message : 'Could not schedule the report');
    } finally {
      setScheduleBusy(false);
    }
  };

  const barColors = ['bg-blue-500', 'bg-indigo-500', 'bg-purple-500', 'bg-violet-500', 'bg-fuchsia-500', 'bg-emerald-500', 'bg-red-400'];

  return (
    <div className="w-full h-full px-4 py-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Conversion Reports</h1>
          <p className="text-gray-500">Leads created in the period and how far they got</p>
        </div>
        <div className="flex gap-2">
          <label className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium">
            <Calendar className="h-4 w-4" />
            <select aria-label="Period" value={days} onChange={(e) => setDays(Number(e.target.value))} className="bg-transparent outline-none">
              {PERIODS.map((p) => (
                <option key={p.days} value={p.days}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={exportReport}
            disabled={!stats}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Export Report
          </button>
        </div>
      </div>

      {scheduled && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
          Weekly lead conversion report scheduled for {scheduled}. Manage it under{' '}
          <Link href="/crm/analytics/custom" className="underline">
            Custom reports
          </Link>
          .
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}
      {loading && (
        <div className="flex items-center justify-center min-h-[200px]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      )}

      {!loading && stats && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">Overall Conversion</span>
                <div className="p-2 bg-green-50 rounded-lg text-green-600">
                  <Target className="h-5 w-5" />
                </div>
              </div>
              <div className="text-2xl font-bold">{Number(stats.conversionRate ?? 0).toFixed(1)}%</div>
              <Change value={stats.change.conversionRate} unit=" pts" />
            </div>

            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">Total Leads</span>
                <div className="p-2 bg-blue-50 rounded-lg text-blue-600">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              <div className="text-2xl font-bold">{stats.totalLeads}</div>
              <Change value={stats.change.totalLeads} unit="" />
            </div>

            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">Avg. Time to Won</span>
                <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
                  <TrendingUp className="h-5 w-5" />
                </div>
              </div>
              <div className="text-2xl font-bold">{stats.avgDaysToWon === null ? '—' : `${stats.avgDaysToWon}d`}</div>
              {stats.avgDaysToWon === null ? (
                <span className="text-sm text-gray-500">No won leads in period</span>
              ) : (
                <Change value={stats.change.avgDaysToWon} unit="d" invert />
              )}
            </div>

            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-500">Win Rate (closed leads)</span>
                <div className="p-2 bg-yellow-50 rounded-lg text-yellow-600">
                  <Trophy className="h-5 w-5" />
                </div>
              </div>
              <div className="text-2xl font-bold">{Number(stats.winRate ?? 0).toFixed(1)}%</div>
              <span className="text-sm text-gray-500">
                {stats.wonLeads} won · {stats.lostLeads} lost
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                <h3 className="font-bold text-gray-900">Funnel Breakdown · {periodLabel}</h3>
                <button type="button" onClick={() => setShowAnalysis((v) => !v)} className="text-sm text-blue-600 hover:text-blue-700 font-medium">
                  {showAnalysis ? 'Hide Analysis' : 'View Analysis'}
                </button>
              </div>
              <div className="p-6">
                {(stats.byStatus ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">No leads were created in this period.</p>
                ) : (
                  <div className="space-y-6">
                    {(stats.byStatus ?? []).map((item, idx) => (
                      <div key={item.status} className="space-y-2">
                        <div className="flex justify-between text-sm font-medium">
                          <span className="capitalize">{item.status}</span>
                          <span>
                            {item.count} leads ({Number(item.percentage ?? 0).toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${barColors[idx % barColors.length]}`} style={{ width: `${item.percentage}%` }}></div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {showAnalysis && (
                  <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-semibold text-gray-900 mb-2">By lead source</h4>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-gray-500">
                            <th className="py-1">Source</th>
                            <th className="py-1 text-right">Leads</th>
                            <th className="py-1 text-right">Won</th>
                            <th className="py-1 text-right">Conv.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(stats.bySource ?? []).map((s) => (
                            <tr key={s.source} className="border-t border-gray-100">
                              <td className="py-1">{s.source}</td>
                              <td className="py-1 text-right">{s.totalLeads}</td>
                              <td className="py-1 text-right">{s.wonLeads}</td>
                              <td className="py-1 text-right">{Number(s.conversionRate ?? 0).toFixed(1)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div>
                      <h4 className="font-semibold text-gray-900 mb-2">Last 8 weeks (by week created)</h4>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-gray-500">
                            <th className="py-1">Week of</th>
                            <th className="py-1 text-right">Leads</th>
                            <th className="py-1 text-right">Won</th>
                            <th className="py-1 text-right">Conv.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(stats.weekly ?? []).map((w) => (
                            <tr key={w.weekStart} className="border-t border-gray-100">
                              <td className="py-1">{w.weekStart}</td>
                              <td className="py-1 text-right">{w.totalLeads}</td>
                              <td className="py-1 text-right">{w.wonLeads}</td>
                              <td className="py-1 text-right">{Number(w.conversionRate ?? 0).toFixed(1)}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h3 className="font-bold text-gray-900 mb-4">Conversion by Period</h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="text-sm text-gray-600">This Week</span>
                  <span className="text-sm font-bold text-green-600">{stats.weekly[0]?.conversionRate.toFixed(1) ?? '0.0'}%</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="text-sm text-gray-600">Last Week</span>
                  <span className="text-sm font-bold text-gray-900">{stats.weekly[1]?.conversionRate.toFixed(1) ?? '0.0'}%</span>
                </div>
                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="text-sm text-gray-600">8-week average</span>
                  <span className="text-sm font-bold text-blue-600">{Number(stats.weeklyAverageConversion ?? 0).toFixed(1)}%</span>
                </div>
              </div>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={openSchedule}
                  className="w-full py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors"
                >
                  Schedule Weekly Report
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {scheduleOpen && (
        <Shell
          title="Schedule weekly conversion report"
          subtitle="Every week the leads created in the last 7 days, by status, are emailed as CSV"
          onClose={() => setScheduleOpen(false)}
          onSubmit={scheduleWeekly}
          submitLabel="Schedule"
          busy={scheduleBusy}
          error={scheduleError}
        >
          <label className="block text-sm">
            <span className="block font-medium text-gray-700 mb-1">Recipients (comma separated emails)</span>
            <textarea
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              rows={2}
              value={recipients}
              onChange={(e) => setRecipients(e.target.value)}
            />
          </label>
        </Shell>
      )}
    </div>
  );
}
