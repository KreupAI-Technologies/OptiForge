'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, TrendingUp, TrendingDown, BarChart3, Activity, Clock, Target } from 'lucide-react';
import { productionMesService, rollupOee, monthKey, monthLabel, equipmentKey, OeeRecord } from '@/services/production/production-mes.service';
import { exportToCsv } from '@/lib/export';

interface OEEMetrics {
  period: string;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  plannedProductionTime: number;
  actualRunTime: number;
  downtime: number;
  idealCycleTime: number;
  totalPieces: number;
  goodPieces: number;
  defectPieces: number;
}

interface EquipmentOEE {
  equipment: string;
  location: string;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  trend: 'improving' | 'stable' | 'declining';
  target: number;
}

export default function OEEAnalyticsPage() {
  const router = useRouter();
  const [selectedPeriod, setSelectedPeriod] = useState<string>('current-month');

  // OEE records rolled up per month and per machine (production/oee-records)
  const [records, setRecords] = useState<OeeRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const rows = await productionMesService.listOeeRecords();
        if (!cancelled) setRecords(rows);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setRecords([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const toHours = (minutes: number) => Math.round((minutes / 60) * 10) / 10;

  // Newest month first
  const oeeMetrics: OEEMetrics[] = useMemo(
    () =>
      rollupOee(records, monthKey)
        .sort((a, b) => (b.key ?? '').localeCompare(a.key ?? ''))
        .map((g) => ({
          period: monthLabel(g.key),
          availability: g.availability,
          performance: g.performance,
          quality: g.quality,
          oee: g.oee,
          plannedProductionTime: toHours(g.plannedTime),
          actualRunTime: toHours(g.operatingTime),
          downtime: toHours(g.downtime),
          idealCycleTime: g.idealCycleTime,
          totalPieces: g.totalCount,
          goodPieces: g.goodCount,
          defectPieces: g.rejectCount,
        })),
    [records],
  );

  const OEE_TARGET = 85;
  const equipmentOEE: EquipmentOEE[] = useMemo(() => {
    const locations = new Map(records.map((r) => [equipmentKey(r), r.workCenterName || '—']));
    return rollupOee(records, equipmentKey)
      .sort((a, b) => a.oee - b.oee)
      .map((g) => ({
        equipment: g.label,
        location: locations.get(g.key) || '—',
        availability: g.availability,
        performance: g.performance,
        quality: g.quality,
        oee: g.oee,
        trend: g.trend,
        target: OEE_TARGET,
      }));
  }, [records]);

  const handleExport = () =>
    exportToCsv(`oee-report-${new Date().toISOString().slice(0, 10)}`, [
      ...oeeMetrics.map((m) => ({ scope: 'month', name: m.period, ...m })),
      ...equipmentOEE.map((e) => ({ scope: 'equipment', name: e.equipment, ...e })),
    ]);

  const emptyOee: OEEMetrics = {
    period: '',
    availability: 0,
    performance: 0,
    quality: 0,
    oee: 0,
    plannedProductionTime: 0,
    actualRunTime: 0,
    downtime: 0,
    idealCycleTime: 0,
    totalPieces: 0,
    goodPieces: 0,
    defectPieces: 0,
  };
  const currentMetrics = oeeMetrics[0] ?? emptyOee;
  const previousMetrics = oeeMetrics[1] ?? emptyOee;

  const getTrendColor = (trend: string) => {
    switch (trend) {
      case 'improving': return 'text-green-700 bg-green-100';
      case 'stable': return 'text-blue-700 bg-blue-100';
      case 'declining': return 'text-red-700 bg-red-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving': return <TrendingUp className="w-4 h-4" />;
      case 'declining': return <TrendingDown className="w-4 h-4" />;
      default: return <BarChart3 className="w-4 h-4" />;
    }
  };

  const getOEEColor = (oee: number, target: number) => {
    if (oee >= target) return 'text-green-600';
    if (oee >= target * 0.9) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getMetricColor = (value: number) => {
    if (value >= 95) return 'text-green-600';
    if (value >= 85) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      {isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">OEE Analytics</h1>
            <p className="text-sm text-gray-500 mt-1">Overall Equipment Effectiveness analysis</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExport} disabled={!records.length} className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-2 disabled:opacity-60">
            <Download className="w-4 h-4" />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-5 h-5 text-gray-400" />
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="current-month">Current Month (Oct 2025)</option>
            <option value="last-month">Last Month (Sep 2025)</option>
            <option value="last-quarter">Last Quarter (Jul-Sep 2025)</option>
            <option value="ytd">Year to Date (2025)</option>
          </select>
        </div>
      </div>

      {/* OEE Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-xl p-3 border border-purple-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-purple-600">OEE</p>
              <p className="text-3xl font-bold text-purple-900 mt-1">{currentMetrics.oee}%</p>
              <p className="text-xs text-purple-600 mt-1">
                {currentMetrics.oee > previousMetrics.oee ? '↑' : '↓'}
                {Math.abs(currentMetrics.oee - previousMetrics.oee).toFixed(1)}% vs last month
              </p>
            </div>
            <div className="p-3 bg-purple-200 rounded-lg">
              <Target className="w-6 h-6 text-purple-700" />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-xl p-3 border border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Availability</p>
              <p className="text-3xl font-bold text-green-900 mt-1">{currentMetrics.availability}%</p>
              <p className="text-xs text-green-600 mt-1">{currentMetrics.downtime}h downtime</p>
            </div>
            <div className="p-3 bg-green-200 rounded-lg">
              <Activity className="w-6 h-6 text-green-700" />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-3 border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Performance</p>
              <p className="text-3xl font-bold text-blue-900 mt-1">{currentMetrics.performance}%</p>
              <p className="text-xs text-blue-600 mt-1">{currentMetrics.totalPieces} units produced</p>
            </div>
            <div className="p-3 bg-blue-200 rounded-lg">
              <BarChart3 className="w-6 h-6 text-blue-700" />
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-xl p-3 border border-orange-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-orange-600">Quality</p>
              <p className="text-3xl font-bold text-orange-900 mt-1">{currentMetrics.quality}%</p>
              <p className="text-xs text-orange-600 mt-1">{currentMetrics.defectPieces} defects</p>
            </div>
            <div className="p-3 bg-orange-200 rounded-lg">
              <TrendingUp className="w-6 h-6 text-orange-700" />
            </div>
          </div>
        </div>
      </div>

      {/* OEE Formula Breakdown */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <h3 className="text-lg font-bold text-gray-900 mb-2">OEE Calculation Breakdown</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="p-4 bg-green-50 border-2 border-green-200 rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <Activity className="w-5 h-5 text-green-600" />
              <h4 className="text-md font-bold text-green-900">Availability</h4>
            </div>
            <p className="text-3xl font-bold text-green-600 mb-2">{currentMetrics.availability}%</p>
            <div className="text-sm text-gray-700 space-y-1">
              <p>= Actual Run Time / Planned Production Time</p>
              <p>= {currentMetrics.actualRunTime}h / {currentMetrics.plannedProductionTime}h</p>
              <p className="text-xs text-gray-500 mt-2">Downtime: {currentMetrics.downtime}h</p>
            </div>
          </div>

          <div className="p-4 bg-blue-50 border-2 border-blue-200 rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="w-5 h-5 text-blue-600" />
              <h4 className="text-md font-bold text-blue-900">Performance</h4>
            </div>
            <p className="text-3xl font-bold text-blue-600 mb-2">{currentMetrics.performance}%</p>
            <div className="text-sm text-gray-700 space-y-1">
              <p>= (Ideal Cycle Time × Total Pieces) / Run Time</p>
              <p>= ({currentMetrics.idealCycleTime}m × {currentMetrics.totalPieces}) / {currentMetrics.actualRunTime}h</p>
              <p className="text-xs text-gray-500 mt-2">Ideal: {(currentMetrics.idealCycleTime * currentMetrics.totalPieces / 60).toFixed(0)}h</p>
            </div>
          </div>

          <div className="p-4 bg-orange-50 border-2 border-orange-200 rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-5 h-5 text-orange-600" />
              <h4 className="text-md font-bold text-orange-900">Quality</h4>
            </div>
            <p className="text-3xl font-bold text-orange-600 mb-2">{currentMetrics.quality}%</p>
            <div className="text-sm text-gray-700 space-y-1">
              <p>= Good Pieces / Total Pieces</p>
              <p>= {currentMetrics.goodPieces} / {currentMetrics.totalPieces}</p>
              <p className="text-xs text-gray-500 mt-2">Defects: {currentMetrics.defectPieces} units</p>
            </div>
          </div>
        </div>
        <div className="mt-6 p-3 bg-purple-50 border-2 border-purple-200 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-md font-bold text-purple-900 mb-1">Overall Equipment Effectiveness (OEE)</h4>
              <p className="text-sm text-gray-700">= Availability × Performance × Quality</p>
              <p className="text-sm text-gray-700">= {currentMetrics.availability}% × {currentMetrics.performance}% × {currentMetrics.quality}%</p>
            </div>
            <div className="text-right">
              <p className="text-4xl font-bold text-purple-600">{currentMetrics.oee}%</p>
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Trend */}
      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <h3 className="text-lg font-bold text-gray-900 mb-2">Monthly OEE Trend</h3>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Period</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Availability</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Performance</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Quality</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">OEE</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total Pieces</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Good Pieces</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Downtime</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {oeeMetrics.map((metric, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{metric.period}</td>
                  <td className="px-4 py-3 text-sm text-right">
                    <span className={`font-bold ${getMetricColor(metric.availability)}`}>{metric.availability}%</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-right">
                    <span className={`font-bold ${getMetricColor(metric.performance)}`}>{metric.performance}%</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-right">
                    <span className={`font-bold ${getMetricColor(metric.quality)}`}>{metric.quality}%</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-right">
                    <span className="text-lg font-bold text-purple-600">{metric.oee}%</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-900 text-right">{(metric.totalPieces ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-sm text-green-600 text-right">{(metric.goodPieces ?? 0).toLocaleString()}</td>
                  <td className="px-4 py-3 text-sm text-red-600 text-right">{metric.downtime}h</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Equipment-wise OEE */}
      <div className="bg-white rounded-xl border border-gray-200 p-3">
        <h3 className="text-lg font-bold text-gray-900 mb-2">Equipment-wise OEE Performance</h3>
        <div className="space-y-3">
          {!isLoading && !equipmentOEE.length && <p className="text-sm text-gray-600">No OEE records yet.</p>}
          {equipmentOEE.map((eq, idx) => (
            <div key={idx} className="p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-gray-900">{eq.equipment}</h4>
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getTrendColor(eq.trend)}`}>
                    {getTrendIcon(eq.trend)}
                    {eq.trend}
                  </span>
                </div>
                <div className="text-right">
                  <p className={`text-2xl font-bold ${getOEEColor(eq.oee, eq.target)}`}>{eq.oee}%</p>
                  <p className="text-xs text-gray-500">Target: {eq.target}%</p>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
                <div>
                  <p className="text-xs text-gray-500">Location</p>
                  <p className="text-sm font-semibold text-gray-900">{eq.location}</p>
                </div>
                <div>
                  <p className="text-xs text-green-600">Availability</p>
                  <p className={`text-sm font-bold ${getMetricColor(eq.availability)}`}>{eq.availability}%</p>
                </div>
                <div>
                  <p className="text-xs text-blue-600">Performance</p>
                  <p className={`text-sm font-bold ${getMetricColor(eq.performance)}`}>{eq.performance}%</p>
                </div>
                <div>
                  <p className="text-xs text-orange-600">Quality</p>
                  <p className={`text-sm font-bold ${getMetricColor(eq.quality)}`}>{eq.quality}%</p>
                </div>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div
                  className={`h-3 rounded-full ${eq.oee >= eq.target ? 'bg-green-500' : eq.oee >= eq.target * 0.9 ? 'bg-yellow-500' : 'bg-red-500'}`}
                  style={{ width: `${eq.oee}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
