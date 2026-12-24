'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, BarChart3, TrendingUp, TrendingDown, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { exportToCsv } from '@/lib/export';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import {
  EquipmentAnalysisModal, CategoryTrendModal, PeriodComparisonModal,
  EquipmentAnalysisData, CategoryTrendData, PeriodComparisonData
} from '@/components/production/downtime/DowntimeAnalysisModals';
import { ExportAnalysisReportModal, ExportAnalysisConfig } from '@/components/production/downtime/DowntimeExportModals';

interface DowntimeAnalytics {
  period: string;
  totalDowntime: number;
  breakdownHours: number;
  maintenanceHours: number;
  changeoverHours: number;
  otherHours: number;
  avgMTBF: number;
  avgMTTR: number;
  availability: number;
}

interface EquipmentDowntime {
  equipment: string;
  totalDowntime: number;
  breakdownCount: number;
  avgDowntimePerEvent: number;
  mtbf: number;
  mttr: number;
  trend: 'improving' | 'stable' | 'worsening';
}

interface CategoryBreakdown {
  category: string;
  count: number;
  totalHours: number;
  percentage: number;
  avgDuration: number;
  trend: 'increasing' | 'stable' | 'decreasing';
}

export default function DowntimeAnalysisPage() {
  const router = useRouter();
  const [selectedPeriod, setSelectedPeriod] = useState('');

  // Modal states
  const [isEquipmentAnalysisOpen, setIsEquipmentAnalysisOpen] = useState(false);
  const [isCategoryTrendOpen, setIsCategoryTrendOpen] = useState(false);
  const [isPeriodComparisonOpen, setIsPeriodComparisonOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedEquipmentData, setSelectedEquipmentData] = useState<EquipmentAnalysisData | null>(null);
  const [selectedCategoryData, setSelectedCategoryData] = useState<CategoryTrendData | null>(null);

  // Raw downtime records loaded from the NestJS backend
  // (production/downtime-records). All analytics below are derived from these.
  const [records, setRecords] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const raw = (await ProductionOrphanService.getDowntimeRecords()) as any[];
        if (!cancelled) setRecords(Array.isArray(raw) ? raw : []);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setRecords([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  // ---- Helpers derived from the raw record shape ----
  const durationOf = (r: any): number => {
    const n = Number(r?.durationMinutes);
    return Number.isFinite(n) ? n : 0;
  };
  const isResolved = (r: any): boolean =>
    !!(r?.endTime || r?.resolvedBy || String(r?.status).toLowerCase() === 'resolved');
  const round1 = (n: number) => Math.round(n * 10) / 10;

  // Map raw category -> display label used across this page.
  const categoryLabel = (c: any): string => {
    const key = String(c ?? '').toLowerCase();
    const map: Record<string, string> = {
      breakdown: 'Breakdown',
      setup: 'Setup',
      changeover: 'Changeover',
      maintenance: 'Maintenance',
      material_shortage: 'Material Shortage',
      quality_issue: 'Quality Issue',
      operator_unavailable: 'No Operator',
      other: 'Other',
    };
    return map[key] ?? (c ? String(c) : 'Other');
  };

  // Equipment-wise downtime, grouped by machine (falls back to work center).
  const equipmentDowntime: EquipmentDowntime[] = useMemo(() => {
    const groups = new Map<string, { totalMinutes: number; count: number; resolvedMinutes: number; resolvedCount: number }>();
    for (const r of records) {
      const key = String(r?.machineName ?? r?.workCenterName ?? 'Unknown');
      const g = groups.get(key) ?? { totalMinutes: 0, count: 0, resolvedMinutes: 0, resolvedCount: 0 };
      const dur = durationOf(r);
      g.totalMinutes += dur;
      g.count += 1;
      if (isResolved(r)) { g.resolvedMinutes += dur; g.resolvedCount += 1; }
      groups.set(key, g);
    }
    return Array.from(groups.entries())
      .map(([equipment, g]) => ({
        equipment,
        totalDowntime: round1(g.totalMinutes / 60),
        breakdownCount: g.count,
        avgDowntimePerEvent: g.count > 0 ? round1(g.totalMinutes / g.count / 60) : 0,
        // MTBF/MTTR need operating time; MTTR approximated from resolved events, MTBF not derivable.
        mtbf: 0,
        mttr: g.resolvedCount > 0 ? round1(g.resolvedMinutes / g.resolvedCount / 60) : 0,
        trend: 'stable' as const,
      }))
      .sort((a, b) => b.totalDowntime - a.totalDowntime);
  }, [records]);

  // Category breakdown grouped by the record's `category` field.
  const categoryBreakdown: CategoryBreakdown[] = useMemo(() => {
    const totalMinutesAll = records.reduce((s, r) => s + durationOf(r), 0);
    const groups = new Map<string, { count: number; totalMinutes: number }>();
    for (const r of records) {
      const label = categoryLabel(r?.category);
      const g = groups.get(label) ?? { count: 0, totalMinutes: 0 };
      g.count += 1;
      g.totalMinutes += durationOf(r);
      groups.set(label, g);
    }
    return Array.from(groups.entries())
      .map(([category, g]) => ({
        category,
        count: g.count,
        totalHours: round1(g.totalMinutes / 60),
        percentage: totalMinutesAll > 0 ? round1((g.totalMinutes / totalMinutesAll) * 100) : 0,
        avgDuration: g.count > 0 ? Math.round(g.totalMinutes / g.count) : 0,
        trend: 'stable' as const,
      }))
      .sort((a, b) => b.totalHours - a.totalHours);
  }, [records]);

  // Monthly analytics grouped by the month of startTime.
  const monthlyAnalytics: DowntimeAnalytics[] = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const groups = new Map<string, {
      period: string; sortKey: number; totalMinutes: number;
      breakdownMinutes: number; maintenanceMinutes: number; changeoverMinutes: number;
      resolvedMinutes: number; resolvedCount: number;
    }>();
    for (const r of records) {
      const t = r?.startTime ? new Date(r.startTime) : null;
      if (!t || Number.isNaN(t.getTime())) continue;
      const y = t.getFullYear();
      const m = t.getMonth();
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const g = groups.get(key) ?? {
        period: `${monthNames[m]} ${y}`, sortKey: y * 12 + m, totalMinutes: 0,
        breakdownMinutes: 0, maintenanceMinutes: 0, changeoverMinutes: 0,
        resolvedMinutes: 0, resolvedCount: 0,
      };
      const dur = durationOf(r);
      g.totalMinutes += dur;
      const cat = String(r?.category ?? '').toLowerCase();
      if (cat === 'breakdown') g.breakdownMinutes += dur;
      else if (cat === 'maintenance') g.maintenanceMinutes += dur;
      else if (cat === 'changeover' || cat === 'setup') g.changeoverMinutes += dur;
      if (isResolved(r)) { g.resolvedMinutes += dur; g.resolvedCount += 1; }
      groups.set(key, g);
    }
    return Array.from(groups.values())
      .sort((a, b) => b.sortKey - a.sortKey) // most recent first
      .map(g => {
        const otherMinutes = Math.max(0, g.totalMinutes - g.breakdownMinutes - g.maintenanceMinutes - g.changeoverMinutes);
        return {
          period: g.period,
          totalDowntime: round1(g.totalMinutes / 60),
          breakdownHours: round1(g.breakdownMinutes / 60),
          maintenanceHours: round1(g.maintenanceMinutes / 60),
          changeoverHours: round1(g.changeoverMinutes / 60),
          otherHours: round1(otherMinutes / 60),
          // MTBF/availability need total operating time (not in records) -> 0.
          avgMTBF: 0,
          avgMTTR: g.resolvedCount > 0 ? round1(g.resolvedMinutes / g.resolvedCount / 60) : 0,
          availability: 0,
        };
      });
  }, [records]);

  const emptyPeriod: DowntimeAnalytics = {
    period: '—', totalDowntime: 0, breakdownHours: 0, maintenanceHours: 0,
    changeoverHours: 0, otherHours: 0, avgMTBF: 0, avgMTTR: 0, availability: 0,
  };
  const currentPeriod = monthlyAnalytics.find((m) => m.period === selectedPeriod) ?? monthlyAnalytics[0] ?? emptyPeriod;

  const getTrendColor = (trend: string) => {
    switch (trend) {
      case 'improving':
      case 'decreasing':
        return 'text-green-700 bg-green-100';
      case 'stable':
        return 'text-blue-700 bg-blue-100';
      case 'worsening':
      case 'increasing':
        return 'text-red-700 bg-red-100';
      default:
        return 'text-gray-700 bg-gray-100';
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'improving':
      case 'decreasing':
        return <TrendingDown className="w-4 h-4" />;
      case 'worsening':
      case 'increasing':
        return <TrendingUp className="w-4 h-4" />;
      default:
        return <BarChart3 className="w-4 h-4" />;
    }
  };

  // Modal handlers
  const handleEquipmentClick = (equipment: any) => {
    // Convert to EquipmentAnalysisData format
    const equipmentData: EquipmentAnalysisData = {
      equipmentId: equipment.equipment,
      equipmentName: equipment.equipment,
      type: '',
      period: currentPeriod.period,
      metrics: {
        totalDowntime: equipment.totalDowntime,
        eventCount: equipment.breakdownCount,
        mtbf: equipment.mtbf,
        mttr: equipment.mttr,
        trend: equipment.trend,
        targetMTBF: 168, // 1 week
        targetMTTR: 4
      },
      events: [],
      categoryBreakdown: [],
      costImpact: {
        total: 0,
        average: 0,
        trend: 0
      },
      recommendations: equipment.trend === 'worsening' ? [
        'Schedule preventive maintenance',
        'Investigate recurring failure patterns',
        'Review operator training'
      ] : [], currency: equipment.currency
    };
    setSelectedEquipmentData(equipmentData);
    setIsEquipmentAnalysisOpen(true);
  };

  const handleCategoryClick = (category: any) => {
    // Convert to CategoryTrendData format
    const categoryData: CategoryTrendData = {
      category: category.category,
      totalEvents: category.count,
      totalHours: category.totalHours,
      avgDuration: category.avgDuration,
      totalCost: 0,
      trendStatus: category.trend,
      monthlyTrends: [],
      topEquipment: [], currency: category.currency
    };
    setSelectedCategoryData(categoryData);
    setIsCategoryTrendOpen(true);
  };

  const handleComparePeriods = () => {
    setIsPeriodComparisonOpen(true);
  };

  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handleExportSubmit = async (_config: ExportAnalysisConfig): Promise<void> => {
    exportToCsv('downtime-analysis', equipmentDowntime as unknown as Record<string, unknown>[]);
    setIsExportOpen(false);
  };


  // Two periods from the downtime records: last calendar month against this one until other dates are picked
  const [comparedPeriods, setComparedPeriods] = useState(() => {
    const now = new Date();
    const day = (y: number, m: number, d: number) => format(new Date(y, m, d), 'yyyy-MM-dd');
    const [y, m] = [now.getFullYear(), now.getMonth()];
    return {
      period1: { start: day(y, m - 1, 1), end: day(y, m, 0) },
      period2: { start: day(y, m, 1), end: day(y, m + 1, 0) },
    };
  });
  const periodComparison: PeriodComparisonData = useMemo(() => {
    const { period1, period2 } = comparedPeriods;
    const startOfDay = (date: string, plusDays = 0) => {
      const d = new Date(`${date}T00:00:00`);
      d.setDate(d.getDate() + plusDays);
      return d;
    };
    const machines = Math.max(1, new Set(records.map((r) => String(r?.machineName ?? r?.workCenterName ?? 'Unknown'))).size);
    const metricsFor = (from: Date, to: Date) => {
      const rows = records.filter((r) => {
        const t = new Date(r?.startTime ?? r?.createdAt).getTime();
        return t >= from.getTime() && t < to.getTime();
      });
      const minutes = rows.reduce((sum, r) => sum + durationOf(r), 0);
      const resolved = rows.filter(isResolved);
      const periodHours = ((to.getTime() - from.getTime()) / 3600000) * machines;
      const byCat = new Map<string, { count: number; minutes: number }>();
      rows.forEach((r) => {
        const k = categoryLabel(r?.category);
        const g = byCat.get(k) ?? { count: 0, minutes: 0 };
        g.count += 1;
        g.minutes += durationOf(r);
        byCat.set(k, g);
      });
      return {
        totalDowntime: round1(minutes / 60),
        eventCount: rows.length,
        mtbf: rows.length ? round1((periodHours - minutes / 60) / rows.length) : 0,
        mttr: resolved.length ? round1(resolved.reduce((sum, r) => sum + durationOf(r), 0) / (resolved.length || 1) / 60) : 0,
        totalCost: Math.round(rows.reduce((sum, r) => sum + (Number(r?.impactAssessment?.totalCost) || 0), 0)),
        availability: periodHours ? round1(100 - (minutes / 60 / periodHours) * 100) : 100,
        categoryBreakdown: Array.from(byCat.entries()).map(([category, g]) => ({
          category,
          count: g.count,
          totalHours: round1(g.minutes / 60),
          percentage: minutes ? round1((g.minutes / minutes) * 100) : 0,
          avgDuration: g.count ? Math.round(g.minutes / g.count) : 0,
          trend: 'stable' as const,
        })),
      };
    };
    const m1 = metricsFor(startOfDay(period1.start), startOfDay(period1.end, 1));
    const m2 = metricsFor(startOfDay(period2.start), startOfDay(period2.end, 1));
    const pct = (a: number, b: number) => (a ? round1(((b - a) / a) * 100) : 0);
    const variance = {
      totalDowntime: pct(m1.totalDowntime, m2.totalDowntime),
      eventCount: pct(m1.eventCount, m2.eventCount),
      mtbf: pct(m1.mtbf, m2.mtbf),
      mttr: pct(m1.mttr, m2.mttr),
      totalCost: pct(m1.totalCost, m2.totalCost),
      availability: pct(m1.availability, m2.availability),
    };
    const insights: string[] = [];
    if (!m1.eventCount && !m2.eventCount) insights.push('No downtime recorded in either period.');
    else {
      insights.push(`Downtime ${m2.totalDowntime >= m1.totalDowntime ? 'rose' : 'fell'} from ${m1.totalDowntime} h to ${m2.totalDowntime} h.`);
      insights.push(`${m2.eventCount} events in period 2 against ${m1.eventCount} in period 1.`);
      insights.push(`Availability ${m1.availability}% → ${m2.availability}%.`);
    }
    return {
      period1: { ...period1, metrics: m1 },
      period2: { ...period2, metrics: m2 },
      variance,
      insights,
    };
  }, [records, comparedPeriods]);

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Downtime Analysis</h1>
            <p className="text-sm text-gray-500 mt-1">Analyze trends, patterns, and root causes</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleComparePeriods}
          >
            <BarChart3 />
            <span>Compare Periods</span>
          </Button>
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            <span>Export Report</span>
          </Button>
        </div>
      </div>

      {/* Period Selector */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-gray-400" />
          <select
            value={currentPeriod === emptyPeriod ? '' : currentPeriod.period}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            {monthlyAnalytics.length === 0 && <option value="">No downtime recorded</option>}
            {monthlyAnalytics.map((m) => <option key={m.period} value={m.period}>{m.period}</option>)}
          </select>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Downtime</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentPeriod.totalDowntime}h</p>
              <p className="text-xs text-gray-600 mt-1">{currentPeriod.period}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <BarChart3 className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Availability</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentPeriod.availability}%</p>
              <p className="text-xs text-gray-600 mt-1">Equipment uptime</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg MTBF</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentPeriod.avgMTBF}h</p>
              <p className="text-xs text-gray-600 mt-1">Mean Time Between Failures</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <BarChart3 className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg MTTR</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentPeriod.avgMTTR}h</p>
              <p className="text-xs text-gray-600 mt-1">Mean Time To Repair</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <BarChart3 className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Monthly Trend */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Monthly Downtime Trend</h3>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Period</th>
                <th className="text-right">Total</th>
                <th className="text-right">Breakdown</th>
                <th className="text-right">Maintenance</th>
                <th className="text-right">Changeover</th>
                <th className="text-right">Other</th>
                <th className="text-right">MTBF</th>
                <th className="text-right">MTTR</th>
                <th className="text-right">Availability</th>
              </tr>
            </thead>
            <tbody>
              {monthlyAnalytics.map((month, idx) => (
                <tr key={idx}>
                  <td className="font-medium text-gray-900">{month.period}</td>
                  <td className="font-semibold text-red-600 text-right">{month.totalDowntime}h</td>
                  <td className="text-gray-900 text-right">{month.breakdownHours}h</td>
                  <td className="text-gray-900 text-right">{month.maintenanceHours}h</td>
                  <td className="text-gray-900 text-right">{month.changeoverHours}h</td>
                  <td className="text-gray-900 text-right">{month.otherHours}h</td>
                  <td className="text-green-600 text-right">{month.avgMTBF}h</td>
                  <td className="text-orange-600 text-right">{month.avgMTTR}h</td>
                  <td className="text-blue-600 text-right font-semibold">{month.availability}%</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Equipment-wise Analysis */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Equipment-wise Downtime Analysis</h3>
        <div className="space-y-2">
          {equipmentDowntime.map((eq, idx) => (
            <div
              key={idx}
              className="p-3 bg-gray-50 rounded-lg cursor-pointer"
              onClick={() => handleEquipmentClick(eq)}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-gray-900">{eq.equipment}</h4>
                  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getTrendColor(eq.trend)}`}>
                    {getTrendIcon(eq.trend)}
                    {eq.trend}
                  </span>
                </div>
                <div className="text-right">
                  <p className="text-base font-semibold text-red-600">{eq.totalDowntime}h</p>
                  <p className="text-xs text-gray-500">Total downtime</p>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                <div>
                  <p className="text-xs text-gray-500">Breakdowns</p>
                  <p className="text-sm font-semibold text-gray-900">{eq.breakdownCount}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Avg per Event</p>
                  <p className="text-sm font-semibold text-gray-900">{Number(eq.avgDowntimePerEvent ?? 0).toFixed(1)}h</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">MTBF</p>
                  <p className="text-sm font-semibold text-green-600">{eq.mtbf}h</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">MTTR</p>
                  <p className="text-sm font-semibold text-orange-600">{eq.mttr}h</p>
                </div>
                <div>
                  <div className="w-full bg-gray-200 rounded-full h-2 mt-3">
                    <div
                      className="bg-red-500 h-2 rounded-full"
                      style={{ width: `${(eq.totalDowntime / 20) * 100}%` }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Category Breakdown - Pareto Analysis */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Downtime by Category - Pareto Chart</h3>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Category</th>
                <th className="text-right">Count</th>
                <th className="text-right">Total Hours</th>
                <th className="text-right">Percentage</th>
                <th className="text-right">Avg Duration</th>
                <th className="text-center">Trend</th>
                <th>Visual</th>
              </tr>
            </thead>
            <tbody>
              {categoryBreakdown.map((cat, idx) => (
                <tr
                  key={idx}
                  className="cursor-pointer"
                  onClick={() => handleCategoryClick(cat)}
                >
                  <td className="font-medium text-gray-900">{cat.category}</td>
                  <td className="text-gray-900 text-right">{cat.count}</td>
                  <td className="font-semibold text-red-600 text-right">{cat.totalHours}h</td>
                  <td className="font-semibold text-gray-900 text-right">{cat.percentage}%</td>
                  <td className="text-gray-700 text-right">{cat.avgDuration} mins</td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getTrendColor(cat.trend)}`}>
                      {getTrendIcon(cat.trend)}
                      {cat.trend}
                    </span>
                  </td>
                  <td>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-red-500 h-2 rounded-full"
                        style={{ width: `${cat.percentage}%` }}
                      ></div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Modal Components */}
      {selectedEquipmentData && (
        <EquipmentAnalysisModal
          isOpen={isEquipmentAnalysisOpen}
          onClose={() => setIsEquipmentAnalysisOpen(false)}
          data={selectedEquipmentData}
        />
      )}

      {selectedCategoryData && (
        <CategoryTrendModal
          isOpen={isCategoryTrendOpen}
          onClose={() => setIsCategoryTrendOpen(false)}
          data={selectedCategoryData}
        />
      )}

      <PeriodComparisonModal
        isOpen={isPeriodComparisonOpen}
        onClose={() => setIsPeriodComparisonOpen(false)}
        data={periodComparison}
        onPeriodChange={(period, edge, date) =>
          setComparedPeriods((p) => ({ ...p, [period]: { ...p[period], [edge]: date } }))
        }
      />

      <ExportAnalysisReportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
      />
    </div>
  );
}
