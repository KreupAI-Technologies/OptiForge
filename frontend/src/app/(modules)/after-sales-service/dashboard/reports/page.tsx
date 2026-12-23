'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Clock,
  Copy,
  DollarSign,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  Play,
  Plus,
  Save,
  Settings,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { useToast } from '@/hooks/use-toast';
import {
  AfterSalesAnalyticsService,
  ReportDataset,
  ReportFileFormat,
  ReportFrequency,
  ReportTemplate,
  ReportTemplateKey,
  SavedReport,
} from '@/services/after-sales-analytics.service';
import { apiErrorMessage } from '@/services/after-sales-knowledge.service';

const ICONS: Record<ReportTemplateKey, React.ReactNode> = {
  sla: <Clock className="w-4 h-4 text-blue-600" />,
  revenue: <DollarSign className="w-4 h-4 text-green-600" />,
  engineers: <Users className="w-4 h-4 text-purple-600" />,
  contracts: <FileText className="w-4 h-4 text-orange-600" />,
  satisfaction: <TrendingUp className="w-4 h-4 text-indigo-600" />,
  trends: <TrendingUp className="w-4 h-4 text-teal-600" />,
  billing: <FileSpreadsheet className="w-4 h-4 text-yellow-600" />,
  warranty: <FileText className="w-4 h-4 text-red-600" />,
  installations: <Clock className="w-4 h-4 text-cyan-600" />,
};

