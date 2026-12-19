'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, DollarSign, Users, Target, Activity, BarChart3, PieChart } from 'lucide-react';
import crmService from '@/services/crm.service';
import { money } from '@/components/ui/LiveTabShell';

interface MetricData {
  label: string;
  value: number;
  change: number;
  trend: 'up' | 'down';
}

interface ChartDataPoint {
  month: string;
  value: number;
}

interface LeadStatusBucket {
  status: string;
  count: number;
}

interface CRMAnalyticsOverview {
  totalLeads: number;
  openLeads: number;
  wonLeads: number;
  lostLeads: number;
  conversionRate: number;
  totalCustomers: number;
  activeCustomers: number;
  pipelineValue: number;
  wonValue: number;
  customerRevenue: number;
  leadsByStatus: LeadStatusBucket[];
  periodDays: number;
  newCustomers: number;
  leadsBySource: Array<{ source: string; count: number; won: number; share: number }>;
}

interface TeamMember {
  member: string;
  totalLeads: number;
  won: number;
  lost: number;
  open: number;
  winRate: number;
  pipelineValue: number;
  wonValue: number;
}

interface InteractionBreakdown {
  totalInteractions: number;
  followUpsRequiredCount: number;
  byType: Array<{ type: string; count: number }>;
}

interface CustomerSegment {
  segment: string;
  count: number;
  revenue: number;
}

const SOURCE_COLORS = ['bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-yellow-500', 'bg-pink-500', 'bg-teal-500', 'bg-gray-500'];

const PERIOD_LABEL: Record<string, string> = { week: 'last 7 days', month: 'last 30 days', quarter: 'last 91 days', year: 'last 365 days' };

const compact = (n: number) => money(n ?? 0);

// Cosmetic palette applied to lead-status buckets in the status chart.
const STATUS_COLORS = [
  'from-blue-500 to-blue-600',
  'from-purple-500 to-purple-600',
  'from-yellow-500 to-yellow-600',
  'from-orange-500 to-orange-600',
  'from-green-500 to-green-600',
  'from-teal-500 to-teal-600',
  'from-pink-500 to-pink-600',
];

