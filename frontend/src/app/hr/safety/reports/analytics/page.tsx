'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  TrendingUp,
  AlertCircle,
  AlertTriangle,
  Download,
  Filter,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  Clock,
  Shield,
  FileWarning,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Line,
  PieChart,
  Pie,
  Cell,
  Area,
  AreaChart,
} from 'recharts';
import { Incident, SafetyIncidentsService } from '@/services/safety-incidents.service';
import {
  HrSafetyService,
  IncidentShiftBucket,
  IncidentRootCause,
  rowsToCsv,
  downloadTextFile,
} from '@/services/hr-safety.service';

interface RecentIncidentRow {
  id: string;
  type: string;
  location: string;
  date: string;
  severity: string;
  status: string;
}

// Type -> palette map (colors are stable labels, not data)
const INCIDENT_TYPE_COLORS = ['var(--chart-2)', 'var(--chart-1)', 'var(--chart-6)', 'var(--chart-3)', 'var(--chart-5)'];

const SEVERITY_BAND: Record<string, string> = { critical: 'High', serious: 'High', moderate: 'Medium', minor: 'Low' };
const STATUS_LABEL: Record<string, string> = {
  reported: 'Reported',
  investigating: 'Under Investigation',
  'action-pending': 'Action Required',
  closed: 'Closed',
};
const DAY = 86400000;

