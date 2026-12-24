'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Target,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  Shield,
  Award,
  CheckCircle2,
  FileCheck,
  Eye,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import {
  HrSafetyService,
  SafetyReport,
  KpiCard,
  DepartmentScore,
  rowsToCsv,
  downloadTextFile,
} from '@/services/hr-safety.service';

interface LeadingIndicatorRow {
  name: string;
  current: number;
  target: number;
  unit: string;
  progress: number;
}

interface LaggingIndicatorRow {
  name: string;
  current: number;
  target: number;
  yearAgo: number;
  trend: string;
}

type KpiKey =
  | 'trir'
  | 'ltir'
  | 'dart'
  | 'severity'
  | 'nearMissRatio'
  | 'trainingCompletion'
  | 'auditScore'
  | 'incidentsClosed';

type KpiDataShape = Record<KpiKey, KpiCard>;

// Until the server answers, every card is "No Data" against the default
// policy targets (same targets as the backend's SAFETY_TARGETS).
const TARGETS: Record<KpiKey, number> = {
  trir: 2.0,
  ltir: 0.5,
  dart: 0.8,
  severity: 15,
  nearMissRatio: 10,
  trainingCompletion: 100,
  auditScore: 95,
  incidentsClosed: 90,
};
const DEFAULT_KPI_DATA = Object.fromEntries(
  (Object.keys(TARGETS) as KpiKey[]).map((k) => [k, { value: null, target: TARGETS[k], trend: null, status: 'No Data' }]),
) as KpiDataShape;

const LOWER_IS_BETTER: KpiKey[] = ['trir', 'ltir', 'dart', 'severity'];
const fmt = (v: number | null | undefined, suffix = '') => (v === null || v === undefined ? '—' : `${v}${suffix}`);

/** Change vs the previous period, coloured by whether it is an improvement. */
function TrendNote({ k, card, dark = false }: { k: KpiKey; card: KpiCard; dark?: boolean }) {
  if (card.trend === null || card.trend === undefined) {
    return <span className={`text-xs font-semibold ${dark ? 'text-gray-500' : 'text-gray-400'}`}>No prior period to compare</span>;
  }
  const better = LOWER_IS_BETTER.includes(k) ? card.trend <= 0 : card.trend >= 0;
  const Icon = card.trend <= 0 ? ArrowDownRight : ArrowUpRight;
  return (
    <>
      <Icon className={`w-4 h-4 ${better ? 'text-green-500' : 'text-red-500'}`} />
      <span className={`text-xs font-semibold ${better ? 'text-green-600' : 'text-red-600'}`}>
        {Math.abs(card.trend)}% {better ? 'better' : 'worse'} than previous period
      </span>
    </>
  );
}

const PERIOD_MONTHS: Record<string, number> = { mtd: 1, qtd: 3, ytd: new Date().getMonth() + 1, rolling12: 12 };

const gaugeData = (value: number, color: string) => [
  { name: 'value', value: value, fill: color },
  { name: 'remaining', value: 100 - value, fill: '#f3f4f6' }
];

/** Days since the last recordable incident (lost days or medical attention), and the longest run without one. */
function recordableGaps(
  incidents: Array<{ incidentDate?: string | null; daysLost?: number | null; medicalAttention?: boolean | null }>,
): { sinceLast: number | null; longest: number | null } {
  const DAY = 86400000;
  const dates = incidents
    .filter((i) => i.incidentDate && (Number(i.daysLost) > 0 || i.medicalAttention))
    .map((i) => new Date(String(i.incidentDate)).getTime())
    .sort((a, b) => a - b);
  if (dates.length === 0) return { sinceLast: null, longest: null };
  const gaps = [...dates.slice(1), Date.now()].map((d, i) => Math.floor((d - dates[i]) / DAY));
  return { sinceLast: gaps[gaps.length - 1], longest: Math.max(...gaps) };
}

