'use client';

import { useState, useEffect } from 'react';
import { Users, TrendingUp, Clock, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { HrTalentService, type SuccessionBenchRow } from '@/services/hr-talent.service';

const CRITICALITY_LABEL: Record<string, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  unspecified: 'Criticality not set',
};

const BANDS = [
  { key: 'ready_now', label: 'Ready Now', text: 'text-green-700', bar: 'bg-green-500' },
  { key: '1_year', label: '1 Year', text: 'text-blue-700', bar: 'bg-blue-500' },
  { key: '2_3_years', label: '2-3 Years', text: 'text-purple-700', bar: 'bg-purple-500' },
  { key: '3_5_years', label: '3-5 Years', text: 'text-gray-700', bar: 'bg-gray-500' },
] as const;

export default function Page() {
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedDepth, setSelectedDepth] = useState<string>('all');

  const [rows, setRows] = useState<SuccessionBenchRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await HrTalentService.getSuccessionBenchStrength();
        if (!cancelled) setRows(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!cancelled) { setRows([]); setLoadError(err instanceof Error ? err.message : 'Failed to load data'); }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredData = rows.filter(item => {
    const matchesLevel = selectedLevel === 'all' || item.criticality === selectedLevel;
    const matchesDepth = selectedDepth === 'all' || item.benchDepth === selectedDepth;
    return matchesLevel && matchesDepth;
  });

  const getDepthColor = (depth: string) => {
    switch (depth) {
      case 'strong': return 'bg-green-100 text-green-700 border-green-300';
      case 'adequate': return 'bg-teal-100 text-teal-700 border-teal-300';
      case 'weak': return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      case 'critical': return 'bg-red-100 text-red-700 border-red-300';
      default: return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  const strongBench = rows.filter(b => b.benchDepth === 'strong').length;
  const adequateBench = rows.filter(b => b.benchDepth === 'adequate').length;
  const weakBench = rows.filter(b => b.benchDepth === 'weak').length;
  const criticalBench = rows.filter(b => b.benchDepth === 'critical').length;
  const retirementRisks = rows.filter(b => b.retirementRisk).length;

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Bench Strength
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          Per <Link href="/hr/succession/plans/tracking" className="text-teal-700 hover:underline">succession plan</Link>: strong = 2+ successors ready within a year, adequate = 1, weak = successors only further out, critical = none.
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

      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Strong</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{strongBench}</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Adequate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{adequateBench}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Weak</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{weakBench}</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Critical</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{criticalBench}</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-600">Retirement Risk</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{retirementRisks}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Criticality</label>
            <select value={selectedLevel} onChange={(e) => setSelectedLevel(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Criticalities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
              <option value="unspecified">Not set</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Filter by Bench Depth</label>
            <select value={selectedDepth} onChange={(e) => setSelectedDepth(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Depths</option>
              <option value="strong">Strong</option>
              <option value="adequate">Adequate</option>
              <option value="weak">Weak</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredData.map((item, idx) => (
          <div key={item.id ?? idx} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <div className="flex items-center gap-3 mb-1">
                  <h3 className="text-sm font-semibold text-gray-900">{item.position}</h3>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded border-2 ${getDepthColor(item.benchDepth)}`}>
                    {(item.benchDepth ?? '').toUpperCase()}
                  </span>
                  {item.retirementRisk && (
                    <span className="px-1.5 py-0.5 text-xs font-semibold rounded border-2 bg-orange-100 text-orange-700 border-orange-300">
                      RETIREMENT RISK
                    </span>
                  )}
                </div>
                <p className="text-sm text-gray-600">{[item.department, item.currentHolder, CRITICALITY_LABEL[item.criticality] ?? item.criticality].filter(Boolean).join(' • ')}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-600">Total Successors</p>
                <p className="text-xl font-semibold text-gray-900">{item.totalSuccessors}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
              {BANDS.map((b) => (
                <div key={b.key} className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 font-medium mb-1 capitalize">{b.label}</p>
                  <p className={`text-xl font-semibold ${b.text}`}>{item.successors[b.key] ?? 0}</p>
                </div>
              ))}
            </div>

            <div>
              <p className="text-xs text-gray-600 mb-2">Successor Readiness Timeline</p>
              <div className="flex items-center gap-1">
                {item.totalSuccessors > 0 ? (
                  <>
                    {BANDS.map((b) => (item.successors[b.key] ?? 0) > 0 && (
                      <div key={b.key} className={`${b.bar} h-3 rounded`} style={{ width: `${((item.successors[b.key] ?? 0) / item.totalSuccessors) * 100}%` }} title={`${item.successors[b.key]} ${(b.label ?? '').toLowerCase()}`}></div>
                    ))}
                  </>
                ) : (
                  <div className="bg-red-500 h-3 rounded flex-1"></div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
