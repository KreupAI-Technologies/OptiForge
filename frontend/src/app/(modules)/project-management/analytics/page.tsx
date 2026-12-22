'use client';

import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { exportToCsv } from '@/lib/export';
import { BarChart3, TrendingUp, TrendingDown, DollarSign, Clock, CheckCircle, AlertTriangle, Users, Package, Target, Settings, Calendar, Download, Target as TargetIcon, GitCompare, Bell, Send, Share2, Bookmark } from 'lucide-react';
import {
 CustomDashboardModal,
 TimePeriodFilterModal,
 ExportAnalyticsModal,
 KPIConfigurationModal,
 DrillDownDetailsModal,
 ComparisonAnalysisModal,
 AlertThresholdModal,
 ScheduleAnalyticsModal,
 ShareAnalyticsModal,
 SavedViewsModal,
} from '@/components/project-management/AnalyticsModals';
import { projectManagementService, Project, PmAnalyticsSummary } from '@/services/ProjectManagementService';
import { projectPortfolioService } from '@/services/project-portfolio.service';
import { projectAnalyticsService, AnalyticsConfig, AnalyticsPeriod, periodRange } from '@/services/project-analytics.service';

interface ProjectMetrics {
 totalProjects: number;
 activeProjects: number;
 completedProjects: number;
 delayedProjects: number;
 totalRevenue: number;
 totalCost: number;
 profitMargin: number;
 avgProjectDuration: number;
 onTimeDelivery: number;
 customerSatisfaction: number;
}

interface MonthlyData {
 month: string;
 revenue: number;
 cost: number;
 profit: number;
 projectsCompleted: number;
}

interface ProjectTypeMetrics {
 type: string;
 count: number;
 revenue: number;
 avgDuration: number;
 successRate: number;
 color: string;
}

interface ResourceUtilization {
 department: string;
 allocated: number;
 available: number;
 utilization: number;
 efficiency: number;
}

/** Group projects into a monthly revenue/cost/profit series keyed by end month. */
function deriveMonthlyData(projects: Project[]): MonthlyData[] {
 const buckets = new Map<string, { sortKey: number; month: string; revenue: number; cost: number; profit: number; projectsCompleted: number }>();
 for (const p of projects) {
  const ref = p.endDate || p.startDate;
  if (!ref) continue;
  const d = new Date(ref);
  if (Number.isNaN(d.getTime())) continue;
  const sortKey = d.getFullYear() * 12 + d.getMonth();
  const month = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
  const revenue = p.budgetAllocated || 0;
  const cost = p.budgetSpent || 0;
  const existing = buckets.get(month) ?? { sortKey, month, revenue: 0, cost: 0, profit: 0, projectsCompleted: 0 };
  existing.revenue += revenue;
  existing.cost += cost;
  existing.profit += revenue - cost;
  if (String(p.status).toLowerCase() === 'completed') existing.projectsCompleted += 1;
  buckets.set(month, existing);
 }
 return Array.from(buckets.values())
  .sort((a, b) => a.sortKey - b.sortKey)
  .map(({ sortKey, ...rest }) => rest);
}

/** Aggregate resource-level utilization rows into department-level bars. */
function deriveResourceUtilization(rows: any[]): ResourceUtilization[] {
 const buckets = new Map<string, { util: number; eff: number; count: number }>();
 for (const r of rows) {
  const dept = String(r?.department ?? r?.role ?? 'Unassigned');
  const util = Number(r?.utilization ?? 0);
  const eff = Number(r?.efficiency ?? 0);
  const b = buckets.get(dept) ?? { util: 0, eff: 0, count: 0 };
  b.util += util;
  b.eff += eff;
  b.count += 1;
  buckets.set(dept, b);
 }
 return Array.from(buckets.entries()).map(([department, b]) => {
  const utilization = Math.round(b.util / b.count);
  const efficiency = Math.round(b.eff / b.count);
  return {
   department,
   allocated: utilization,
   available: Math.max(0, 100 - utilization),
   utilization,
   efficiency,
  };
 });
}