export default function IncidentAnalyticsPage() {
  const [dateRange, setDateRange] = useState('last6months');
  const [recentIncidents, setRecentIncidents] = useState<RecentIncidentRow[]>([]);
  const [monthlyTrends, setMonthlyTrends] = useState<
    Array<{ month: string; incidents: number; nearMisses: number; lostDays: number }>
  >([]);
  const [incidentsByShift, setIncidentsByShift] = useState<IncidentShiftBucket[]>([]);
  const [rootCauses, setRootCauses] = useState<IncidentRootCause[]>([]);
  const [allIncidents, setAllIncidents] = useState<Incident[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Window = the chosen date range; the prior window of the same length gives the trends.
  const windowDays = dateRange === 'last30days' ? 30 : dateRange === 'last3months' ? 91 : dateRange === 'lastyear' ? 365 : 182;
  const now = Date.now();
  const inWindow = (i: Incident, from: number, to: number) => {
    const t = new Date(i.incidentDate).getTime();
    return t >= from && t < to;
  };
  const current = allIncidents.filter((i) => inWindow(i, now - windowDays * DAY, now + DAY));
  const prior = allIncidents.filter((i) => inWindow(i, now - 2 * windowDays * DAY, now - windowDays * DAY));
  const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 1000) / 10 : 0);
  const resolutionDays = (rows: Incident[]) => {
    const closed = rows.filter((i) => i.closedAt);
    return closed.length
      ? Math.round((closed.reduce((t, i) => t + (new Date(i.closedAt!).getTime() - new Date(i.reportedDate).getTime()) / DAY, 0) / (closed.length || 1)) * 10) / 10
      : 0;
  };
  const closedShare = (rows: Incident[]) => (rows.length ? Math.round((rows.filter((i) => i.status === 'closed').length / rows.length) * 1000) / 10 : 0);
  const nearMissCount = (rows: Incident[]) => rows.filter((i) => i.type === 'near-miss').length;
  const analyticsStats = {
    totalIncidents: recentIncidents.length,
    incidentsTrend: pct(current.length, prior.length),
    avgResolutionTime: resolutionDays(current),
    resolutionTrend: pct(resolutionDays(current), resolutionDays(prior)),
    nearMisses: nearMissCount(current),
    nearMissTrend: pct(nearMissCount(current), nearMissCount(prior)),
    // Share of incidents in the window that are fully closed out.
    safetyScore: closedShare(current),
    scoreTrend: Math.round((closedShare(current) - closedShare(prior)) * 10) / 10,
  };

  const incidentsByType = (() => {
    const counts = new Map<string, number>();
    recentIncidents.forEach((i) => {
      const key = i.type || 'Other';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const total = recentIncidents.length || 1;
    return Array.from(counts.entries()).map(([name, count], idx) => ({
      name,
      value: percentOf(count, total),
      color: INCIDENT_TYPE_COLORS[idx % INCIDENT_TYPE_COLORS.length],
    }));
  })();

  const incidentsByDepartment = (() => {
    const map = new Map<string, { incidents: number; severity: string }>();
    recentIncidents.forEach((i) => {
      const key = i.location || 'Unknown';
      const cur = map.get(key) || { incidents: 0, severity: 'Low' };
      cur.incidents += 1;
      if (i.severity === 'High') cur.severity = 'High';
      else if (i.severity === 'Medium' && cur.severity !== 'High') cur.severity = 'Medium';
      map.set(key, cur);
    });
    return Array.from(map.entries()).map(([dept, v]) => ({ dept, ...v }));
  })();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      const monthsBack =
        dateRange === 'last30days'
          ? 1
          : dateRange === 'last3months'
            ? 3
            : dateRange === 'lastyear'
              ? 12
              : 6;
      try {
        const [rows, trends, breakdowns] = await Promise.all([
          SafetyIncidentsService.list(),
          HrSafetyService.getTrends(monthsBack),
          HrSafetyService.getIncidentBreakdowns(),
        ]);
        if (!cancelled) {
          setAllIncidents(rows);
          setMonthlyTrends(
            (trends.monthlyTrends ?? []).map((m) => ({
              month: m.month,
              incidents: m.incidents,
              nearMisses: m.nearMisses,
              lostDays: m.lostDays,
            })),
          );
          setIncidentsByShift(breakdowns.incidentsByShift);
          setRootCauses(breakdowns.rootCauses);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load incident analytics');
          setAllIncidents([]);
          setMonthlyTrends([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [dateRange]);

  useEffect(() => {
    const cutoff = Date.now() - windowDays * DAY;
    setRecentIncidents(
      allIncidents
        .filter((i) => new Date(i.incidentDate).getTime() >= cutoff)
        .map((i) => ({
          id: i.incidentNumber,
          type: i.type,
          location: i.department ? `${i.location} · ${i.department}` : i.location,
          date: i.incidentDate,
          severity: SEVERITY_BAND[i.severity] ?? i.severity,
          status: STATUS_LABEL[i.status] ?? i.status,
        }))
        .filter((i) => (!severityFilter || i.severity === severityFilter) && (!statusFilter || i.status === statusFilter)),
    );
  }, [allIncidents, windowDays, severityFilter, statusFilter]);

  const handleExport = () => {
    const csv = rowsToCsv(
      recentIncidents.map((i) => ({
        id: i.id,
        type: i.type,
        location: i.location,
        date: i.date,
        severity: i.severity,
        status: i.status,
      })),
    );
    downloadTextFile(
      `incident-analytics-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
    );
  };

  return (
    <div className="p-3 space-y-2 text-sm font-medium">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Incident Analytics Dashboard
          </h1>
          <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
            Comprehensive analysis of workplace safety incidents and trends
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="last30days">Last 30 Days</option>
            <option value="last3months">Last 3 Months</option>
            <option value="last6months">Last 6 Months</option>
            <option value="lastyear">Last Year</option>
          </select>
          <Button
            variant="outline"
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter /> Advanced Filters
          </Button>
          <Button
            onClick={handleExport}
            disabled={recentIncidents.length === 0}
          >
            <Download /> Export Report
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs">
          <label className="flex items-center gap-1">
            Severity
            <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
              <option value="">All</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </label>
          <label className="flex items-center gap-1">
            Status
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
              <option value="">All</option>
              {Object.values(STATUS_LABEL).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <button onClick={() => { setSeverityFilter(''); setStatusFilter(''); }} className="text-blue-700 underline">
            Clear
          </button>
        </div>
      )}

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading incident analytics…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-400">Total Incidents</p>
              <p className="text-xl font-semibold text-gray-900 mt-1 italic leading-none">{analyticsStats.totalIncidents}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <ArrowDownRight className="w-4 h-4 text-green-500" />
            <span className="text-xs text-green-600 font-semibold">{analyticsStats.incidentsTrend > 0 ? '+' : ''}{analyticsStats.incidentsTrend}% vs last period</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-400">Avg Resolution (Days)</p>
              <p className="text-xl font-semibold text-gray-900 mt-1 italic leading-none">{analyticsStats.avgResolutionTime}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <ArrowDownRight className="w-4 h-4 text-green-500" />
            <span className="text-xs text-green-600 font-semibold">{analyticsStats.resolutionTrend > 0 ? '+' : ''}{analyticsStats.resolutionTrend}% vs last period</span>
          </div>
        </div>

        <div className="bg-white p-3 rounded-lg border border-yellow-100">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-yellow-600">Near Misses</p>
              <p className="text-xl font-semibold text-yellow-700 mt-1 italic leading-none">{analyticsStats.nearMisses}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <ArrowUpRight className="w-4 h-4 text-yellow-500" />
            <span className="text-xs text-yellow-600 font-semibold">{analyticsStats.nearMissTrend > 0 ? '+' : ''}{analyticsStats.nearMissTrend}% reported</span>
          </div>
        </div>

        <div className="bg-gray-900 p-3 rounded-lg text-white relative overflow-hidden">
          <div className="relative z-10 flex justify-between items-start">
            <div>
              <p className="text-xs font-semibold text-gray-500">Closed Out</p>
              <p className="text-xl font-semibold text-white mt-1 italic leading-none">{analyticsStats.safetyScore}%</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Shield className="h-4 w-4" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-3">
            <TrendingUp className="w-4 h-4 text-green-500" />
            <span className="text-xs text-green-500 font-semibold">{analyticsStats.scoreTrend > 0 ? '+' : ''}{analyticsStats.scoreTrend} pts closed vs last period</span>
          </div>
          <BarChart3 className="absolute -bottom-6 -right-6 w-5 h-5 text-white opacity-5 rotate-12" />
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* Monthly Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-100 p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 capitalize">
               Monthly Incident Trends
            </h3>
            <div className="flex gap-2 text-xs">
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-orange-500"></span> Incidents</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-yellow-500"></span> Near Misses</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-500"></span> Lost Days</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={monthlyTrends}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} stroke="var(--chart-5)" />
              <YAxis tick={{ fontSize: 10 }} stroke="var(--chart-5)" />
              <Tooltip
                contentStyle={{ fontSize: 11, borderRadius: 8, border: '1px solid #e5e7eb' }}
              />
              <Area type="monotone" dataKey="incidents" stackId="1" stroke="var(--chart-2)" fill="#fed7aa" />
              <Area type="monotone" dataKey="nearMisses" stackId="2" stroke="var(--chart-2)" fill="#fef08a" />
              <Line type="monotone" dataKey="lostDays" stroke="var(--chart-6)" strokeWidth={2} dot={{ fill: 'var(--chart-6)', r: 4 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Incidents by Type */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 mb-2 capitalize">
             Incidents by Type
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={incidentsByType}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={80}
                paddingAngle={3}
                dataKey="value"
              >
                {incidentsByType.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div className="grid grid-cols-2 gap-2 mt-3">
            {incidentsByType.map((type, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: type.color }}></span>
                <span className="text-xs text-gray-600 font-semibold">{type.name}: {type.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
        {/* Incidents by Department */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 mb-2 capitalize">
             Incidents by Department
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={incidentsByDepartment} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis type="number" tick={{ fontSize: 10 }} stroke="var(--chart-5)" />
              <YAxis dataKey="dept" type="category" tick={{ fontSize: 10 }} stroke="var(--chart-5)" width={100} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} />
              <Bar dataKey="incidents" fill="var(--chart-2)" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Incidents by Shift */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 mb-2 capitalize">
             By Shift
          </h3>
          <div className="space-y-2">
            {incidentsByShift.map((shift, i) => (
              <div key={i}>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs text-gray-600 font-semibold">{shift.shift}</span>
                  <span className="text-xs font-semibold text-gray-900">{shift.count}</span>
                </div>
                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${i === 0 ? 'bg-orange-500' : i === 1 ? 'bg-blue-500' : 'bg-purple-500'}`}
                    style={{ width: `${shift.percentage}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Root Causes */}
        <div className="bg-white rounded-lg border border-gray-100 p-3">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 mb-2 capitalize">
             Root Causes
          </h3>
          <div className="space-y-2">
            {rootCauses.map((cause, i) => (
              <div key={i} className="flex items-center justify-between group cursor-pointer">
                <span className="text-xs text-gray-600 font-semibold group-hover:text-gray-900 transition-colors">{cause.cause}</span>
                <span className="text-xs font-semibold text-orange-600">{cause.percentage}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Incidents Table */}
      <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
        <div className="p-3 border-b border-gray-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-900 italic flex items-center gap-2 capitalize">
            <FileWarning className="w-4 h-4 text-orange-600" /> Recent Incidents
          </h3>
          <Link href="/hr/safety/incidents/tracking" className="text-xs font-semibold text-orange-600 hover:text-orange-700 transition-colors flex items-center gap-1 capitalize">
            View All <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead className="font-semibold text-gray-400">
              <tr>
                <th>Incident ID</th>
                <th>Type</th>
                <th>Location</th>
                <th>Date</th>
                <th>Severity</th>
                <th className="text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentIncidents.map((incident) => (
                <tr key={incident.id} className="group cursor-pointer">
                  <td>
                    <span className="font-semibold text-gray-900 group-hover:text-orange-600 transition-colors capitalize">{incident.id}</span>
                  </td>
                  <td>
                    <span className="text-xs text-gray-600 font-semibold">{incident.type}</span>
                  </td>
                  <td>
                    <span className="text-xs text-gray-600 font-semibold italic">{incident.location}</span>
                  </td>
                  <td className="text-gray-500 font-semibold">{incident.date}</td>
                  <td>
                    <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold uppercase ${incident.severity === 'High' ? 'bg-red-50 text-red-600' :
                        incident.severity === 'Medium' ? 'bg-orange-50 text-orange-600' : 'bg-green-50 text-green-600'
                      }`}>
                      {incident.severity}
                    </span>
                  </td>
                  <td className="text-right">
                    <span className={`text-xs font-semibold uppercase ${incident.status === 'Closed' ? 'text-green-600' :
                        incident.status === 'Action Required' ? 'text-red-500' : 'text-yellow-600'
                      }`}>{incident.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
