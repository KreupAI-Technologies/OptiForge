'use client';

import { dateText, dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  PieChart,
  TrendingUp,
  Calendar,
  Download,
  Play,
  Plus,
  Edit,
  Trash2,
  Copy,
  Share2,
  Clock,
  Eye,
  Star,
  Users,
  DollarSign,
  Target,
  Activity,
  FileText,
  Settings,
  AlertCircle,
  X,
} from 'lucide-react';
import { crmService, type ReportRunResult, type SavedReportRecord } from '@/services/crm.service';
import { useAuth } from '@/context/AuthContext';
import { exportToCsv } from '@/lib/export';
import { ReportBuilderDialog, REPORT_SOURCES } from '@/components/crm/ReportBuilderDialog';
import { ReportResultTable, reportColumnLabel } from '@/components/crm/ReportResultTable';
import { ReportScheduleDialog } from '@/components/crm/ReportScheduleDialog';

const statusOf = (r: SavedReportRecord) => r.definition?.status ?? 'active';
const sourceOf = (r: SavedReportRecord) => r.definition?.dataSource ?? r.module ?? 'leads';

const getCategoryIcon = (category: string) => {
  switch (category) {
    case 'sales':
      return DollarSign;
    case 'customers':
      return Users;
    case 'revenue':
      return TrendingUp;
    case 'activities':
      return Activity;
    case 'performance':
      return Target;
    default:
      return FileText;
  }
};

const getCategoryColor = (category: string) => {
  switch (category) {
    case 'sales':
      return 'bg-blue-100 text-blue-700';
    case 'customers':
      return 'bg-purple-100 text-purple-700';
    case 'revenue':
      return 'bg-green-100 text-green-700';
    case 'activities':
      return 'bg-orange-100 text-orange-700';
    case 'performance':
      return 'bg-pink-100 text-pink-700';
    default:
      return 'bg-gray-100 text-gray-700';
  }
};

const getTypeIcon = (type: string) => {
  switch (type) {
    case 'bar_chart':
      return BarChart3;
    case 'pie_chart':
      return PieChart;
    case 'line_chart':
      return TrendingUp;
    default:
      return FileText;
  }
};