const FREQUENCIES: Array<{ value: ReportFrequency; label: string }> = [
  { value: 'on_demand', label: 'On demand' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
];
const FORMATS: Array<{ value: ReportFileFormat; label: string }> = [
  { value: 'pdf', label: 'PDF' },
  { value: 'excel', label: 'Excel' },
  { value: 'csv', label: 'CSV' },
];
const FREQUENCY_COLORS: Record<ReportFrequency, string> = {
  on_demand: 'bg-gray-100 text-gray-700',
  daily: 'bg-purple-100 text-purple-700',
  weekly: 'bg-blue-100 text-blue-700',
  monthly: 'bg-green-100 text-green-700',
  quarterly: 'bg-orange-100 text-orange-700',
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const fmtDate = (s: string | null) =>
  s ? dateTimeText(s, 'en-IN', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const freqLabel = (f: ReportFrequency) => FREQUENCIES.find((x) => x.value === f)?.label ?? f;

interface FormState {
  name: string;
  template: ReportTemplateKey;
  description: string;
  from: string;
  to: string;
  format: ReportFileFormat;
  frequency: ReportFrequency;
  periodDays: number;
  recipients: string;
  isActive: boolean;
}

function blankForm(t: ReportTemplate): FormState {
  const to = new Date();
  return {
    name: t.name,
    template: t.key,
    description: t.description,
    from: isoDay(new Date(to.getTime() - 30 * 86400000)),
    to: isoDay(to),
    format: 'pdf',
    frequency: 'on_demand',
    periodDays: 30,
    recipients: '',
    isActive: true,
  };
}

export default function ReportsPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'scheduled' | 'templates'>('scheduled');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused' | 'scheduled' | 'on_demand'>('all');

  const [reports, setReports] = useState<SavedReport[]>([]);
  const [templates, setTemplates] = useState<ReportTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [form, setForm] = useState<FormState | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [preview, setPreview] = useState<{ title: string; data: ReportDataset | null; loading: boolean } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SavedReport | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [r, t] = await Promise.all([AfterSalesAnalyticsService.listReports(), AfterSalesAnalyticsService.templates()]);
      setReports(r);
      setTemplates(t);
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Could not load reports'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const templateOf = (key: string) => templates.find((t) => t.key === key);

  const visible = useMemo(
    () =>
      reports.filter((r) => {
        if (statusFilter === 'active') return r.isActive;
        if (statusFilter === 'paused') return !r.isActive;
        if (statusFilter === 'scheduled') return r.frequency !== 'on_demand';
        if (statusFilter === 'on_demand') return r.frequency === 'on_demand';
        return true;
      }),
    [reports, statusFilter],
  );
  const dayAgo = Date.now() - 86400000;
  const stats = {
    scheduled: reports.filter((r) => r.frequency !== 'on_demand').length,
    activeSchedules: reports.filter((r) => r.frequency !== 'on_demand' && r.isActive).length,
    runToday: reports.filter((r) => r.lastGeneratedAt && new Date(r.lastGeneratedAt).getTime() >= dayAgo).length,
    failing: reports.filter((r) => r.lastError).length,
  };

  const act = async (key: string, fn: () => Promise<void>, failure: string) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      toast({ title: failure, description: apiErrorMessage(err, failure), variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };

  const openTemplate = (t: ReportTemplate) => {
    setEditingId(null);
    setFormError(null);
    setForm(blankForm(t));
  };

  const openEdit = (r: SavedReport) => {
    const t = templateOf(r.template);
    const base = t ? blankForm(t) : blankForm({ key: r.template, name: r.name, description: '', category: '', dataPoints: [] });
    setEditingId(r.id);
    setFormError(null);
    setForm({
      ...base,
      name: r.name,
      description: r.description ?? '',
      format: r.format,
      frequency: r.frequency,
      periodDays: r.periodDays,
      recipients: (r.recipients ?? []).join(', '),
      isActive: r.isActive,
    });
  };

  const parseRecipients = (raw: string): string[] | null => {
    const list = raw
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const bad = list.filter((e) => !EMAIL_RE.test(e));
    if (bad.length) {
      setFormError(`Not a valid email address: ${bad.join(', ')}`);
      return null;
    }
    return list;
  };

  const runPreview = (title: string, fetcher: () => Promise<ReportDataset>) => {
    setPreview({ title, data: null, loading: true });
    fetcher()
      .then((data) => setPreview({ title, data, loading: false }))
      .catch((err) => {
        setPreview(null);
        toast({ title: 'Preview failed', description: apiErrorMessage(err, 'Could not build the report'), variant: 'destructive' });
      });
  };

  const periodFor = (r: SavedReport) => {
    const to = new Date();
    return { from: isoDay(new Date(to.getTime() - r.periodDays * 86400000)), to: isoDay(to) };
  };

  const downloadNow = () => {
    if (!form) return;
    if (form.from > form.to) {
      setFormError('"From" must be on or before "To"');
      return;
    }
    setFormError(null);
    act('form-download', () => AfterSalesAnalyticsService.downloadTemplate(form.template, form.from, form.to, form.format), 'Download failed');
  };

  const saveReport = () => {
    if (!form) return;
    if (!form.name.trim()) {
      setFormError('Give the report a name');
      return;
    }
    const recipients = parseRecipients(form.recipients);
    if (!recipients) return;
    if (form.frequency !== 'on_demand' && recipients.length === 0) {
      setFormError('A scheduled report needs at least one email recipient');
      return;
    }
    const body = {
      name: (form.name ?? '').trim(),
      template: form.template,
      description: (form.description ?? '').trim() || undefined,
      frequency: form.frequency,
      format: form.format,
      periodDays: form.periodDays,
      recipients,
      isActive: form.isActive,
    };
    act(
      'form-save',
      async () => {
        if (editingId) {
          const updated = await AfterSalesAnalyticsService.updateReport(editingId, body);
          setReports((rs) => rs.map((r) => (r.id === updated.id ? updated : r)));
          toast({ title: 'Report updated', description: updated.name });
        } else {
          const created = await AfterSalesAnalyticsService.createReport(body);
          setReports((rs) => [created, ...rs]);
          toast({
            title: 'Report saved',
            description: created.nextRunAt ? `Next run ${fmtDate(created.nextRunAt)}` : 'Run it any time from Saved Reports',
          });
          setActiveTab('scheduled');
        }
        setForm(null);
      },
      'Could not save the report',
    );
  };

  const runNow = (r: SavedReport) =>
    act(
      `run-${r.id}`,
      async () => {
        const res = await AfterSalesAnalyticsService.runReport(r.id);
        setReports((rs) => rs.map((x) => (x.id === r.id ? { ...x, ...res } : x)));
        toast({
          title: 'Report generated',
          description:
            (r.recipients ?? []).length === 0
              ? `${res.lastRowCount ?? 0} rows. No recipients, so nothing was emailed: use Download.`
              : `${res.lastRowCount ?? 0} rows, emailed to ${res.emailed} of ${(r.recipients ?? []).length} recipient(s).`,
          variant: res.lastError ? 'destructive' : undefined,
        });
      },
      'Report run failed',
    );

  const duplicate = (r: SavedReport) =>
    act(
      `copy-${r.id}`,
      async () => {
        const copy = await AfterSalesAnalyticsService.duplicateReport(r.id);
        setReports((rs) => [copy, ...rs]);
        toast({ title: 'Report duplicated', description: `${copy.name} (paused until you activate it)` });
      },
      'Could not duplicate the report',
    );

  const remove = (r: SavedReport) =>
    act(
      `del-${r.id}`,
      async () => {
        await AfterSalesAnalyticsService.deleteReport(r.id);
        setReports((rs) => rs.filter((x) => x.id !== r.id));
        setConfirmDelete(null);
        toast({ title: 'Report deleted', description: r.name });
      },
      'Could not delete the report',
    );

  const formTemplate = form ? templateOf(form.template) : undefined;

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Reports Center</h1>
          <p className="text-sm text-gray-500 mt-1">Generate, schedule, and manage after-sales service reports</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            aria-label="Show"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All saved reports</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="scheduled">Scheduled</option>
            <option value="on_demand">On demand</option>
          </select>
          <Button
            onClick={() => setActiveTab('templates')}
          >
            <Plus />
            Generate New Report
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Scheduled Reports</span>
            <Calendar className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{stats.scheduled}</div>
          <div className="text-xs text-gray-500 mt-1">{stats.activeSchedules} active schedules</div>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Run in Last 24h</span>
            <FileText className="w-4 h-4 text-green-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{stats.runToday}</div>
          <div className="text-xs text-gray-500 mt-1">of {reports.length} saved reports</div>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Report Templates</span>
            <FileSpreadsheet className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{templates.length}</div>
          <div className="text-xs text-gray-500 mt-1">Available templates</div>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">Last Run Failed</span>
            <AlertCircle className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{stats.failing}</div>
          <div className="text-xs text-gray-500 mt-1">Reports with a delivery error</div>
        </div>
      </div>

      <div className="border-b border-gray-200">
        <div className="flex gap-2">
          {(['scheduled', 'templates'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-3 px-1 border-b-2 text-sm font-medium transition-colors ${
                activeTab === tab
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              {tab === 'scheduled' ? `Saved Reports (${visible.length})` : `Report Templates (${templates.length})`}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-6 text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading reports…
        </div>
      )}
      {loadError && !loading && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 flex items-center justify-between">
          <span>{loadError}</span>
          <button onClick={load} className="text-sm font-medium underline">
            Try again
          </button>
        </div>
      )}

      {!loading && !loadError && activeTab === 'scheduled' && (
        <div className="space-y-2">
          {visible.length === 0 && (
            <div className="bg-white border border-gray-200 rounded-lg p-3 text-center text-gray-600">
              {reports.length === 0
                ? 'No saved reports yet. Pick a template to generate a report or schedule one.'
                : 'No saved reports match this filter.'}
              {reports.length === 0 && (
                <div className="mt-3">
                  <button onClick={() => setActiveTab('templates')} className="text-blue-600 hover:underline text-sm">
                    Browse templates
                  </button>
                </div>
              )}
            </div>
          )}
          {visible.map((report) => (
            <div key={report.id} className="bg-white p-3 rounded-lg border border-gray-200">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{report.name}</h3>
                    <span
                      className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                        report.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {report.isActive ? 'Active' : 'Paused'}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${FREQUENCY_COLORS[report.frequency]}`}>
                      {freqLabel(report.frequency)}
                    </span>
                  </div>
                  {report.description && <p className="text-sm text-gray-600 mb-2">{report.description}</p>}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                    <div>
                      <span className="text-gray-500">Template:</span>
                      <span className="ml-2 font-medium text-gray-900">{templateOf(report.template)?.name ?? report.template}</span>
                    </div>
                    <div>
                      <span className="text-gray-500">Format / period:</span>
                      <span className="ml-2 font-medium text-gray-900">
                        {(report.format ?? '').toUpperCase()}, last {report.periodDays} days
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-500">Last Generated:</span>
                      <span className="ml-2 font-medium text-gray-900">
                        {fmtDate(report.lastGeneratedAt)}
                        {report.lastRowCount !== null ? ` (${report.lastRowCount} rows)` : ''}
                      </span>
                    </div>
                    {report.frequency !== 'on_demand' && (
                      <div>
                        <span className="text-gray-500">Next Run:</span>
                        <span className="ml-2 font-medium text-gray-900">
                          {report.isActive ? fmtDate(report.nextRunAt) : 'Paused'}
                        </span>
                      </div>
                    )}
                  </div>
                  {(report.recipients ?? []).length > 0 && (
                    <div className="mt-3 flex items-center gap-2 text-sm">
                      <Mail className="w-4 h-4 text-gray-400" />
                      <span className="text-gray-500">Recipients:</span>
                      <span className="text-gray-700">{(report.recipients ?? []).join(', ')}</span>
                    </div>
                  )}
                  {report.lastError && (
                    <div className="mt-2 text-sm text-red-600 flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" /> {report.lastError}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <Button
                    variant="ghost"
                    title="Run now and email recipients"
                    aria-label="Run now"
                    disabled={busy !== null}
                    onClick={() => runNow(report)}
                  >
                    {busy === `run-${report.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Preview"
                    aria-label="Preview"
                    onClick={() => {
                      const p = periodFor(report);
                      runPreview(report.name, () => AfterSalesAnalyticsService.preview(report.template, p.from, p.to));
                    }}
                  >
                    <Eye />
                  </Button>
                  <Button
                    variant="ghost"
                    title={`Download ${(report.format ?? '').toUpperCase()}`}
                    aria-label="Download"
                    disabled={busy !== null}
                    onClick={() =>
                      act(`dl-${report.id}`, () => AfterSalesAnalyticsService.downloadReport(report.id, report.name), 'Download failed')
                    }
                  >
                    {busy === `dl-${report.id}` ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Settings"
                    aria-label="Settings"
                    onClick={() => openEdit(report)}
                  >
                    <Settings />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Duplicate"
                    aria-label="Duplicate"
                    disabled={busy !== null}
                    onClick={() => duplicate(report)}
                  >
                    <Copy />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Delete"
                    aria-label="Delete"
                    onClick={() => setConfirmDelete(report)}
                    className="text-red-700"
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && !loadError && activeTab === 'templates' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {templates.map((template) => (
            <div
              key={template.key}
              className="bg-white p-3 rounded-lg border border-gray-200 hover:border-blue-300 cursor-pointer"
              onClick={() => openTemplate(template)}
            >
              <div className="flex items-start justify-between mb-2">
                <div className="bg-gray-50 p-3 rounded-lg">{ICONS[template.key]}</div>
                <span className="text-xs px-1.5 py-0.5 bg-blue-50 text-blue-700 rounded">{template.category}</span>
              </div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{template.name}</h3>
              <p className="text-sm text-gray-600 mb-2">{template.description}</p>
              <div className="flex flex-wrap gap-1 mb-2">
                {(template.dataPoints ?? []).map((point) => (
                  <span key={point} className="text-xs px-2 py-1 bg-gray-100 text-gray-700 rounded">
                    {point}
                  </span>
                ))}
              </div>
              <div className="flex items-center justify-end pt-3 border-t border-gray-200">
                <Button
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    openTemplate(template);
                  }}
                >
                  <Play />
                  Generate
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalWrapper
        isOpen={form !== null}
        onClose={() => setForm(null)}
        title={editingId ? 'Report settings' : formTemplate?.name ?? 'Generate report'}
        description={editingId ? formTemplate?.name : formTemplate?.description}
        size="lg"
      >
        {form && (
          <div className="space-y-3">
            {formError && <div className="bg-red-50 border border-red-200 text-red-700 rounded p-2 text-sm">{formError}</div>}

            {!editingId && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date range (to generate now)</label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-gray-500">
                    From
                    <input
                      type="date"
                      value={form.from}
                      onChange={(e) => setForm({ ...form, from: e.target.value })}
                      className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                    />
                  </label>
                  <label className="text-xs text-gray-500">
                    To
                    <input
                      type="date"
                      value={form.to}
                      onChange={(e) => setForm({ ...form, to: e.target.value })}
                      className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                    />
                  </label>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Output format</label>
              <div className="grid grid-cols-3 gap-3">
                {FORMATS.map((f) => (
                  <label
                    key={f.value}
                    className={`flex items-center gap-2 p-3 border rounded-md cursor-pointer ${
                      form.format === f.value ? 'border-blue-500 bg-blue-50' : 'border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="format"
                      value={f.value}
                      checked={form.format === f.value}
                      onChange={() => setForm({ ...form, format: f.value })}
                    />
                    <span className="text-sm">{f.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="border-t border-gray-200 pt-3 space-y-3">
              <div className="text-sm font-medium text-gray-700">
                {editingId ? 'Saved report' : 'Save or schedule (optional)'}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-gray-500 col-span-2">
                  Name
                  <input
                    value={form.name}
                    maxLength={200}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                  />
                </label>
                <label className="text-xs text-gray-500">
                  Schedule
                  <select
                    value={form.frequency}
                    onChange={(e) => setForm({ ...form, frequency: e.target.value as ReportFrequency })}
                    className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                  >
                    {FREQUENCIES.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-gray-500">
                  Covers the last (days)
                  <input
                    type="number"
                    min={1}
                    max={730}
                    value={form.periodDays}
                    onChange={(e) => setForm({ ...form, periodDays: Math.max(1, Math.min(730, Number(e.target.value) || 1)) })}
                    className="h-8 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                  />
                </label>
                <label className="text-xs text-gray-500 col-span-2">
                  Email recipients (comma separated)
                  <textarea
                    rows={2}
                    value={form.recipients}
                    onChange={(e) => setForm({ ...form, recipients: e.target.value })}
                    placeholder="ops@example.com, quality@example.com"
                    className="py-1.5 mt-1 w-full text-gray-900 rounded border border-gray-300 px-2 text-sm"
                  />
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 col-span-2">
                  <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                  Active (scheduled runs happen only while active)
                </label>
              </div>
            </div>

            {formTemplate && (
              <div className="bg-gray-50 p-3 rounded-md">
                <div className="text-xs font-medium text-gray-500 mb-2">Includes</div>
                <div className="grid grid-cols-2 gap-1">
                  {(formTemplate.dataPoints ?? []).map((p) => (
                    <div key={p} className="flex items-center gap-2 text-sm text-gray-700">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                      {p}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() => setForm(null)}
              >
                Cancel
              </Button>
              {!editingId && (
                <>
                  <Button
                    variant="outline"
                    onClick={() => runPreview(form.name || 'Preview', () => AfterSalesAnalyticsService.preview(form.template, form.from, form.to))}
                  >
                    <Eye /> Preview
                  </Button>
                  <Button
                    onClick={downloadNow}
                    disabled={busy !== null}
                  >
                    {busy === 'form-download' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                    Generate Report
                  </Button>
                </>
              )}
              <Button
                onClick={saveReport}
                disabled={busy !== null}
              >
                {busy === 'form-save' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editingId ? 'Save changes' : 'Save report'}
              </Button>
            </div>
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper
        isOpen={preview !== null}
        onClose={() => setPreview(null)}
        title={preview?.title ?? 'Preview'}
        description={preview?.data?.subtitle}
        size="xl"
      >
        {preview?.loading && (
          <div className="flex items-center justify-center py-6 text-gray-500">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> Building report…
          </div>
        )}
        {preview?.data && (
          <div className="space-y-2">
            {preview.data.summary && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {Object.entries(preview.data.summary).map(([k, v]) => (
                  <div key={k} className="bg-gray-50 rounded p-2">
                    <div className="text-xs text-gray-500">{k}</div>
                    <div className="text-sm font-semibold text-gray-900">{String(v)}</div>
                  </div>
                ))}
              </div>
            )}
            {(preview.data.rows ?? []).length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-3">No records in this period.</p>
            ) : (
              <div className="overflow-auto max-h-[50vh] border border-gray-200 rounded">
                <DataGrid emptyText={null}>
                  <thead className="sticky top-0">
                    <tr>
                      {(preview.data.columns ?? []).map((c) => (
                        <th key={c.key} className={`px-2 py-2 font-medium text-gray-600 ${c.numeric ? 'text-right' : 'text-left'}`}>
                          {c.header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.data.rows.slice(0, 200).map((row, i) => (
                      <tr key={i}>
                        {preview.data!.columns.map((c) => (
                          <td key={c.key} className={`px-2 py-1 text-gray-800 ${c.numeric ? 'text-right' : ''}`}>
                            {row[c.key] === null || row[c.key] === undefined ? '' : String(row[c.key])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            )}
            {(preview.data.rows ?? []).length > 200 && (
              <p className="text-xs text-gray-500">Showing 200 of {(preview.data.rows ?? []).length} rows. Download for the full report.</p>
            )}
          </div>
        )}
      </ModalWrapper>

      <ModalWrapper
        isOpen={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title="Delete report?"
        description={confirmDelete ? `"${confirmDelete.name}" and its schedule will be removed. This cannot be undone.` : undefined}
        size="sm"
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => setConfirmDelete(null)}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => confirmDelete && remove(confirmDelete)}
            disabled={busy !== null}
          >
            Delete
          </Button>
        </div>
      </ModalWrapper>
    </div>
  );
}
