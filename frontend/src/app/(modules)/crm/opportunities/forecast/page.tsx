'use client';

import { DataGrid } from '@/components/data-grid';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import {
  TrendingUp,
  Banknote,
  Target,
  Award,
  AlertCircle,
  CheckCircle,
  ArrowUpRight,
} from 'lucide-react';
import { compactMoney } from '@/lib/currency';

interface ForecastPeriod {
  month: string;
  committed: number;
  bestCase: number;
  pipeline: number;
  closed: number;
  target: number;
  opportunities: number;
}

interface TeamMember {
  name: string;
  committed: number;
  bestCase: number;
  pipeline: number;
  quota: number;
  opportunities: number;
  winRate: number;
}

export default function SalesForecastPage() {
  const router = useRouter();
  const [selectedPeriod, setSelectedPeriod] = useState('quarter');
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const [allMonths, setAllMonths] = useState<ForecastPeriod[]>([]);
  const [teamForecast, setTeamForecast] = useState<TeamMember[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const data = await crmService.crmAnalytics.getForecast();
        if (!mounted) return;
        const byMonth = Array.isArray(data?.byMonth) ? data.byMonth : [];
        const mapped: ForecastPeriod[] = byMonth.map((m: any) => ({
          month: m?.month ?? '',
          committed: Number(m?.committed ?? 0),
          bestCase: Number(m?.bestCase ?? 0),
          pipeline: Number(m?.value ?? 0),
          closed: Number(m?.closed ?? 0),
          target: Number(m?.target ?? 0),
          opportunities: Number(m?.count ?? 0), currency: m?.currency,
        }));
        setError(null);
        setAllMonths(mapped);
        setTeamForecast((Array.isArray(data?.byOwner) ? data.byOwner : []).map((o: any) => ({
          name: o?.name ?? '',
          committed: Number(o?.committed ?? 0),
          bestCase: Number(o?.bestCase ?? 0),
          pipeline: Number(o?.value ?? 0),
          quota: Number(o?.target ?? 0),
          opportunities: Number(o?.count ?? 0),
          winRate: Number(o?.winRate ?? 0),
        })));
      } catch (e: any) {
        if (!mounted) return;
        setError(e?.message ?? 'Failed to load forecast data');
        setAllMonths([]);
        setTeamForecast([]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // This month and the months after it: one, three or twelve, by the chosen period.
  const today = new Date();
  const monthsShown = selectedPeriod === 'month' ? 1 : selectedPeriod === 'year' ? 12 : 3;
  const shownKeys = Array.from({ length: monthsShown }, (_, i) => {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const forecastData = allMonths.filter((m) => shownKeys.includes(m.month));

  // Totals of the months shown
  const quarterlyStats = {
    committed: forecastData.reduce((sum, period) => sum + (Number(period.committed) || 0), 0),
    bestCase: forecastData.reduce((sum, period) => sum + (Number(period.bestCase) || 0), 0),
    pipeline: forecastData.reduce((sum, period) => sum + (Number(period.pipeline) || 0), 0),
    closed: forecastData.reduce((sum, period) => sum + (Number(period.closed) || 0), 0),
    target: forecastData.reduce((sum, period) => sum + (Number(period.target) || 0), 0),
  };

  // Calculate team totals
  const teamStats = {
    totalCommitted: teamForecast.reduce((sum, member) => sum + (Number(member.committed) || 0), 0),
    totalBestCase: teamForecast.reduce((sum, member) => sum + (Number(member.bestCase) || 0), 0),
    totalPipeline: teamForecast.reduce((sum, member) => sum + (Number(member.pipeline) || 0), 0),
    totalQuota: teamForecast.reduce((sum, member) => sum + (Number(member.quota) || 0), 0),
    avgWinRate: teamForecast.length
      ? teamForecast.reduce((sum, member) => sum + (Number(member.winRate) || 0), 0) / (teamForecast.length || 1)
      : 0,
  };

  // Attainment calculations
  const committedAttainment = quarterlyStats.target ? (quarterlyStats.committed / quarterlyStats.target) * 100 : 0;
  const bestCaseAttainment = quarterlyStats.target ? (quarterlyStats.bestCase / quarterlyStats.target) * 100 : 0;
  const currentAttainment = quarterlyStats.target ? (quarterlyStats.closed / quarterlyStats.target) * 100 : 0;

  const getAttainmentColor = (attainment: number) => {
    if (attainment >= 100) return 'text-green-600';
    if (attainment >= 75) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getAttainmentBgColor = (attainment: number) => {
    if (attainment >= 100) return 'bg-green-500';
    if (attainment >= 75) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  return (
    <div className="p-3">
      {error && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>)}
      {/* Period Selector */}
      <div className="mb-2 bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center space-x-3">
          <span className="text-sm font-medium text-gray-700">Forecast Period:</span>
          <div className="flex space-x-2">
            {['month', 'quarter', 'year'].map((period) => (
              <button
                key={period}
                onClick={() => setSelectedPeriod(period)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                  selectedPeriod === period
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {period.charAt(0).toUpperCase() + period.slice(1)}
              </button>
            ))}
          </div>
          <span className="ml-auto text-sm text-gray-500" suppressHydrationWarning>
            Last updated: {new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">Committed</p>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">
            {compactMoney(Number(quarterlyStats.committed) || 0)}
          </p>
          <div className="mt-2 flex items-center">
            <div
              className={`text-sm font-semibold ${getAttainmentColor(committedAttainment)}`}
            >
              {committedAttainment.toFixed(0)}% of target
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">Best Case</p>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">
            {compactMoney(Number(quarterlyStats.bestCase) || 0)}
          </p>
          <div className="mt-2 flex items-center">
            <div className={`text-sm font-semibold ${getAttainmentColor(bestCaseAttainment)}`}>
              {bestCaseAttainment.toFixed(0)}% of target
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">Total Pipeline</p>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">
            {compactMoney(Number(quarterlyStats.pipeline) || 0)}
          </p>
          <div className="mt-2 text-sm text-gray-600">
            {(quarterlyStats.target ? (quarterlyStats.pipeline / quarterlyStats.target) * 100 : 0).toFixed(0)}% of target
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">Target</p>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">
            {compactMoney(Number(quarterlyStats.target) || 0)}
          </p>
          <div className="mt-2 text-sm text-gray-600">For the months shown</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-gray-600">Closed</p>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">
            {compactMoney(Number(quarterlyStats.closed) || 0)}
          </p>
          <div className="mt-2 flex items-center">
            <div className={`text-sm font-semibold ${getAttainmentColor(currentAttainment)}`}>
              {currentAttainment.toFixed(0)}% achieved
            </div>
          </div>
        </div>
      </div>

      {/* Forecast Confidence Indicator */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Against Target</h2>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Committed (75%+ prob)</span>
              <span className="text-sm font-semibold text-green-700">
                {compactMoney(Number(quarterlyStats.committed) || 0)}
              </span>
            </div>
            <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-3 bg-green-500 rounded-full"
                style={{
                  width: `${Math.min(quarterlyStats.target ? (quarterlyStats.committed / quarterlyStats.target) * 100 : 0, 100)}%`,
                }}
              ></div>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Best Case (40%+ prob)</span>
              <span className="text-sm font-semibold text-blue-700">
                {compactMoney(Number(quarterlyStats.bestCase) || 0)}
              </span>
            </div>
            <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-3 bg-blue-500 rounded-full"
                style={{
                  width: `${Math.min(quarterlyStats.target ? (quarterlyStats.bestCase / quarterlyStats.target) * 100 : 0, 100)}%`,
                }}
              ></div>
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Pipeline (All)</span>
              <span className="text-sm font-semibold text-purple-700">
                {compactMoney(Number(quarterlyStats.pipeline) || 0)}
              </span>
            </div>
            <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-3 bg-purple-500 rounded-full"
                style={{
                  width: `${Math.min(quarterlyStats.target ? (quarterlyStats.pipeline / quarterlyStats.target) * 100 : 0, 100)}%`,
                }}
              ></div>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Breakdown */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2 overflow-hidden">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Monthly Breakdown</h2>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>
                  Month
                </th>
                <th>
                  Target
                </th>
                <th>
                  Closed
                </th>
                <th>
                  Committed
                </th>
                <th>
                  Best Case
                </th>
                <th>
                  Pipeline
                </th>
                <th>
                  Opportunities
                </th>
                <th>
                  Attainment
                </th>
              </tr>
            </thead>
            <tbody>
              {forecastData.map((period, index) => {
                const attainment = period.target ? ((period.committed + period.closed) / period.target) * 100 : 0;
                return (
                  <tr key={index}>
                    <td className="font-semibold text-gray-900">{period.month}</td>
                    <td className="text-gray-700">{compactMoney(Number(period.target) || 0)}</td>
                    <td>
                      <span className="font-semibold text-green-700">
                        {compactMoney(Number(period.closed) || 0)}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-green-600">
                        {compactMoney(Number(period.committed) || 0)}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-blue-600">
                        {compactMoney(Number(period.bestCase) || 0)}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-purple-600">
                        {compactMoney(Number(period.pipeline) || 0)}
                      </span>
                    </td>
                    <td className="text-center">
                      <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-semibold">
                        {period.opportunities}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center space-x-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2 w-24">
                          <div
                            className={`h-2 rounded-full ${getAttainmentBgColor(attainment)}`}
                            style={{ width: `${Math.min(attainment, 100)}%` }}
                          ></div>
                        </div>
                        <span className={`font-semibold ${getAttainmentColor(attainment)}`}>
                          {attainment.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Team Forecast */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="p-3 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Team Forecast</h2>
            <p className="text-sm text-gray-600 mt-1">Individual rep performance and projections</p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-600">Team Avg Win Rate</p>
            <p className="text-xl font-semibold text-gray-900">{Number(teamStats.avgWinRate ?? 0).toFixed(0)}%</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>
                  Sales Rep
                </th>
                <th>
                  Quota
                </th>
                <th>
                  Committed
                </th>
                <th>
                  Best Case
                </th>
                <th>
                  Pipeline
                </th>
                <th>
                  Opportunities
                </th>
                <th>
                  Win Rate
                </th>
                <th>
                  Quota Attainment
                </th>
              </tr>
            </thead>
            <tbody>
              {teamForecast.map((member, index) => {
                const attainment = member.quota ? (member.committed / member.quota) * 100 : 0;
                return (
                  <tr key={index}>
                    <td>
                      <div className="flex items-center">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold mr-3 bg-primary-100 text-primary-800">
                          {(member.name ?? '').split(' ').map((n) => n[0]).join('')}
                        </div>
                        <span className="font-semibold text-gray-900">{member.name}</span>
                      </div>
                    </td>
                    <td className="text-gray-700">{compactMoney(Number(member.quota) || 0)}</td>
                    <td>
                      <span className="font-semibold text-green-600">
                        {compactMoney(Number(member.committed) || 0)}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-blue-600">
                        {compactMoney(Number(member.bestCase) || 0)}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-purple-600">
                        {compactMoney(Number(member.pipeline) || 0)}
                      </span>
                    </td>
                    <td className="text-center">
                      <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-semibold">
                        {member.opportunities}
                      </span>
                    </td>
                    <td>
                      <span className="font-semibold text-gray-900">{member.winRate}%</span>
                    </td>
                    <td>
                      <div className="flex items-center space-x-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2 w-24">
                          <div
                            className={`h-2 rounded-full ${getAttainmentBgColor(attainment)}`}
                            style={{ width: `${Math.min(attainment, 100)}%` }}
                          ></div>
                        </div>
                        <span className={`font-semibold ${getAttainmentColor(attainment)}`}>
                          {attainment.toFixed(0)}%
                        </span>
                        {attainment >= 100 ? (
                          <ArrowUpRight className="h-4 w-4 text-green-600" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-amber-600" />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
