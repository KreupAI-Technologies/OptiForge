'use client';

import { DataGrid } from '@/components/data-grid';
import { percentOf } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { TrendingUp, Users, Target, Award, BarChart3, AlertCircle } from 'lucide-react';
import { HrTalentService, type SuccessionAnalytics } from '@/services/hr-talent.service';

const EMPTY: SuccessionAnalytics = {
  overview: {
    totalCriticalPositions: 0,
    positionsWithSuccessors: 0,
    coverageRate: 0,
    readyNowPositions: 0,
    totalSuccessors: 0,
    avgReadinessScore: null,
    highPotentialTalent: 0,
    activeDevelopmentPlans: 0,
    atRisk: 0,
  },
  byDepartment: [],
  readinessDistribution: [],
  riskLevels: [],
  pipeline: [],
};

const CRITICALITY_LABEL: Record<string, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  unspecified: 'Not set',
};

export default function Page() {
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');
  const [analyticsData, setAnalyticsData] = useState<SuccessionAnalytics>(EMPTY);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    HrTalentService.getSuccessionAnalytics()
      .then((a) => { if (!cancelled) setAnalyticsData({ ...EMPTY, ...a, overview: { ...EMPTY.overview, ...a.overview } }); })
      .catch((err) => { if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load analytics'); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const filteredData = useMemo(() => {
    if (selectedDepartment === 'all') return analyticsData.byDepartment;
    return (analyticsData.byDepartment ?? []).filter(d => d.department === selectedDepartment);
  }, [selectedDepartment, analyticsData]);

  const getCoverageColor = (coverage: number) => {
    if (coverage >= 90) return 'text-green-600';
    if (coverage >= 75) return 'text-teal-600';
    if (coverage >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getReadinessColor = (score: number) => {
    if (score >= 85) return 'text-green-600';
    if (score >= 75) return 'text-teal-600';
    if (score >= 65) return 'text-blue-600';
    return 'text-yellow-600';
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Talent Analytics
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Computed from your <Link href="/hr/succession/plans/tracking" className="text-teal-700 hover:underline">succession plans</Link>.
          A position&apos;s readiness is its nearest successor&apos;s; risk follows from that (no successor = critical risk).
        </p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}
      {!isLoading && !loadError && analyticsData.overview.totalCriticalPositions === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          No succession plans yet.{' '}
          <Link href="/hr/succession/plans/create" className="font-medium text-teal-700 hover:underline">Create a succession plan</Link>{' '}
          to see coverage, readiness and risk here.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Critical Positions</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{analyticsData.overview.totalCriticalPositions}</p>
              <p className="text-xs text-gray-600 mt-1">{analyticsData.overview.positionsWithSuccessors} with successors</p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Coverage Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{analyticsData.overview.coverageRate}%</p>
              <p className="text-xs text-gray-600 mt-1">Succession coverage</p>
            </div>
            <BarChart3 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">High Potential</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{analyticsData.overview.highPotentialTalent}</p>
              <p className="text-xs text-gray-600 mt-1">Identified talents</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Ready Now</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{analyticsData.overview.readyNowPositions}</p>
              <p className="text-xs text-gray-600 mt-1">
                Positions with a ready-now successor
                {analyticsData.overview.avgReadinessScore !== null && ` · avg. score ${analyticsData.overview.avgReadinessScore}`}
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Dev. Plans</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{analyticsData.overview.activeDevelopmentPlans}</p>
              <p className="text-xs text-gray-600 mt-1">Plans with development needs</p>
            </div>
            <Award className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">At Risk</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{analyticsData.overview.atRisk}</p>
              <p className="text-xs text-gray-600 mt-1">High/Critical risk</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Department</label>
        <select value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)} className="h-8 w-full md:w-96 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All Departments</option>
          {(analyticsData.byDepartment ?? []).map(dept => (
            <option key={dept.department} value={dept.department}>{dept.department}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Coverage by Department</h3>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr className="border-b-2">
                <th>Department</th>
                <th className="text-center">Critical Positions</th>
                <th className="text-center">Covered</th>
                <th className="text-center">Coverage %</th>
                <th className="text-center">Ready Now</th>
                <th className="text-center">Avg. Score</th>
                <th className="text-center">High Potential</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.length === 0 && (
                <tr><td colSpan={7} className="text-center text-gray-500">No departments with succession plans.</td></tr>
              )}
              {filteredData.map((dept, idx) => (
                <tr key={idx}>
                  <td className="font-semibold text-gray-900">{dept.department}</td>
                  <td className="text-center text-gray-700">{dept.critical}</td>
                  <td className="text-center text-gray-700">{dept.covered}</td>
                  <td className={`py-3 px-4 text-center font-semibold ${getCoverageColor(dept.coverage)}`}>{dept.coverage}%</td>
                  <td className="text-center font-semibold text-green-700">{dept.readyNow}</td>
                  <td className={`py-3 px-4 text-center font-semibold ${dept.avgReadiness === null ? 'text-gray-400' : getReadinessColor(dept.avgReadiness)}`}>{dept.avgReadiness ?? '—'}</td>
                  <td className="text-center text-gray-700">{dept.highPotential}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Readiness Distribution</h3>
          <div className="space-y-2">
            {(analyticsData.readinessDistribution ?? []).map((item, idx) => (
              <div key={idx}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-gray-700">{item.level}</span>
                  <span className="text-sm font-semibold text-teal-600">{item.count} ({item.percentage}%)</span>
                </div>
                <div className="bg-gray-200 rounded-full h-2">
                  <div className="bg-teal-500 rounded-full h-2" style={{ width: `${item.percentage}%` }}></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Risk Levels</h3>
          <div className="space-y-2">
            {(analyticsData.riskLevels ?? []).map((item, idx) => {
              const colors = ['bg-red-500', 'bg-orange-500', 'bg-yellow-500', 'bg-green-500'];
              return (
                <div key={idx}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-gray-700">{item.risk}</span>
                    <span className="text-sm font-semibold text-gray-900">{item.count} ({item.percentage}%)</span>
                  </div>
                  <div className="bg-gray-200 rounded-full h-2">
                    <div className={`${colors[idx]} rounded-full h-2`} style={{ width: `${item.percentage}%` }}></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Pipeline by Position Criticality</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          {(analyticsData.pipeline ?? []).map((data) => {
            const ready = data.total > 0 ? percentOf(data.readyNow, data.total) : 0;
            return (
              <div key={data.criticality} className="border border-gray-200 rounded-lg p-3">
                <h4 className="text-sm font-semibold text-gray-900 mb-2 capitalize">{CRITICALITY_LABEL[data.criticality] ?? data.criticality}</h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Positions:</span>
                    <span className="text-sm font-semibold text-gray-900">{data.total}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">With successors:</span>
                    <span className="text-sm font-semibold text-teal-700">{data.covered}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">Ready Now:</span>
                    <span className="text-sm font-semibold text-green-600">{data.readyNow}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">In Development:</span>
                    <span className="text-sm font-semibold text-blue-600">{data.inDevelopment}</span>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-gray-600">Ready now</span>
                      <span className="text-xs font-semibold text-teal-600">{data.total > 0 ? `${ready}%` : '—'}</span>
                    </div>
                    <div className="bg-gray-200 rounded-full h-2">
                      <div className="bg-teal-500 rounded-full h-2" style={{ width: `${ready}%` }}></div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