export default function CustomReportsPage() {
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sharedOnly, setSharedOnly] = useState(false);

  const [reports, setReports] = useState<SavedReportRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [builder, setBuilder] = useState<{ report: SavedReportRecord | null } | null>(null);
  const [scheduling, setScheduling] = useState<SavedReportRecord | null>(null);
  const [details, setDetails] = useState<SavedReportRecord | null>(null);
  const [run, setRun] = useState<{ report: SavedReportRecord; result: ReportRunResult } | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = await crmService.savedReports.getAll();
      setReports(Array.isArray(raw) ? (raw as SavedReportRecord[]) : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load reports');
      setReports([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const replace = (r: SavedReportRecord) =>
    setReports((list) => (list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list]));

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const runReport = (report: SavedReportRecord) =>
    act(report.id, async () => {
      const res = await crmService.savedReports.run(report.id);
      replace(res.report);
      setRun(res);
    });

  const downloadReport = (report: SavedReportRecord) =>
    act(report.id, async () => {
      const res = await crmService.savedReports.run(report.id);
      replace(res.report);
      const name = (report.name ?? '').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'report';
      exportToCsv(
        name,
        res.result.rows,
        (res.result.columns ?? []).map((c) => ({ key: c, label: reportColumnLabel(c) })),
      );
    });

  const copyReport = (report: SavedReportRecord) =>
    act(report.id, async () => {
      const created = await crmService.savedReports.create({
        name: `${report.name} (copy)`,
        description: report.description ?? null,
        category: report.category ?? 'custom',
        reportType: report.reportType,
        module: report.module ?? sourceOf(report),
        definition: JSON.stringify(report.definition ?? { dataSource: sourceOf(report), metrics: ['count'] }),
        createdBy: user?.fullName ?? null,
      });
      replace(created as SavedReportRecord);
    });

  const toggle = (report: SavedReportRecord, field: 'isFavorite' | 'isShared') =>
    act(report.id, async () => {
      replace((await crmService.savedReports.update(report.id, { [field]: !report[field] })) as SavedReportRecord);
    });

  const deleteReport = (report: SavedReportRecord) => {
    if (!window.confirm(`Delete the report "${report.name}"? This cannot be undone.`)) return;
    act(report.id, async () => {
      await crmService.savedReports.delete(report.id);
      setReports((list) => list.filter((x) => x.id !== report.id));
      setDetails(null);
    });
  };

  const filteredReports = useMemo(
    () =>
      reports.filter((report) => {
        const q = searchTerm.toLowerCase();
        const matchesSearch =
          (report.name ?? '').toLowerCase().includes(q) || (report.description ?? '').toLowerCase().includes(q);
        const matchesCategory = categoryFilter === 'all' || (report.category ?? 'custom') === categoryFilter;
        const matchesStatus = statusFilter === 'all' || statusOf(report) === statusFilter;
        return (
          matchesSearch && matchesCategory && matchesStatus && (!favoritesOnly || report.isFavorite) && (!sharedOnly || report.isShared)
        );
      }),
    [reports, searchTerm, categoryFilter, statusFilter, favoritesOnly, sharedOnly],
  );

  const stats = [
    { label: 'Total Reports', value: reports.length, icon: FileText, color: 'from-blue-500 to-blue-600' },
    { label: 'Active Reports', value: reports.filter((r) => statusOf(r) === 'active').length, icon: Activity, color: 'from-green-500 to-green-600' },
    { label: 'Scheduled Reports', value: reports.filter((r) => r.schedule).length, icon: Clock, color: 'from-purple-500 to-purple-600' },
    { label: 'Team Reports', value: reports.filter((r) => r.isShared).length, icon: Share2, color: 'from-orange-500 to-orange-600' },
  ];

  const quickCls = (on: boolean) =>
    `flex-1 px-3 py-2 border rounded-lg text-sm ${on ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-300 hover:bg-gray-50'}`;

  return (
    <div className="w-full h-full px-3 py-2  space-y-3">
      <div className="flex items-center justify-end">
        <button
          onClick={() => setBuilder({ report: null })}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all"
        >
          <Plus className="w-5 h-5" />
          Create Report
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className={`bg-gradient-to-br ${stat.color} rounded-xl p-3 text-white`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm">{stat.label}</p>
                  <p className="text-3xl font-bold mt-1">{stat.value}</p>
                </div>
                <Icon className="w-12 h-12 text-white/30" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Search Reports</label>
            <input
              type="text"
              placeholder="Search by name or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Category</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Categories</option>
              <option value="sales">Sales</option>
              <option value="customers">Customers</option>
              <option value="revenue">Revenue</option>
              <option value="activities">Activities</option>
              <option value="performance">Performance</option>
              <option value="custom">Custom</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Quick Filters</label>
            <div className="flex gap-2">
              <button type="button" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly((v) => !v)} className={quickCls(favoritesOnly)}>
                <Star className="w-4 h-4 inline mr-1 text-yellow-500" />
                Favorites
              </button>
              <button type="button" aria-pressed={sharedOnly} onClick={() => setSharedOnly((v) => !v)} className={quickCls(sharedOnly)}>
                <Share2 className="w-4 h-4 inline mr-1 text-blue-500" />
                Team
              </button>
            </div>
          </div>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading reports…
        </div>
      )}
      {(loadError || actionError) && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError || actionError}
        </div>
      )}
      {!isLoading && !loadError && filteredReports.length === 0 && (
        <div className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
          {reports.length === 0 ? 'No reports yet. Create one to analyse your CRM data.' : 'No reports match these filters.'}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {filteredReports.map((report) => {
          const category = report.category ?? 'custom';
          const CategoryIcon = getCategoryIcon(category);
          const TypeIcon = getTypeIcon(report.reportType);
          const def = report.definition;
          const busy = busyId === report.id;
          const sourceLabel = REPORT_SOURCES.find((s) => s.value === sourceOf(report))?.label ?? sourceOf(report);

          return (
            <div key={report.id} className={`bg-white rounded-lg border border-gray-200 p-3 hover:shadow-lg transition-shadow ${busy ? 'opacity-60' : ''}`}>
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-start gap-3 flex-1">
                  <div className="p-2 bg-blue-50 rounded-lg">
                    <TypeIcon className="w-6 h-6 text-blue-600" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">{report.name}</h3>
                      <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600 capitalize">{statusOf(report)}</span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">{report.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggle(report, 'isFavorite')}
                  disabled={busy}
                  aria-label={report.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                  className="p-1 rounded hover:bg-yellow-50"
                >
                  <Star className={`w-5 h-5 ${report.isFavorite ? 'text-yellow-500 fill-yellow-500' : 'text-gray-300'}`} />
                </button>
              </div>

              <div className="space-y-3 mb-2">
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">METRICS</p>
                  <div className="flex flex-wrap gap-1">
                    {(def?.metrics?.length ? def.metrics : ['count']).map((metric) => (
                      <span key={metric} className="text-xs px-2 py-1 bg-green-50 text-green-700 rounded">
                        {reportColumnLabel(metric)}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-gray-500 mb-1">GROUP BY</p>
                  <div className="flex flex-wrap gap-1">
                    {(def?.dimensions ?? []).length === 0 && <span className="text-xs text-gray-400">Totals only</span>}
                    {(def?.dimensions ?? []).map((dimension) => (
                      <span key={dimension} className="text-xs px-2 py-1 bg-purple-50 text-purple-700 rounded">
                        {reportColumnLabel(dimension)}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-2 pb-4 border-b border-gray-200">
                <div>
                  <p className="text-xs text-gray-500">Category</p>
                  <div className="flex items-center gap-1 mt-1">
                    <CategoryIcon className="w-4 h-4 text-gray-400" />
                    <span className={`text-xs px-2 py-0.5 rounded ${getCategoryColor(category)}`}>
                      {category.charAt(0).toUpperCase() + category.slice(1)}
                    </span>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Data Source</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">{sourceLabel}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Date Range</p>
                  <div className="flex items-center gap-1 mt-1">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    <span className="text-sm font-medium text-gray-900 capitalize">{(def?.dateRange ?? 'all_time').replace(/_/g, ' ')}</span>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Filters Applied</p>
                  <p className="text-sm font-medium text-gray-900 mt-1">
                    {def?.filters?.length ?? 0} filter{(def?.filters?.length ?? 0) !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3 mb-2">
                <div className="text-center">
                  <p className="text-xs text-gray-500">Runs</p>
                  <p className="text-lg font-semibold text-gray-900">{report.runCount ?? 0}</p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-gray-500">Schedule</p>
                  <p className="text-sm font-medium text-gray-900 capitalize">{report.schedule || 'Manual'}</p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-gray-500">Last Run</p>
                  <p className="text-sm font-medium text-gray-900">
                    {report.lastRun ? dateText(report.lastRun, 'en-US', { month: 'short', day: 'numeric' }) : 'Never'}
                  </p>
                </div>
                <div className="text-center">
                  <p className="text-xs text-gray-500">Team</p>
                  <p className="text-sm font-medium text-gray-900">{report.isShared ? 'Yes' : 'No'}</p>
                </div>
              </div>
              {report.lastError && <p className="text-xs text-red-600 mb-2">Last scheduled run failed: {report.lastError}</p>}

              <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Users className="w-4 h-4" />
                  <span>{report.createdBy || '—'}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" title="Run" aria-label="Run report" disabled={busy} onClick={() => runReport(report)} className="p-2 hover:bg-blue-50 rounded-lg">
                    <Play className="w-4 h-4 text-blue-600" />
                  </button>
                  <button type="button" title="Details" aria-label="Report details" onClick={() => setDetails(report)} className="p-2 hover:bg-purple-50 rounded-lg">
                    <Eye className="w-4 h-4 text-purple-600" />
                  </button>
                  <button type="button" title="Download CSV" aria-label="Download CSV" disabled={busy} onClick={() => downloadReport(report)} className="p-2 hover:bg-green-50 rounded-lg">
                    <Download className="w-4 h-4 text-green-600" />
                  </button>
                  <button type="button" title="Edit" aria-label="Edit report" onClick={() => setBuilder({ report })} className="p-2 hover:bg-orange-50 rounded-lg">
                    <Edit className="w-4 h-4 text-orange-600" />
                  </button>
                  <button type="button" title="Duplicate" aria-label="Duplicate report" disabled={busy} onClick={() => copyReport(report)} className="p-2 hover:bg-gray-50 rounded-lg">
                    <Copy className="w-4 h-4 text-gray-600" />
                  </button>
                  <button
                    type="button"
                    title={report.isShared ? 'Remove from team reports' : 'Mark as team report'}
                    aria-label={report.isShared ? 'Remove from team reports' : 'Mark as team report'}
                    disabled={busy}
                    onClick={() => toggle(report, 'isShared')}
                    className="p-2 hover:bg-blue-50 rounded-lg"
                  >
                    <Share2 className={`w-4 h-4 ${report.isShared ? 'text-blue-600' : 'text-gray-400'}`} />
                  </button>
                  <button type="button" title="Schedule & delivery" aria-label="Schedule and delivery" onClick={() => setScheduling(report)} className="p-2 hover:bg-gray-50 rounded-lg">
                    <Settings className="w-4 h-4 text-gray-600" />
                  </button>
                  <button type="button" title="Delete" aria-label="Delete report" disabled={busy} onClick={() => deleteReport(report)} className="p-2 hover:bg-red-50 rounded-lg">
                    <Trash2 className="w-4 h-4 text-red-600" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {builder && (
        <ReportBuilderDialog
          report={builder.report}
          createdBy={user?.fullName}
          onClose={() => setBuilder(null)}
          onSaved={(r) => {
            replace(r);
            setBuilder(null);
          }}
        />
      )}

      {scheduling && (
        <ReportScheduleDialog
          report={scheduling}
          defaultRecipient={user?.email}
          onClose={() => setScheduling(null)}
          onSaved={(r) => {
            replace(r);
            setScheduling(null);
          }}
        />
      )}

      {run && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center px-4 py-3 border-b">
              <h2 className="font-semibold text-gray-900">{run.report.name}</h2>
              <button type="button" onClick={() => setRun(null)} aria-label="Close" className="p-1 rounded hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              <ReportResultTable result={run.result} />
            </div>
          </div>
        </div>
      )}

      {details && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center px-4 py-3 border-b">
              <h2 className="font-semibold text-gray-900">{details.name}</h2>
              <button type="button" onClick={() => setDetails(null)} aria-label="Close" className="p-1 rounded hover:bg-gray-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="p-4 grid grid-cols-3 gap-2 text-sm overflow-y-auto">
              <dt className="text-gray-500">Data source</dt>
              <dd className="col-span-2">{REPORT_SOURCES.find((s) => s.value === sourceOf(details))?.label ?? sourceOf(details)}</dd>
              <dt className="text-gray-500">Metrics</dt>
              <dd className="col-span-2">{(details.definition?.metrics ?? ['count']).map(reportColumnLabel).join(', ')}</dd>
              <dt className="text-gray-500">Group by</dt>
              <dd className="col-span-2">{(details.definition?.dimensions ?? []).join(', ') || 'Totals only'}</dd>
              <dt className="text-gray-500">Filters</dt>
              <dd className="col-span-2">
                {(details.definition?.filters ?? []).length === 0
                  ? 'None'
                  : details.definition!.filters.map((f, i) => (
                      <div key={i}>
                        {f.field} {(f.operator ?? '').replace(/_/g, ' ')} {f.value}
                      </div>
                    ))}
              </dd>
              <dt className="text-gray-500">Date range</dt>
              <dd className="col-span-2">
                {(details.definition?.dateRange ?? 'all_time').replace(/_/g, ' ')} on {details.definition?.dateField ?? 'createdAt'}
              </dd>
              <dt className="text-gray-500">Schedule</dt>
              <dd className="col-span-2">
                {details.schedule ? `${details.schedule} to ${(details.recipients ?? []).join(', ') || 'no recipients'}` : 'Manual'}
              </dd>
              <dt className="text-gray-500">Created</dt>
              <dd className="col-span-2">
                {details.createdBy || '—'} · {details.createdAt ? dateTimeText(details.createdAt) : ''}
              </dd>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