export default function ProjectAnalyticsPage() {
 const [timeRange, setTimeRange] = useState<'month' | 'quarter' | 'year'>('month');
 const [selectedMetric, setSelectedMetric] = useState<'revenue' | 'profit' | 'projects'>('revenue');
 const [isLoading, setIsLoading] = useState(true);
 const [projects, setProjects] = useState<Project[]>([]);
 const [summary, setSummary] = useState<PmAnalyticsSummary | null>(null);
 const [monthlyData, setMonthlyData] = useState<MonthlyData[]>([]);
 const [resourceUtilization, setResourceUtilization] = useState<ResourceUtilization[]>([]);

 // Modal states
 const [isCustomDashboardModalOpen, setIsCustomDashboardModalOpen] = useState(false);
 const [isTimePeriodFilterModalOpen, setIsTimePeriodFilterModalOpen] = useState(false);
 const [isExportAnalyticsModalOpen, setIsExportAnalyticsModalOpen] = useState(false);
 const [isKPIConfigurationModalOpen, setIsKPIConfigurationModalOpen] = useState(false);
 const [isDrillDownDetailsModalOpen, setIsDrillDownDetailsModalOpen] = useState(false);
 const [isComparisonAnalysisModalOpen, setIsComparisonAnalysisModalOpen] = useState(false);
 const [isAlertThresholdModalOpen, setIsAlertThresholdModalOpen] = useState(false);
 const [isScheduleAnalyticsModalOpen, setIsScheduleAnalyticsModalOpen] = useState(false);
 const [isShareAnalyticsModalOpen, setIsShareAnalyticsModalOpen] = useState(false);
 const [isSavedViewsModalOpen, setIsSavedViewsModalOpen] = useState(false);
 const [drillDownMetric, setDrillDownMetric] = useState<string | null>(null);
 const [drillDownData, setDrillDownData] = useState<any>(null);
 const [period, setPeriod] = useState<AnalyticsPeriod | null>(null);
 const [kpiTargets, setKpiTargets] = useState<Record<string, string>>({});
 const [alertConfig, setAlertConfig] = useState<{ enabled: boolean; thresholds: Record<string, string> } | null>(null);
 const [activeView, setActiveView] = useState<string | null>(null);
 const [notice, setNotice] = useState<string | null>(null);
 const [actionError, setActionError] = useState<string | null>(null);

 // Fetch projects from service
 useEffect(() => {
  const fetchProjects = async () => {
   setIsLoading(true);
   try {
    const [data, summaryData, utilRows] = await Promise.all([
     projectPortfolioService.list('all') as unknown as Promise<Project[]>,
     projectManagementService.getPmAnalyticsSummary(),
     projectManagementService.getPmResourceUtilization().catch(() => []),
    ]);
    setProjects(data);
    setSummary(summaryData);

    // Monthly series: real projects grouped by end month.
    setMonthlyData(deriveMonthlyData(data));

    // Resource utilization: the per-resource endpoint aggregated into department bars.
    setResourceUtilization(deriveResourceUtilization(Array.isArray(utilRows) ? utilRows : []));
   } catch (error) {
    console.error('Error fetching projects for analytics:', error);
   } finally {
    setIsLoading(false);
   }
  };
  fetchProjects();
 }, []);

 // Metrics come from the backend summary, or, while a time period is applied,
 // from the projects in that period. No made-up defaults.
 const inPeriod = (p: Project) => {
  if (!period) return true;
  const ref = p.endDate || p.startDate;
  if (!ref) return false;
  const d = String(ref).slice(0, 10);
  return (!period.start || d >= period.start) && (!period.end || d <= period.end);
 };
 const st = (p: Project) => String(p.status).toLowerCase();
 const overdue = (p: Project) => p.endDate && new Date(p.endDate) < new Date() && !['completed', 'cancelled', 'archived'].includes(st(p));
 // Metrics of a set of projects (a time period, or a comparison period).
 const metricsOf = (list: Project[]): ProjectMetrics => {
  const sum = (f: (p: Project) => number) => list.reduce((a, p) => a + (Number(f(p)) || 0), 0);
  const durations = list
   .filter((p) => p.startDate && p.endDate)
   .map((p) => (new Date(p.endDate!).getTime() - new Date(p.startDate!).getTime()) / 86400000)
   .filter((d) => d > 0);
  const revenue = sum((p) => p.budgetAllocated);
  const cost = sum((p) => p.budgetSpent);
  return {
   totalProjects: list.length,
   activeProjects: list.filter((p) => st(p) === 'active').length,
   completedProjects: list.filter((p) => st(p) === 'completed').length,
   delayedProjects: list.filter((p) => st(p) === 'on_hold' || overdue(p)).length,
   totalRevenue: revenue,
   totalCost: cost,
   profitMargin: revenue > 0 ? Math.round(((revenue - cost) / revenue) * 1000) / 10 : 0,
   avgProjectDuration: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / (durations.length || 1)) : 0,
   onTimeDelivery: list.length ? percentOf(list.filter((p) => !overdue(p)).length, list.length) : 0,
   customerSatisfaction: 0,
  };
 };
 const inRange = (range: { start?: string; end?: string }) => (p: Project) => {
  const ref = p.endDate || p.startDate;
  if (!ref) return false;
  const d = String(ref).slice(0, 10);
  return (!range.start || d >= range.start) && (!range.end || d <= range.end);
 };
 const metricsForRange = (range: { start: string; end: string }) => metricsOf(projects.filter(inRange(range)));
 const scoped = projects.filter(inPeriod);
 const scopedMetrics = metricsOf(scoped);
 const computedMetrics: ProjectMetrics = summary && !period ? {
  totalProjects: summary.metrics.totalProjects,
  activeProjects: summary.metrics.activeProjects,
  completedProjects: summary.metrics.completedProjects,
  delayedProjects: summary.metrics.delayedProjects,
  totalRevenue: summary.metrics.totalRevenue,
  totalCost: summary.metrics.totalCost,
  profitMargin: summary.metrics.profitMargin,
  avgProjectDuration: scopedMetrics.avgProjectDuration,
  onTimeDelivery: summary.metrics.onTimeDelivery,
  customerSatisfaction: 0,
 } : scopedMetrics;

 const metrics = computedMetrics;

 const projectTypeMetrics: ProjectTypeMetrics[] =
  summary && (summary.projectTypeMetrics ?? []).length > 0
   ? (summary.projectTypeMetrics ?? []).map((t) => ({
      type: t.type,
      count: t.count,
      revenue: t.revenue,
      avgDuration: t.avgDuration,
      successRate: t.successRate,
      color: t.color,
     }))
   : [];

 const topProjects =
  summary && (summary.topProjects ?? []).length > 0 ? summary.topProjects : [];

 const getMaxValue = () => {
  return Math.max(1, ...monthlyData.map(d => {
   if (selectedMetric === 'revenue') return d.revenue;
   if (selectedMetric === 'profit') return d.profit;
   return d.projectsCompleted * 3000000;
  }));
 };

 const maxValue = getMaxValue();

 // Insight cards derived from the already-computed real KPIs and aggregated
 // resource / project-type data rather than hard-coded copy.
 const totalProfit = metrics.totalRevenue - metrics.totalCost;
 const topRevenueType = [...projectTypeMetrics].sort((a, b) => b.revenue - a.revenue)[0];
 const busiestResource = [...resourceUtilization].sort((a, b) => b.utilization - a.utilization)[0];
 const bestSuccessType = [...projectTypeMetrics].sort((a, b) => b.successRate - a.successRate)[0];

 const revenueInsight = `Total revenue of ₹${((Number(metrics.totalRevenue) || 0) / 10000000).toFixed(1)}Cr at a ${metrics.profitMargin}% margin (₹${(totalProfit / 10000000).toFixed(1)}Cr profit).${topRevenueType ? ` ${topRevenueType.type} is the top revenue contributor.` : ''}`;
 const resourceInsight = busiestResource
  ? `${busiestResource.department} is at ${busiestResource.utilization}% utilization${busiestResource.utilization >= 80 ? ' — consider hiring or reallocating resources for upcoming projects.' : ' and has spare capacity.'}`
  : 'Resource utilization data is being collected.';
 const deliveryInsight = `${metrics.onTimeDelivery}% on-time delivery across ${metrics.totalProjects} projects (${metrics.delayedProjects} delayed).${bestSuccessType ? ` ${bestSuccessType.type} leads with a ${bestSuccessType.successRate}% success rate.` : ''}`;

 // Modal Handlers: saved settings live in project-management/analytics/configs.

 useEffect(() => {
  // The latest saved KPI targets and alert thresholds apply on load.
  projectAnalyticsService.list().then((rows) => {
   const kpi = rows.find((r) => r.kind === 'kpi');
   const alerts = rows.find((r) => r.kind === 'alerts');
   if (kpi?.config?.targets) setKpiTargets(kpi.config.targets as Record<string, string>);
   if (alerts?.config) setAlertConfig(alerts.config as any);
  }).catch(() => undefined);
 }, []);

 const save = async (label: string, fn: () => Promise<unknown>) => {
  setActionError(null);
  try {
   await fn();
   setNotice(label);
  } catch (e) {
   setActionError((e as Error).message);
  }
 };

 const handleSaveDashboardConfig = (config: any) =>
  save(`Saved view "${config.name || 'My dashboard'}"`, async () => {
   await projectAnalyticsService.save({
    kind: 'dashboard',
    name: config.name || 'My dashboard',
    config: { ...config, period, kpiTargets },
   });
   setActiveView(config.name || 'My dashboard');
   setIsCustomDashboardModalOpen(false);
  });

 const handleApplyTimePeriodFilter = (filter: any) => {
  setPeriod(periodRange(filter));
  setIsTimePeriodFilterModalOpen(false);
 };

 const handleExportAnalytics = (exportConfig: any) => {
  exportToCsv('project-analytics', scoped as unknown as Record<string, unknown>[]);
  setIsExportAnalyticsModalOpen(false);
 };

 const handleSaveKPIConfiguration = (config: any) =>
  save('KPI targets saved', async () => {
   await projectAnalyticsService.saveSingleton('kpi', 'KPI targets', { kpis: config.kpis, targets: config.targets });
   setKpiTargets(config.targets ?? {});
   setIsKPIConfigurationModalOpen(false);
  });

 const handleComparisonAnalysis = () => {
  setIsComparisonAnalysisModalOpen(false);
 };

 const handleSaveAlertThresholds = (thresholds: any) =>
  save('Alert thresholds saved', async () => {
   await projectAnalyticsService.saveSingleton('alerts', 'Alert thresholds', thresholds);
   setAlertConfig(thresholds);
   setIsAlertThresholdModalOpen(false);
  });

 const handleScheduleAnalytics = (schedule: any) =>
  save(`Scheduled "${schedule.name || 'Analytics report'}" (${schedule.frequency})`, async () => {
   await projectAnalyticsService.save({
    kind: 'schedule',
    name: schedule.name || 'Analytics report',
    frequency: schedule.frequency,
    recipients: schedule.recipients,
    config: { includeCharts: schedule.includeCharts },
   });
   setIsScheduleAnalyticsModalOpen(false);
  });

 const handleShareAnalytics = (shareData: any) =>
  save('Analytics emailed', async () => {
   const recipients = String(shareData.recipients ?? '').split(/[\s,;]+/).filter(Boolean);
   const res = await projectAnalyticsService.share(recipients, shareData.message);
   if ((res.failed ?? []).length) throw new Error(`Could not email ${(res.failed ?? []).join(', ')} (check the mail settings)`);
   setIsShareAnalyticsModalOpen(false);
  });

 const handleLoadView = (view: AnalyticsConfig) => {
  const cfg = (view.config ?? {}) as any;
  setPeriod(cfg.period ?? null);
  if (cfg.kpiTargets) setKpiTargets(cfg.kpiTargets);
  setActiveView(view.name);
  setIsSavedViewsModalOpen(false);
 };

 /** Alert thresholds the current figures break. */
 const breaches = alertConfig?.enabled
  ? [
     Number(alertConfig.thresholds.revenueMin) > 0 && metrics.totalRevenue < Number(alertConfig.thresholds.revenueMin)
      ? `Revenue below ₹${Number(alertConfig.thresholds.revenueMin).toLocaleString('en-IN')}` : null,
     metrics.profitMargin < Number(alertConfig.thresholds.profitMarginMin || 0)
      ? `Profit margin ${metrics.profitMargin}% is under ${alertConfig.thresholds.profitMarginMin}%` : null,
     metrics.onTimeDelivery < Number(alertConfig.thresholds.onTimeDeliveryMin || 0)
      ? `On-time delivery ${metrics.onTimeDelivery}% is under ${alertConfig.thresholds.onTimeDeliveryMin}%` : null,
     resourceUtilization.some((r) => r.utilization > Number(alertConfig.thresholds.utilizationMax || 100))
      ? `Utilisation above ${alertConfig.thresholds.utilizationMax}% in ${resourceUtilization.filter((r) => r.utilization > Number(alertConfig.thresholds.utilizationMax || 100)).map((r) => r.department).join(', ')}` : null,
    ].filter(Boolean) as string[]
  : [];

 const handleDrillDown = (metric: string, data: any) => {
  setDrillDownMetric(metric);
  setDrillDownData(data);
  setIsDrillDownDetailsModalOpen(true);
 };

 if (isLoading) {
  return (
   <div className="flex items-center justify-center min-h-screen">
    <div className="text-center">
     <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-2"></div>
     <p className="text-gray-600">Loading analytics data...</p>
    </div>
   </div>
  );
 }

 return (
  <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
   <div className="px-3 py-2 space-y-3">
    {actionError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{actionError}</div>}
    {notice && (
     <div className="flex justify-between text-sm bg-green-50 border border-green-200 text-green-800 rounded px-3 py-2">
      <span>{notice}</span>
      <button onClick={() => setNotice(null)}>✕</button>
     </div>
    )}
    {(activeView || period) && (
     <div className="flex flex-wrap items-center gap-2 text-sm">
      {activeView && <span className="px-2 py-1 rounded bg-blue-50 text-blue-800 border border-blue-200">View: {activeView}</span>}
      {period && (
       <span className="px-2 py-1 rounded bg-purple-50 text-purple-800 border border-purple-200">
        Period: {period.label}
        <button onClick={() => setPeriod(null)} className="ml-2" title="Clear period">✕</button>
       </span>
      )}
     </div>
    )}
    {breaches.length > 0 && (
     <div className="text-sm bg-yellow-50 border border-yellow-300 text-yellow-900 rounded px-3 py-2">
      <p className="font-semibold">Alert thresholds breached</p>
      <ul className="list-disc ml-5">{breaches.map((b) => <li key={b}>{b}</li>)}</ul>
     </div>
    )}
    {Object.keys(kpiTargets).length > 0 && (
     <div className="flex flex-wrap gap-2 text-xs">
      {Object.entries(kpiTargets).filter(([, v]) => v).map(([k, v]) => (
       <span key={k} className="px-2 py-1 rounded bg-gray-100 text-gray-700">Target {k}: {v}</span>
      ))}
     </div>
    )}
    {/* Page Header with Actions */}
    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
     <div>
      <h1 className="text-2xl font-bold text-gray-900">Project Analytics</h1>
      <p className="text-sm text-gray-600 mt-1">Comprehensive insights into project performance</p>
     </div>
     <div className="flex flex-wrap gap-2">
      <button
       onClick={() => setIsSavedViewsModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <Bookmark className="h-4 w-4 mr-2" />
       Saved Views
      </button>
      <button
       onClick={() => setIsCustomDashboardModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <Settings className="h-4 w-4 mr-2" />
       Customize
      </button>
      <button
       onClick={() => setIsTimePeriodFilterModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <Calendar className="h-4 w-4 mr-2" />
       Time Filter
      </button>
      <button
       onClick={() => setIsKPIConfigurationModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <TargetIcon className="h-4 w-4 mr-2" />
       KPI Config
      </button>
      <button
       onClick={() => setIsComparisonAnalysisModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <GitCompare className="h-4 w-4 mr-2" />
       Compare
      </button>
      <button
       onClick={() => setIsAlertThresholdModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <Bell className="h-4 w-4 mr-2" />
       Alerts
      </button>
      <button
       onClick={() => setIsScheduleAnalyticsModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <Send className="h-4 w-4 mr-2" />
       Schedule
      </button>
      <button
       onClick={() => setIsShareAnalyticsModalOpen(true)}
       className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50 transition-colors"
      >
       <Share2 className="h-4 w-4 mr-2" />
       Share
      </button>
      <button
       onClick={() => setIsExportAnalyticsModalOpen(true)}
       className="inline-flex items-center px-3 py-2 bg-blue-600 text-sm font-medium rounded-lg text-white hover:bg-blue-700 transition-colors"
      >
       <Download className="h-4 w-4 mr-2" />
       Export
      </button>
     </div>
    </div>

   {/* Time Range Filter */}
   <div className="flex justify-end space-x-2 mb-2">
    <button
     onClick={() => setTimeRange('month')}
     className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
      timeRange === 'month'
       ? 'bg-blue-600 text-white'
       : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
     }`}
    >
     Month
    </button>
     <button
      onClick={() => setTimeRange('quarter')}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
       timeRange === 'quarter'
        ? 'bg-blue-600 text-white'
        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      }`}
     >
      Quarter
     </button>
     <button
      onClick={() => setTimeRange('year')}
      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
       timeRange === 'year'
        ? 'bg-blue-600 text-white'
        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      }`}
     >
      Year
     </button>
    </div>
   </div>

   {/* Key Metrics Cards */}
   <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2">
    <div
     onClick={() => handleDrillDown('Total Projects', { total: metrics.totalProjects, active: metrics.activeProjects, completed: metrics.completedProjects })}
     className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow">
     <div className="flex items-center justify-between mb-2">
      <div className="p-2 bg-blue-100 rounded-lg">
       <BarChart3 className="h-6 w-6 text-blue-600" />
      </div>
      <span className="text-xs text-green-600 font-semibold flex items-center">
       <TrendingUp className="h-3 w-3 mr-1" />
       +12%
      </span>
     </div>
     <p className="text-sm text-gray-600">Total Projects</p>
     <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.totalProjects}</p>
     <p className="text-xs text-gray-500 mt-1">{metrics.activeProjects} Active, {metrics.completedProjects} Completed</p>
    </div>

    <div
     onClick={() => handleDrillDown('Total Revenue', { revenue: metrics.totalRevenue, cost: metrics.totalCost })}
     className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow">
     <div className="flex items-center justify-between mb-2">
      <div className="p-2 bg-green-100 rounded-lg">
       <DollarSign className="h-6 w-6 text-green-600" />
      </div>
      <span className="text-xs text-green-600 font-semibold flex items-center">
       <TrendingUp className="h-3 w-3 mr-1" />
       +18%
      </span>
     </div>
     <p className="text-sm text-gray-600">Total Revenue</p>
     <p className="text-2xl font-bold text-gray-900 mt-1">₹{((Number(metrics.totalRevenue) || 0) / 10000000).toFixed(1)}Cr</p>
     <p className="text-xs text-gray-500 mt-1">Cost: ₹{((Number(metrics.totalCost) || 0) / 10000000).toFixed(1)}Cr</p>
    </div>

    <div
     onClick={() => handleDrillDown('Profit Margin', { margin: metrics.profitMargin, profit: metrics.totalRevenue - metrics.totalCost })}
     className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow">
     <div className="flex items-center justify-between mb-2">
      <div className="p-2 bg-purple-100 rounded-lg">
       <Target className="h-6 w-6 text-purple-600" />
      </div>
      <span className="text-xs text-green-600 font-semibold flex items-center">
       <TrendingUp className="h-3 w-3 mr-1" />
       +5%
      </span>
     </div>
     <p className="text-sm text-gray-600">Profit Margin</p>
     <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.profitMargin}%</p>
     <p className="text-xs text-gray-500 mt-1">Profit: ₹{((metrics.totalRevenue - metrics.totalCost) / 10000000).toFixed(1)}Cr</p>
    </div>

    <div
     onClick={() => handleDrillDown('Avg Duration', { avgDuration: metrics.avgProjectDuration })}
     className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow">
     <div className="flex items-center justify-between mb-2">
      <div className="p-2 bg-yellow-100 rounded-lg">
       <Clock className="h-6 w-6 text-yellow-600" />
      </div>
      <span className="text-xs text-red-600 font-semibold flex items-center">
       <TrendingDown className="h-3 w-3 mr-1" />
       -3%
      </span>
     </div>
     <p className="text-sm text-gray-600">Avg Duration</p>
     <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.avgProjectDuration}</p>
     <p className="text-xs text-gray-500 mt-1">Days per project</p>
    </div>

    <div
     onClick={() => handleDrillDown('On-Time Delivery', { onTimeDelivery: metrics.onTimeDelivery, delayed: metrics.delayedProjects })}
     className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm cursor-pointer hover:shadow-md transition-shadow">
     <div className="flex items-center justify-between mb-2">
      <div className="p-2 bg-cyan-100 rounded-lg">
       <CheckCircle className="h-6 w-6 text-cyan-600" />
      </div>
      <span className="text-xs text-yellow-600 font-semibold flex items-center">
       <TrendingDown className="h-3 w-3 mr-1" />
       -5%
      </span>
     </div>
     <p className="text-sm text-gray-600">On-Time Delivery</p>
     <p className="text-2xl font-bold text-gray-900 mt-1">{metrics.onTimeDelivery}%</p>
     <p className="text-xs text-gray-500 mt-1">{metrics.delayedProjects} Delayed projects</p>
    </div>
   </div>

   {/* Charts Section */}
   <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
    {/* Revenue Trend Chart */}
    <div className="lg:col-span-2 bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
     <div className="flex justify-between items-center mb-3">
      <h3 className="text-lg font-semibold text-gray-900">Performance Trend</h3>
      <div className="flex space-x-2">
       <button
        onClick={() => setSelectedMetric('revenue')}
        className={`px-3 py-1 rounded text-sm font-medium ${
         selectedMetric === 'revenue'
          ? 'bg-blue-100 text-blue-700'
          : 'text-gray-600 hover:bg-gray-100'
        }`}
       >
        Revenue
       </button>
       <button
        onClick={() => setSelectedMetric('profit')}
        className={`px-3 py-1 rounded text-sm font-medium ${
         selectedMetric === 'profit'
          ? 'bg-green-100 text-green-700'
          : 'text-gray-600 hover:bg-gray-100'
        }`}
       >
        Profit
       </button>
       <button
        onClick={() => setSelectedMetric('projects')}
        className={`px-3 py-1 rounded text-sm font-medium ${
         selectedMetric === 'projects'
          ? 'bg-purple-100 text-purple-700'
          : 'text-gray-600 hover:bg-gray-100'
        }`}
       >
        Projects
       </button>
      </div>
     </div>

     <div className="h-64">
      <div className="flex items-end justify-between h-full space-x-2">
       {monthlyData.map((data, index) => {
        const value =
         selectedMetric === 'revenue' ? data.revenue :
         selectedMetric === 'profit' ? data.profit :
         data.projectsCompleted * 3000000;
        const height = (value / maxValue) * 100;
        const color =
         selectedMetric === 'revenue' ? 'bg-blue-500' :
         selectedMetric === 'profit' ? 'bg-green-500' :
         'bg-purple-500';

        return (
         <div key={index} className="flex-1 flex flex-col items-center">
          <div className="w-full bg-gray-100 rounded-t relative group">
           <div
            className={`${color} rounded-t transition-all duration-300 hover:opacity-80 cursor-pointer`}
            style={{ height: `${Math.max(height, 5)}%` }}
           >
            <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 hidden group-hover:block bg-gray-900 text-white text-xs rounded py-1 px-2 whitespace-nowrap">
             {selectedMetric === 'projects'
              ? `${data.projectsCompleted} projects`
              : `₹${(value / 100000).toFixed(1)}L`}
            </div>
           </div>
          </div>
          <p className="text-xs text-gray-600 mt-2 text-center">{data.month}</p>
         </div>
        );
       })}
      </div>
     </div>
    </div>

    {/* Customer Satisfaction */}
    <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
     <h3 className="text-lg font-semibold text-gray-900 mb-3">Customer Satisfaction</h3>
     <div className="flex flex-col items-center justify-center h-48">
      <div className="relative w-40 h-40">
       <svg className="w-40 h-40 transform -rotate-90">
        <circle
         cx="80"
         cy="80"
         r="70"
         stroke="#E5E7EB"
         strokeWidth="12"
         fill="none"
        />
        <circle
         cx="80"
         cy="80"
         r="70"
         stroke="#10B981"
         strokeWidth="12"
         fill="none"
         strokeDasharray={`${(metrics.customerSatisfaction / 5) * 440} 440`}
         strokeLinecap="round"
        />
       </svg>
       <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="text-4xl font-bold text-gray-900">{metrics.customerSatisfaction || '—'}</p>
        <p className="text-sm text-gray-600">out of 5.0</p>
       </div>
      </div>
      <div className="mt-6 text-center">
       <p className="text-sm text-gray-600">Based on {metrics.completedProjects} projects</p>
       <div className="flex items-center justify-center mt-2 space-x-1">
        {[1, 2, 3, 4, 5].map((star) => (
         <span
          key={star}
          className={`text-2xl ${
           star <= Math.round(metrics.customerSatisfaction)
            ? 'text-yellow-400'
            : 'text-gray-300'
          }`}
         >
          ★
         </span>
        ))}
       </div>
      </div>
     </div>
    </div>
   </div>

   {/* Project Type Distribution & Resource Utilization */}
   <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
    {/* Project Type Metrics */}
    <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
     <h3 className="text-lg font-semibold text-gray-900 mb-2">Project Type Analysis</h3>
     <div className="space-y-2">
      {projectTypeMetrics.map((type) => (
       <div key={type.type}>
        <div className="flex justify-between items-center mb-2">
         <div className="flex items-center space-x-2">
          <div className={`w-3 h-3 ${type.color} rounded-full`}></div>
          <span className="text-sm font-medium text-gray-900">{type.type}</span>
         </div>
         <div className="text-right">
          <span className="text-sm font-semibold text-gray-900">{type.count} projects</span>
         </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs">
         <div className="bg-gray-50 p-2 rounded">
          <p className="text-gray-500">Revenue</p>
          <p className="font-semibold text-gray-900">₹{((Number(type.revenue) || 0) / 10000000).toFixed(1)}Cr</p>
         </div>
         <div className="bg-gray-50 p-2 rounded">
          <p className="text-gray-500">Avg Duration</p>
          <p className="font-semibold text-gray-900">{type.avgDuration}d</p>
         </div>
         <div className="bg-gray-50 p-2 rounded">
          <p className="text-gray-500">Success Rate</p>
          <p className={`font-semibold ${
           type.successRate >= 90 ? 'text-green-600' :
           type.successRate >= 75 ? 'text-yellow-600' :
           'text-red-600'
          }`}>{type.successRate}%</p>
         </div>
        </div>
       </div>
      ))}
     </div>
    </div>

    {/* Resource Utilization */}
    <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
     <h3 className="text-lg font-semibold text-gray-900 mb-2">Resource Utilization</h3>
     <div className="space-y-2">
      {resourceUtilization.map((resource) => (
       <div key={resource.department}>
        <div className="flex justify-between items-center mb-2">
         <span className="text-sm font-medium text-gray-900">{resource.department}</span>
         <span className="text-sm font-semibold text-gray-900">{resource.utilization}%</span>
        </div>
        <div className="relative h-6 bg-gray-100 rounded-full overflow-hidden">
         <div
          className={`absolute inset-y-0 left-0 rounded-full transition-all ${
           resource.utilization >= 80 ? 'bg-red-500' :
           resource.utilization >= 60 ? 'bg-yellow-500' :
           'bg-green-500'
          }`}
          style={{ width: `${resource.utilization}%` }}
         ></div>
         <div className="absolute inset-0 flex items-center justify-between px-2 text-xs">
          <span className={`font-medium ${resource.utilization > 50 ? 'text-white' : 'text-gray-700'}`}>
           Allocated: {resource.allocated}%
          </span>
          <span className="font-medium text-gray-700">
           Available: {resource.available}%
          </span>
         </div>
        </div>
        <div className="flex justify-between mt-1">
         <span className="text-xs text-gray-500">Efficiency: {resource.efficiency}%</span>
         <span className={`text-xs font-medium ${
          resource.utilization >= 80 ? 'text-red-600' :
          resource.utilization >= 60 ? 'text-yellow-600' :
          'text-green-600'
         }`}>
          {resource.utilization >= 80 ? 'Overutilized' :
           resource.utilization >= 60 ? 'Optimal' :
           'Underutilized'}
         </span>
        </div>
       </div>
      ))}
     </div>
    </div>
   </div>

   {/* Top Projects by Revenue */}
   <div className="bg-white p-3 rounded-lg border border-gray-200 shadow-sm">
    <h3 className="text-lg font-semibold text-gray-900 mb-2">Top Projects by Revenue</h3>
    <div className="overflow-x-auto">
     <table className="w-full">
      <thead className="bg-gray-50">
       <tr>
        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Project Name</th>
        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Revenue</th>
        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Profit</th>
        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Margin</th>
        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
       </tr>
      </thead>
      <tbody className="divide-y divide-gray-200">
       {topProjects.map((project, index) => (
        <tr key={index} className="hover:bg-gray-50">
         <td className="px-4 py-3 text-sm font-medium text-gray-900">{project.name}</td>
         <td className="px-4 py-3 text-sm text-right text-gray-900">
          ₹{((Number(project.revenue) || 0) / 100000).toFixed(1)}L
         </td>
         <td className="px-4 py-3 text-sm text-right text-green-600 font-medium">
          ₹{((Number(project.profit) || 0) / 100000).toFixed(1)}L
         </td>
         <td className="px-4 py-3 text-sm text-right">
          <span className={`font-semibold ${
           project.margin >= 30 ? 'text-green-600' :
           project.margin >= 20 ? 'text-blue-600' :
           'text-yellow-600'
          }`}>
           {project.margin}%
          </span>
         </td>
         <td className="px-4 py-3">
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
           project.status === 'Completed'
            ? 'bg-green-100 text-green-800'
            : 'bg-blue-100 text-blue-800'
          }`}>
           {project.status}
          </span>
         </td>
        </tr>
       ))}
      </tbody>
     </table>
    </div>
   </div>

   {/* Key Insights */}
   <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
    <div className="bg-green-50 border border-green-200 p-3 rounded-lg">
     <div className="flex items-start space-x-3">
      <div className="p-2 bg-green-100 rounded-lg">
       <TrendingUp className="h-5 w-5 text-green-600" />
      </div>
      <div>
       <p className="text-sm font-semibold text-green-900">Revenue &amp; Profitability</p>
       <p className="text-xs text-green-700 mt-1">
        {revenueInsight}
       </p>
      </div>
     </div>
    </div>

    <div className="bg-yellow-50 border border-yellow-200 p-3 rounded-lg">
     <div className="flex items-start space-x-3">
      <div className="p-2 bg-yellow-100 rounded-lg">
       <AlertTriangle className="h-5 w-5 text-yellow-600" />
      </div>
      <div>
       <p className="text-sm font-semibold text-yellow-900">Resource Optimization</p>
       <p className="text-xs text-yellow-700 mt-1">
        {resourceInsight}
       </p>
      </div>
     </div>
    </div>

    <div className="bg-blue-50 border border-blue-200 p-3 rounded-lg">
     <div className="flex items-start space-x-3">
      <div className="p-2 bg-blue-100 rounded-lg">
       <Users className="h-5 w-5 text-blue-600" />
      </div>
      <div>
       <p className="text-sm font-semibold text-blue-900">Delivery Performance</p>
       <p className="text-xs text-blue-700 mt-1">
        {deliveryInsight}
       </p>
      </div>
     </div>
    </div>
   </div>

   {/* All Modals */}
   <CustomDashboardModal
    isOpen={isCustomDashboardModalOpen}
    onClose={() => setIsCustomDashboardModalOpen(false)}
    onSave={handleSaveDashboardConfig}
   />

   <TimePeriodFilterModal
    isOpen={isTimePeriodFilterModalOpen}
    onClose={() => setIsTimePeriodFilterModalOpen(false)}
    onApply={handleApplyTimePeriodFilter}
   />

   <ExportAnalyticsModal
    isOpen={isExportAnalyticsModalOpen}
    onClose={() => setIsExportAnalyticsModalOpen(false)}
    onExport={handleExportAnalytics}
   />

   <KPIConfigurationModal
    isOpen={isKPIConfigurationModalOpen}
    onClose={() => setIsKPIConfigurationModalOpen(false)}
    onSave={handleSaveKPIConfiguration}
   />

   <DrillDownDetailsModal
    isOpen={isDrillDownDetailsModalOpen}
    onClose={() => setIsDrillDownDetailsModalOpen(false)}
    metric={drillDownMetric}
    data={drillDownData}
    breakdown={projectTypeMetrics}
   />

   <ComparisonAnalysisModal
    isOpen={isComparisonAnalysisModalOpen}
    onClose={() => setIsComparisonAnalysisModalOpen(false)}
    metricsFor={metricsForRange}
   />

   <AlertThresholdModal
    isOpen={isAlertThresholdModalOpen}
    onClose={() => setIsAlertThresholdModalOpen(false)}
    onSave={handleSaveAlertThresholds}
   />

   <ScheduleAnalyticsModal
    isOpen={isScheduleAnalyticsModalOpen}
    onClose={() => setIsScheduleAnalyticsModalOpen(false)}
    onSchedule={handleScheduleAnalytics}
   />

   <ShareAnalyticsModal
    isOpen={isShareAnalyticsModalOpen}
    onClose={() => setIsShareAnalyticsModalOpen(false)}
    onShare={handleShareAnalytics}
   />

   <SavedViewsModal
    isOpen={isSavedViewsModalOpen}
    onClose={() => setIsSavedViewsModalOpen(false)}
    onLoad={handleLoadView}
   />
  </div>
 );
}