export default function CRMAnalyticsPage() {
  const [timeRange, setTimeRange] = useState<'week' | 'month' | 'quarter' | 'year'>('month');
  const [analytics, setAnalytics] = useState<CRMAnalyticsOverview | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [interactions, setInteractions] = useState<InteractionBreakdown | null>(null);
  const [segments, setSegments] = useState<CustomerSegment[]>([]);

  useEffect(() => {
    let cancelled = false;

    const loadAnalytics = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [result, teamRes, interactionRes, customerRes] = await Promise.all([
          crmService.analyticsViews.getOverview(timeRange),
          crmService.analyticsViews.getTeam(timeRange),
          crmService.analyticsViews.getInteractionAnalysis(timeRange),
          crmService.analyticsViews.getCustomers(),
        ]);
        if (!cancelled) {
          setAnalytics(result as CRMAnalyticsOverview);
          setTeam(((teamRes?.members ?? []) as TeamMember[]).filter((m) => m.won > 0 || m.totalLeads > 0));
          setInteractions(interactionRes as InteractionBreakdown);
          setSegments((customerRes?.bySegment ?? []) as CustomerSegment[]);
        }
      } catch (err) {
        if (!cancelled) {
          setAnalytics(null);
          setLoadError('Failed to load CRM analytics. Please try again.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [timeRange]);

  // Derived lead-status data for the status chart, sourced from the backend.
  const leadsByStatus: LeadStatusBucket[] = analytics?.leadsByStatus ?? [];
  const maxStatusCount = Math.max(1, ...leadsByStatus.map((s) => s.count));

  const sources = analytics?.leadsBySource ?? [];
  const interactionTypes = (interactions?.byType ?? []).slice().sort((x, y) => y.count - x.count);
  const maxInteraction = Math.max(1, ...interactionTypes.map((t) => t.count));
  const topPerformers = team.slice(0, 5);

  return (
    <div className="w-full h-full px-3 py-2 ">
      {isLoading && (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <span>Loading analytics…</span>
        </div>
      )}
      {loadError && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </div>
      )}
      <div className="mb-8">
        <div className="flex gap-2 mb-3">
          {(['week', 'month', 'quarter', 'year'] as const).map((range) => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                timeRange === range
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {range.charAt(0).toUpperCase() + range.slice(1)}
            </button>
          ))}
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-8">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-600">Customer Revenue</span>
              <DollarSign className="w-5 h-5 text-green-600" />
            </div>
            <div className="text-3xl font-bold text-gray-900 mb-2">
              {compact(analytics?.customerRevenue ?? 0)}
            </div>
            <div className="flex items-center gap-1 text-sm text-gray-500">
              <span>Won value: {compact(analytics?.wonValue ?? 0)}</span>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-600">Total Customers</span>
              <Users className="w-5 h-5 text-blue-600" />
            </div>
            <div className="text-3xl font-bold text-gray-900 mb-2">
              {(analytics?.totalCustomers ?? 0).toLocaleString()}
            </div>
            <div className="flex items-center gap-1 text-sm text-gray-500">
              <span>{(analytics?.activeCustomers ?? 0).toLocaleString()} active · +{(analytics?.newCustomers ?? 0).toLocaleString()} in the {PERIOD_LABEL[timeRange]}</span>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-600">Won Leads</span>
              <Target className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-3xl font-bold text-gray-900 mb-2">
              {(analytics?.wonLeads ?? 0).toLocaleString()}
            </div>
            <div className="flex items-center gap-1 text-sm text-gray-500">
              <span>{(analytics?.totalLeads ?? 0).toLocaleString()} leads created in the {PERIOD_LABEL[timeRange]}</span>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-600">Conversion Rate</span>
              <Activity className="w-5 h-5 text-orange-600" />
            </div>
            <div className="text-3xl font-bold text-gray-900 mb-2">
              {(analytics?.conversionRate ?? 0).toFixed(1)}%
            </div>
            <div className="flex items-center gap-1 text-sm text-gray-500">
              <span>{(analytics?.openLeads ?? 0).toLocaleString()} open · {(analytics?.lostLeads ?? 0).toLocaleString()} lost</span>
            </div>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-8">
          {/* Pipeline Value Summary */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <BarChart3 className="w-5 h-5" />
                Pipeline &amp; Revenue
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 bg-gradient-to-br from-blue-50 to-white rounded-lg border border-blue-100">
                <div className="text-xs text-gray-600 mb-1">Open Pipeline Value</div>
                <div className="text-2xl font-bold text-gray-900">
                  {compact(analytics?.pipelineValue ?? 0)}
                </div>
              </div>
              <div className="p-4 bg-gradient-to-br from-green-50 to-white rounded-lg border border-green-100">
                <div className="text-xs text-gray-600 mb-1">Won Value</div>
                <div className="text-2xl font-bold text-gray-900">
                  {compact(analytics?.wonValue ?? 0)}
                </div>
              </div>
              <div className="p-4 bg-gradient-to-br from-purple-50 to-white rounded-lg border border-purple-100">
                <div className="text-xs text-gray-600 mb-1">Customer Revenue</div>
                <div className="text-2xl font-bold text-gray-900">
                  {compact(analytics?.customerRevenue ?? 0)}
                </div>
              </div>
            </div>
          </div>

          {/* Leads by Status */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Target className="w-5 h-5" />
              Leads by Status
            </h2>
            <div className="space-y-2">
              {leadsByStatus.length === 0 ? (
                <p className="text-sm text-gray-500">No lead data available.</p>
              ) : (
                leadsByStatus.map((bucket, index) => (
                  <div key={bucket.status ?? index}>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="font-medium text-gray-900">{bucket.status}</span>
                      <span className="text-gray-600">{bucket.count} leads</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                      <div
                        className={`bg-gradient-to-r ${STATUS_COLORS[index % STATUS_COLORS.length]} h-full rounded-full`}
                        style={{ width: `${(bucket.count / maxStatusCount) * 100}%` }}
                      ></div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Customer Acquisition & Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-8">
          {/* Customer Acquisition Sources */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <PieChart className="w-5 h-5" />
              Lead Sources
            </h2>
            <p className="text-xs text-gray-500 mb-3">Leads created in the {PERIOD_LABEL[timeRange]}, by source.</p>
            <div className="space-y-2">
              {sources.length === 0 && <p className="text-sm text-gray-500">No leads in this period.</p>}
              {sources.map((source, index) => (
                <div key={source.source}>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="font-medium text-gray-900">{source.source}</span>
                    <span className="text-gray-600">{source.count} ({source.share}%) · {source.won} won</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                    <div
                      className={`${SOURCE_COLORS[index % SOURCE_COLORS.length]} h-full rounded-full`}
                      style={{ width: `${source.share}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Activity Metrics */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Activity className="w-5 h-5" />
              Customer Interactions
            </h2>
            <p className="text-xs text-gray-500 mb-3">
              {(interactions?.totalInteractions ?? 0).toLocaleString()} logged in the {PERIOD_LABEL[timeRange]} ·{' '}
              {(interactions?.followUpsRequiredCount ?? 0).toLocaleString()} need follow-up
            </p>
            <div className="space-y-2">
              {interactionTypes.length === 0 && <p className="text-sm text-gray-500">No interactions logged in this period.</p>}
              {interactionTypes.map((metric) => (
                <div key={metric.type}>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="font-medium text-gray-900 capitalize">{metric.type}</span>
                    <span className="font-semibold text-gray-700">{metric.count}</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${(metric.count / maxInteraction) * 100}%` }}></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Performers & Customer Segments */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Top Performers */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              Top Performers
            </h2>
            <div className="space-y-2">
              {topPerformers.length === 0 && <p className="text-sm text-gray-500">No assigned leads in this period.</p>}
              {topPerformers.map((performer, index) => (
                <div key={performer.member} className="flex items-center justify-between p-3 bg-gradient-to-r from-gray-50 to-white rounded-lg border border-gray-100">
                  <div className="flex items-center gap-2">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${
                      index === 0 ? 'bg-yellow-500' :
                      index === 1 ? 'bg-gray-400' :
                      index === 2 ? 'bg-orange-400' : 'bg-blue-500'
                    }`}>
                      #{index + 1}
                    </div>
                    <div>
                      <div className="font-semibold text-gray-900">{performer.member}</div>
                      <div className="text-sm text-gray-600">{performer.won} won · {performer.open} open of {performer.totalLeads} leads</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-gray-900">{compact(performer.wonValue)}</div>
                    <div className="text-sm text-green-600">{performer.winRate}% win rate</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Customer Segments */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Users className="w-5 h-5" />
              Customer Segments
            </h2>
            <div className="space-y-2">
              {segments.length === 0 && <p className="text-sm text-gray-500">No customers yet.</p>}
              {segments.map((segment) => (
                <div key={segment.segment} className="p-4 bg-gradient-to-r from-blue-50 to-white rounded-lg border border-blue-100">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900">{segment.segment}</h3>
                      <p className="text-sm text-gray-600">{segment.count} customers</p>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-gray-900">{compact(segment.revenue)}</div>
                      <div className="text-xs text-gray-600">lifetime value</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-blue-100">
                    <span className="text-sm text-gray-600">Avg per customer</span>
                    <span className="font-semibold text-gray-900">{compact(segment.count ? segment.revenue / segment.count : 0)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