export default function SafetyKPIsPage() {
  const [selectedPeriod, setSelectedPeriod] = useState('ytd');
  const [leadingIndicators, setLeadingIndicators] = useState<LeadingIndicatorRow[]>([]);
  const [laggingIndicators, setLaggingIndicators] = useState<LaggingIndicatorRow[]>([]);
  const [monthlyKPITrend, setMonthlyKPITrend] = useState<
    Array<{ month: string; trir: number | null; ltir: number | null; target: number }>
  >([]);
  const [kpiData, setKpiData] = useState<KpiDataShape>(DEFAULT_KPI_DATA);
  const [departmentScores, setDepartmentScores] = useState<DepartmentScore[]>([]);
  const [recordable, setRecordable] = useState<{ sinceLast: number | null; longest: number | null }>({ sinceLast: null, longest: null });
  const [hoursWorked, setHoursWorked] = useState<number | null>(null);
  // Computed TRIR/LTIR summary; overrides the static card reference values.
  const [computedTrir, setComputedTrir] = useState<number | null>(null);
  const [computedLtir, setComputedLtir] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Cards follow the selected period (breakdown); the trend summary is the fallback.
  const trirValue = fmt(kpiData.trir.value ?? computedTrir);
  const ltirValue = fmt(kpiData.ltir.value ?? computedLtir);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      const monthsBack = PERIOD_MONTHS[selectedPeriod] ?? 12;
      try {
        const [rows, trends, breakdown, incidents] = await Promise.all([
          HrSafetyService.getReports('kpi'),
          HrSafetyService.getTrends(monthsBack),
          HrSafetyService.getReportBreakdowns('kpi', undefined, monthsBack),
          HrSafetyService.getIncidents(),
        ]);
        const leading: LeadingIndicatorRow[] = [];
        const lagging: LaggingIndicatorRow[] = [];
        rows.forEach((row: SafetyReport) => {
          const meta = (row.meta || {}) as any;
          const group = (row.category ?? meta.group ?? '').toString().toLowerCase();
          if (group === 'lagging') {
            lagging.push({
              name: row.label ?? '',
              current: row.value ?? 0,
              target: row.target ?? 0,
              yearAgo: meta.yearAgo ?? 0,
              trend: row.trend ?? meta.trend ?? 'down',
            });
          } else {
            const current = row.value ?? 0;
            const target = row.target ?? 0;
            leading.push({
              name: row.label ?? '',
              current,
              target,
              unit: row.unit ?? '',
              progress: meta.progress ?? (target > 0 ? percentOf(current, target) : 0),
            });
          }
        });
        if (!cancelled) {
          setLeadingIndicators(leading);
          setLaggingIndicators(lagging);
          setMonthlyKPITrend(
            (trends.monthlyTrends ?? []).map((m) => ({
              month: m.month,
              trir: m.trir,
              ltir: m.ltir,
              target: m.target,
            })),
          );
          setRecordable(recordableGaps(incidents));
          setComputedTrir(trends.summary.trir);
          setComputedLtir(trends.summary.ltir);
          // Merge server-computed card values over the reference defaults so
          // TRIR/LTIR keys (overridden separately) retain their labels.
          setKpiData({ ...DEFAULT_KPI_DATA, ...(breakdown.kpiData ?? {}) } as KpiDataShape);
          setDepartmentScores(breakdown.departmentScores ?? []);
          setHoursWorked(typeof (breakdown as any).hoursWorked === 'number' ? (breakdown as any).hoursWorked : null);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load safety KPIs');
          setLeadingIndicators([]);
          setLaggingIndicators([]);
          setMonthlyKPITrend([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [selectedPeriod]);

  const handleExport = () => {
    const csv = rowsToCsv([
      ...leadingIndicators.map((i) => ({
        kind: 'leading',
        name: i.name,
        current: i.current,
        target: i.target,
        unit: i.unit,
        progress: i.progress,
      })),
      ...laggingIndicators.map((i) => ({
        kind: 'lagging',
        name: i.name,
        current: i.current,
        target: i.target,
        yearAgo: i.yearAgo,
        trend: i.trend,
      })),
    ]);
    downloadTextFile(`safety-kpis-${new Date().toISOString().slice(0, 10)}.csv`, csv);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'On Track': return 'text-green-600 bg-green-50';
      case 'Improvement Needed': return 'text-yellow-600 bg-yellow-50';
      case 'At Risk': return 'text-red-600 bg-red-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  return (
    <div className="p-3 space-y-2 text-sm font-medium">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Safety Key Performance Indicators
          </h1>
          <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
            Real-time monitoring of safety metrics and performance targets
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="mtd">Month to Date</option>
            <option value="qtd">Quarter to Date</option>
            <option value="ytd">Year to Date</option>
            <option value="rolling12">Rolling 12 Months</option>
          </select>
          <Button
            onClick={handleExport}
            disabled={leadingIndicators.length === 0 && laggingIndicators.length === 0}
          >
            <Download /> Export KPIs
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading safety KPIs…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <p className="text-xs text-gray-500">
        Rates per 200,000 hours worked
        {hoursWorked !== null ? ` · ${hoursWorked.toLocaleString('en-IN')} hours from attendance in this period` : ''}
        {hoursWorked === 0 ? ' · no attendance hours recorded, so rates can’t be computed' : ''}
      </p>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {/* TRIR */}
        <div className="bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex justify-between items-start mb-2">
            <div>
              <p className="text-xs font-semibold text-gray-400">TRIR</p>
              <p className="text-xs text-gray-400 mt-0.5">Total Recordable Incident Rate</p>
            </div>
            <span className={`text-xs px-1.5 py-0.5 rounded font-semibold uppercase ${getStatusColor(kpiData.trir.status)}`}>
              {kpiData.trir.status}
            </span>
          </div>
          <div className="flex items-end gap-2">
            <p className="text-xl font-semibold text-gray-900 italic leading-none">{trirValue}</p>
            <p className="text-sm text-gray-400 font-semibold mb-1">/ {kpiData.trir.target}</p>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <TrendNote k="trir" card={kpiData.trir} />
          </div>
        </div>

        {/* LTIR */}
        <div className="bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex justify-between items-start mb-2">
            <div>
              <p className="text-xs font-semibold text-gray-400">LTIR</p>
              <p className="text-xs text-gray-400 mt-0.5">Lost Time Incident Rate</p>
            </div>
            <span className={`text-xs px-1.5 py-0.5 rounded font-semibold uppercase ${getStatusColor(kpiData.ltir.status)}`}>
              {kpiData.ltir.status}
            </span>
          </div>
          <div className="flex items-end gap-2">
            <p className="text-xl font-semibold text-gray-900 italic leading-none">{ltirValue}</p>
            <p className="text-sm text-gray-400 font-semibold mb-1">/ {kpiData.ltir.target}</p>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <TrendNote k="ltir" card={kpiData.ltir} />
          </div>
        </div>

        {/* DART */}
        <div className="bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex justify-between items-start mb-2">
            <div>
              <p className="text-xs font-semibold text-gray-400">DART</p>
              <p className="text-xs text-gray-400 mt-0.5">Days Away/Restricted/Transfer</p>
            </div>
            <span className={`text-xs px-1.5 py-0.5 rounded font-semibold uppercase ${getStatusColor(kpiData.dart.status)}`}>
              {kpiData.dart.status}
            </span>
          </div>
          <div className="flex items-end gap-2">
            <p className="text-xl font-semibold text-gray-900 italic leading-none">{fmt(kpiData.dart.value)}</p>
            <p className="text-sm text-gray-400 font-semibold mb-1">/ {kpiData.dart.target}</p>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <TrendNote k="dart" card={kpiData.dart} />
          </div>
        </div>

        {/* Severity Rate */}
        <div className="p-3 rounded-lg relative overflow-hidden border border-gray-200 bg-white">
          <div className="relative z-10">
            <div className="flex justify-between items-start mb-2">
              <div>
                <p className="text-xs font-semibold text-gray-500">Severity Rate</p>
                <p className="text-xs text-gray-600 mt-0.5">Lost days per 200K hours</p>
              </div>
            </div>
            <div className="flex items-end gap-2">
              <p className="text-xl font-semibold text-gray-900 italic leading-none">{fmt(kpiData.severity.value)}</p>
              <p className="text-sm text-gray-500 font-semibold mb-1">/ {kpiData.severity.target}</p>
            </div>
            <div className="flex items-center gap-1 mt-3">
              <TrendNote k="severity" card={kpiData.severity} dark />
            </div>
          </div>
          <Target className="absolute -bottom-4 -right-4 w-5 h-5 text-gray-400" />
        </div>
      </div>

      {/* Secondary KPIs Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
          <div className="flex-shrink-0 text-gray-400">
            <Eye className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-400">Near Miss Ratio</p>
            <p className="text-xl font-semibold text-gray-900 italic">{fmt(kpiData.nearMissRatio.value, ':1')}</p>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
          <div className="flex-shrink-0 text-gray-400">
            <Award className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-400">Training Completion</p>
            <p className="text-xl font-semibold text-gray-900 italic">{fmt(kpiData.trainingCompletion.value, '%')}</p>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
          <div className="flex-shrink-0 text-gray-400">
            <FileCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-400">Audit Score</p>
            <p className="text-xl font-semibold text-gray-900 italic">{fmt(kpiData.auditScore.value, '%')}</p>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-100 flex items-center gap-2">
          <div className="flex-shrink-0 text-gray-400">
            <CheckCircle2 className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-gray-400">Incidents Closed</p>
            <p className="text-xl font-semibold text-gray-900 italic">{fmt(kpiData.incidentsClosed.value, '%')}</p>
          </div>
        </div>
      </div>

      {/* Charts and Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* KPI Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-100 p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2 capitalize">
               KPI Performance Trend
            </h3>
            <div className="flex gap-2 text-xs">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-500"></span> TRIR</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-blue-500"></span> LTIR</span>
              <span className="flex items-center gap-1 text-gray-400"><span className="w-3 h-0.5 bg-gray-400"></span> Target</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={monthlyKPITrend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} stroke="var(--chart-5)" />
              <YAxis tick={{ fontSize: 10 }} stroke="var(--chart-5)" domain={[0, 'auto']} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <Line type="monotone" dataKey="trir" stroke="var(--chart-2)" strokeWidth={3} dot={{ fill: 'var(--chart-2)', r: 4 }} />
              <Line type="monotone" dataKey="ltir" stroke="var(--chart-1)" strokeWidth={3} dot={{ fill: 'var(--chart-1)', r: 4 }} />
              <Line type="monotone" dataKey="target" stroke="var(--chart-5)" strokeWidth={2} strokeDasharray="5 5" dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Department Scores */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2 mb-2 capitalize">
             Department Safety Scores
          </h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={departmentScores} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" tick={{ fontSize: 10 }} stroke="var(--chart-5)" domain={[0, 100]} />
              <YAxis dataKey="dept" type="category" tick={{ fontSize: 9 }} stroke="var(--chart-5)" width={85} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
              <Bar dataKey="score" radius={[0, 4, 4, 0]}>
                {departmentScores.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.score >= entry.target ? 'var(--chart-4)' : 'var(--chart-2)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-3 flex items-center justify-center gap-2 text-xs">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-green-500"></span> Meets Target</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-500"></span> Below Target</span>
          </div>
        </div>
      </div>

      {/* Leading & Lagging Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {/* Leading Indicators */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2 mb-2 capitalize">
             Leading Indicators
          </h3>
          <div className="space-y-2">
            {leadingIndicators.map((indicator, i) => (
              <div key={i}>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-gray-700 font-semibold">{indicator.name}</span>
                  <span className="text-xs font-semibold text-gray-900">
                    {indicator.current}{indicator.unit} / {indicator.target}{indicator.unit}
                  </span>
                </div>
                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${indicator.progress >= 90 ? 'bg-green-500' : indicator.progress >= 75 ? 'bg-yellow-500' : 'bg-red-500'}`}
                    style={{ width: `${indicator.progress}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Lagging Indicators */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2 mb-2 capitalize">
             Lagging Indicators
          </h3>
          <DataGrid emptyText={null}>
            <thead className="text-gray-400 font-semibold">
              <tr>
                <th>Metric</th>
                <th className="text-center">Current</th>
                <th className="text-center">Target</th>
                <th className="text-center">Year Ago</th>
                <th className="text-right">Trend</th>
              </tr>
            </thead>
            <tbody>
              {laggingIndicators.map((indicator, i) => (
                <tr key={i}>
                  <td className="text-gray-700 font-semibold">{indicator.name}</td>
                  <td className="text-center font-semibold text-gray-900">{indicator.current}</td>
                  <td className="text-center text-gray-500">{indicator.target}</td>
                  <td className="text-center text-gray-400">{indicator.yearAgo}</td>
                  <td className="text-right">
                    {indicator.trend === 'down' ? (
                      <span className="flex items-center justify-end gap-1 text-green-600">
                        <TrendingDown className="w-3 h-3" />
                        <span className="text-xs font-semibold">Improved</span>
                      </span>
                    ) : (
                      <span className="flex items-center justify-end gap-1 text-red-600">
                        <TrendingUp className="w-3 h-3" />
                        <span className="text-xs font-semibold">Worsened</span>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Days Since Last Incident Banner */}
      <div className="p-3 rounded-lg relative overflow-hidden border border-gray-200 bg-white">
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 text-gray-400">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-600">Days Since Last Recordable Incident</p>
              <p className="text-xl font-semibold">{recordable.sinceLast ?? 'None recorded'}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-semibold text-gray-600">Longest gap between incidents</p>
            <p className="text-xl font-semibold">{recordable.longest === null ? '-' : `${recordable.longest} days`}</p>
          </div>
        </div>
        <Target className="absolute -bottom-8 -right-8 w-5 h-5 text-gray-400" />
      </div>
    </div>
  );
}
