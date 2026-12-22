'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Activity, ArrowDownRight, ArrowUpRight, Award, BarChart3, Calendar, DollarSign, Percent, Target, Users } from 'lucide-react';
import { crmService, type SalesDashboard, type SalesDashboardMetric } from '@/services/crm.service';

type Range = SalesDashboard['range'];
type TrendMetric = 'revenue' | 'deals' | 'newLeads';

const inr = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(n || 0);

const BAND_COLOURS = ['bg-blue-500', 'bg-purple-500', 'bg-yellow-500', 'bg-orange-500', 'bg-green-500'];

function Change({ m, lowerIsBetter = false }: { m: SalesDashboardMetric; lowerIsBetter?: boolean }) {
  if (m.change === null) return <div className="text-xs text-gray-400">No previous-period data</div>;
  const good = lowerIsBetter ? m.change <= 0 : m.change >= 0;
  return (
    <div className={`flex items-center gap-1 text-sm ${good ? 'text-green-600' : 'text-red-600'}`}>
      {m.change >= 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
      <span>{Math.abs(m.change)}% vs previous</span>
    </div>
  );
}

function Tile({ label, icon, value, children }: { label: string; icon: React.ReactNode; value: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-gray-600">{label}</span>
        {icon}
      </div>
      <div className="text-2xl font-bold text-gray-900 mb-2">{value}</div>
      {children}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}

export default function SalesAnalyticsPage() {
  const [timeRange, setTimeRange] = useState<Range>('month');
  const [selectedMetric, setSelectedMetric] = useState<TrendMetric>('revenue');
  const [data, setData] = useState<SalesDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    crmService.salesAnalytics
      .getDashboard(timeRange)
      .then((d) => active && setData(d))
      .catch((e: any) => active && setError(e?.message ?? 'Failed to load sales analytics'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [timeRange]);

  const trendValue = (row: SalesDashboard['monthly'][number]) => row[selectedMetric];
  const maxTrend = Math.max(1, ...(data?.monthly ?? []).map(trendValue));
  const quotaPct = data?.quota.attainment;

  return (
    <div className="w-full h-full px-3 py-2">
      {error && <div className="mb-3 bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">{error}</div>}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {(['week', 'month', 'quarter', 'year'] as const).map((range) => (
          <button
            key={range}
            onClick={() => setTimeRange(range)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              timeRange === range ? 'bg-blue-600 text-white' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}
          >
            {range.charAt(0).toUpperCase() + range.slice(1)}
          </button>
        ))}
        {data && <span className="text-sm text-gray-600 ml-2">{data.period.label}, compared with the previous {timeRange}</span>}
        {loading && <span className="text-sm text-gray-400 ml-2">Loading…</span>}
      </div>

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-2 mb-6">
            <Tile label="Revenue won" icon={<DollarSign className="w-5 h-5 text-green-600" />} value={inr(data.metrics.revenue.value)}>
              <Change m={data.metrics.revenue} />
            </Tile>
            <Tile label="Deals won" icon={<Target className="w-5 h-5 text-blue-600" />} value={data.metrics.deals.value}>
              <Change m={data.metrics.deals} />
            </Tile>
            <Tile label="Avg deal size" icon={<DollarSign className="w-5 h-5 text-purple-600" />} value={inr(data.metrics.avgDealSize.value)}>
              <Change m={data.metrics.avgDealSize} />
            </Tile>
            <Tile label="Win rate" icon={<Award className="w-5 h-5 text-yellow-600" />} value={`${data.metrics.winRate.value}%`}>
              <Change m={data.metrics.winRate} />
            </Tile>
            <Tile label="Sales cycle" icon={<Calendar className="w-5 h-5 text-orange-600" />} value={`${data.metrics.salesCycle.value}d`}>
              <Change m={data.metrics.salesCycle} lowerIsBetter />
            </Tile>
            <Tile
              label="Against team quota"
              icon={<Percent className="w-5 h-5 text-teal-600" />}
              value={quotaPct === null ? '—' : `${quotaPct}%`}
            >
              <div className="text-xs text-gray-500">
                {data.quota.total ? `Quota ${inr(data.quota.total)}` : (
                  <>
                    No quotas set. <Link className="text-blue-600 underline" href="/crm/settings/teams">Set them on the team</Link>
                  </>
                )}
              </div>
            </Tile>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-6">
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5" />
                  Last 12 months
                </h2>
                <div className="flex gap-2">
                  {(['revenue', 'deals', 'newLeads'] as const).map((metric) => (
                    <button
                      key={metric}
                      onClick={() => setSelectedMetric(metric)}
                      className={`px-3 py-1 rounded text-xs font-medium ${selectedMetric === metric ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600'}`}
                    >
                      {metric === 'revenue' ? 'Revenue' : metric === 'deals' ? 'Deals won' : 'New leads'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                {(data.monthly ?? []).map((row) => {
                  const v = trendValue(row);
                  return (
                    <div key={`${row.year}-${row.month}`} className="flex items-center gap-3">
                      <span className="text-xs font-medium text-gray-600 w-16">
                        {row.month} {String(row.year).slice(2)}
                      </span>
                      <div className="flex-1 bg-gray-100 rounded-full h-6 relative overflow-hidden">
                        <div className="bg-gradient-to-r from-blue-500 to-purple-500 h-full rounded-full" style={{ width: `${(v / maxTrend) * 100}%` }} />
                        <span className="absolute inset-y-0 right-2 flex items-center text-xs font-semibold text-gray-700">
                          {selectedMetric === 'revenue' ? inr(v) : v}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Target className="w-5 h-5" />
                Deal size ({data.metrics.deals.value} deals won)
              </h2>
              <div className="space-y-2">
                {(data.dealSizes ?? []).map((band, i) => (
                  <div key={band.range}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-900">{band.range}</span>
                      <span className="text-gray-600">
                        {band.count} deals ({band.percentage}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                      <div className={`${BAND_COLOURS[i % BAND_COLOURS.length]} h-full rounded-full`} style={{ width: `${band.percentage}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Users className="w-5 h-5" />
              Sales team ({data.period.label})
            </h2>
            {(data.team ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">
                No salespeople yet. Add them under <Link className="text-blue-600 underline" href="/crm/settings/teams">sales teams</Link>; leads count for
                a person when their Assigned To is that person.
              </p>
            ) : (
              <div className="space-y-2">
                {(data.team ?? []).map((rep) => (
                  <div key={rep.id} className="p-3 rounded-lg border border-gray-100 bg-gray-50">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold bg-blue-600">{initials(rep.name)}</div>
                        <div>
                          <div className="font-semibold text-gray-900">{rep.name}</div>
                          <div className="text-xs text-gray-600">
                            {rep.dealsWon} deals won{!rep.inMaster && ' · not on a sales team'}
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-gray-900">{inr(rep.revenue)}</div>
                        <div className="text-xs text-gray-600">{rep.quotaAttainment === null ? 'No quota' : `${rep.quotaAttainment}% of quota`}</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
                      <div className="bg-white rounded p-2"><div className="text-xs text-gray-500">Quota</div>{rep.quota ? inr(rep.quota) : '—'}</div>
                      <div className="bg-white rounded p-2"><div className="text-xs text-gray-500">Avg deal</div>{inr(rep.avgDealSize)}</div>
                      <div className="bg-white rounded p-2"><div className="text-xs text-gray-500">Win rate</div>{rep.winRate}%</div>
                      <div className="bg-white rounded p-2"><div className="text-xs text-gray-500">Open deals</div>{rep.openDeals}</div>
                      <div className="bg-white rounded p-2"><div className="text-xs text-gray-500">Pipeline</div>{inr(rep.pipelineValue)}</div>
                    </div>
                    {rep.quotaAttainment !== null && (
                      <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                        <div
                          className={`h-2 rounded-full ${rep.quotaAttainment >= 100 ? 'bg-green-500' : rep.quotaAttainment >= 90 ? 'bg-blue-500' : 'bg-orange-500'}`}
                          style={{ width: `${Math.min(rep.quotaAttainment, 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-1 flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Revenue by product interest
            </h2>
            <p className="text-xs text-gray-500 mb-3">A deal interested in several products splits its value evenly between them.</p>
            {(data.productMix ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No deals won in this period.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                {(data.productMix ?? []).map((p) => (
                  <div key={p.product} className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                    <h3 className="font-semibold text-gray-900 mb-1">{p.product}</h3>
                    <div className="text-xl font-bold text-blue-900">{inr(p.revenue)}</div>
                    <div className="text-xs text-gray-600">
                      {p.deals} deals · avg {inr(p.avgDeal)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
