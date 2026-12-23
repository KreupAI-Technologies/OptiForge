'use client';

import { DataGrid } from '@/components/data-grid';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { Target, Users, AlertCircle, CheckCircle, TrendingUp } from 'lucide-react';
import Link from 'next/link';
import { HrTalentService, type SuccessionCoverageRow } from '@/services/hr-talent.service';

export default function Page() {
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');

  const [rows, setRows] = useState<SuccessionCoverageRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await HrTalentService.getSuccessionCoverage();
        if (!cancelled) setRows(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) { setRows([]); setLoadError(err instanceof Error ? err.message : 'Failed to load data'); }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredData = selectedDepartment === 'all'
    ? rows
    : rows.filter(d => d.department === selectedDepartment);

  const getCoverageColor = (ratio: number) => {
    if (ratio >= 90) return 'text-green-600';
    if (ratio >= 75) return 'text-teal-600';
    if (ratio >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getCoverageBgColor = (ratio: number) => {
    if (ratio >= 90) return 'bg-green-500';
    if (ratio >= 75) return 'bg-teal-500';
    if (ratio >= 50) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  const totalPositions = rows.reduce((sum, d) => sum + (Number(d.totalPositions) || 0), 0);
  const totalCritical = rows.reduce((sum, d) => sum + (Number(d.criticalPositions) || 0), 0);
  const totalCovered = rows.reduce((sum, d) => sum + (Number(d.coveredPositions) || 0), 0);
  const totalUncovered = rows.reduce((sum, d) => sum + (Number(d.uncoveredPositions) || 0), 0);
  const overallCoverage = totalPositions ? percentOf(totalCovered, totalPositions) : 0;
  const totalSuccessors = rows.reduce((sum, d) => sum + (Number(d.totalSuccessors) || 0), 0);
  const avgSuccessors = (totalPositions ? totalSuccessors / totalPositions : 0).toFixed(1);
  const totalReadyNow = rows.reduce((sum, d) => sum + (Number(d.readyNow) || 0), 0);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Succession Coverage
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Computed from your <Link href="/hr/succession/plans/tracking" className="text-teal-700 hover:underline">succession plans</Link>: a position is covered when it names at least one successor.
        </p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading…
        </div>
      )}
      {!isLoading && !loadError && rows.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-700">
          No succession plans yet.{' '}
          <Link href="/hr/succession/plans/create" className="font-medium text-teal-700 hover:underline">Create a succession plan</Link>.
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Planned Positions</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalPositions}</p>
              <p className="text-xs text-gray-600 mt-1">{totalCritical} high or critical</p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Covered</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalCovered}</p>
              <p className="text-xs text-gray-600 mt-1">{overallCoverage}% coverage</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Uncovered</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalUncovered}</p>
              <p className="text-xs text-gray-600 mt-1">Need attention</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Ready Now</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalReadyNow}</p>
              <p className="text-xs text-gray-600 mt-1">Successors ready now</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Overall Coverage</h3>
          <div className="flex items-center justify-center mb-2">
            <div className="relative">
              <svg className="-rotate-90 w-32 h-32">
                <circle cx="64" cy="64" r="56" stroke="#E5E7EB" strokeWidth="12" fill="none" />
                <circle
                  cx="64"
                  cy="64"
                  r="56"
                  stroke="#14B8A6"
                  strokeWidth="12"
                  fill="none"
                  strokeDasharray={`${(overallCoverage / 100) * 352} 352`}
                  strokeLinecap="round"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-xl font-semibold text-teal-600">{overallCoverage}%</p>
                  <p className="text-xs text-gray-600">Coverage</p>
                </div>
              </div>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Avg. Successors/Position:</span>
              <span className="font-semibold text-gray-900">{avgSuccessors}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Total Positions:</span>
              <span className="font-semibold text-gray-900">{totalPositions}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Covered:</span>
              <span className="font-semibold text-green-600">{totalCovered}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-600">Gaps:</span>
              <span className="font-semibold text-red-600">{totalUncovered}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Coverage by Department</h3>
          <div className="space-y-2">
            {rows.map((dept, idx) => (
              <div key={idx}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-gray-700">{dept.department}</span>
                  <span className={`text-sm font-semibold ${getCoverageColor(dept.coverageRatio)}`}>{dept.coverageRatio}%</span>
                </div>
                <div className="bg-gray-200 rounded-full h-2">
                  <div className={`${getCoverageBgColor(dept.coverageRatio)} rounded-full h-2`} style={{ width: `${dept.coverageRatio}%` }}></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Department</label>
        <select value={selectedDepartment} onChange={(e) => setSelectedDepartment(e.target.value)} className="h-8 w-full md:w-96 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All Departments</option>
          {rows.map(dept => (
            <option key={dept.department} value={dept.department}>{dept.department}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Detailed Coverage Analysis</h3>
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr className="border-b-2">
                <th>Department</th>
                <th className="text-center">Total Positions</th>
                <th className="text-center">High/Critical</th>
                <th className="text-center">Covered</th>
                <th className="text-center">Gaps</th>
                <th className="text-center">Coverage %</th>
                <th className="text-center">Avg. Successors</th>
                <th className="text-center">Successors Ready Now</th>
                <th className="text-center">Successors Developing</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((dept, idx) => (
                <tr key={idx}>
                  <td className="font-semibold text-gray-900">{dept.department}</td>
                  <td className="text-center text-gray-700">{dept.totalPositions}</td>
                  <td className="text-center text-gray-700">{dept.criticalPositions}</td>
                  <td className="text-center font-semibold text-green-600">{dept.coveredPositions}</td>
                  <td className="text-center font-semibold text-red-600">{dept.uncoveredPositions}</td>
                  <td className={`py-3 px-4 text-center font-semibold ${getCoverageColor(dept.coverageRatio)}`}>{dept.coverageRatio}%</td>
                  <td className="text-center text-gray-700">{Number(dept.avgSuccessorsPerPosition ?? 0).toFixed(1)}</td>
                  <td className="text-center font-semibold text-teal-600">{dept.readyNow}</td>
                  <td className="text-center font-semibold text-blue-600">{dept.inDevelopment}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
