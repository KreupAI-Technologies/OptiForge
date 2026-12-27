'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { Plus, Trash2, Play } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  crmService,
  type ReportDataSource,
  type ReportDateRange,
  type ReportDefinition,
  type ReportRunResult,
  type SavedReportRecord,
} from '@/services/crm.service';
import { ReportResultTable } from './ReportResultTable';

export const REPORT_SOURCES: { value: ReportDataSource; label: string }[] = [
  { value: 'leads', label: 'Leads' },
  { value: 'opportunities', label: 'Opportunities' },
  { value: 'customers', label: 'Customers' },
  { value: 'contacts', label: 'Contacts' },
  { value: 'activities', label: 'Activities' },
  { value: 'contracts', label: 'Contracts' },
  { value: 'tickets', label: 'Support tickets' },
];

/** Common fields per source, offered as suggestions (any field of the record works). */
export const REPORT_FIELDS: Record<ReportDataSource, string[]> = {
  leads: ['status', 'rating', 'leadSource', 'campaign', 'assignedTo', 'industry', 'country', 'estimatedValue', 'probability', 'leadScore', 'createdAt', 'wonAt'],
  opportunities: ['stage', 'ownerName', 'customerName', 'leadSource', 'amount', 'probability', 'expectedCloseDate', 'actualCloseDate', 'createdAt'],
  customers: ['status', 'segment', 'industry', 'region', 'accountManager', 'customerLifecycleStage', 'lifetimeValue', 'totalOrders', 'createdAt'],
  contacts: ['status', 'contactType', 'department', 'customerName', 'city', 'country', 'value', 'createdAt'],
  activities: ['type', 'status', 'priority', 'assignedToName', 'outcome', 'duration', 'createdAt', 'completedDate'],
  contracts: ['status', 'type', 'customerName', 'ownerName', 'contractValue', 'billingCycle', 'startDate', 'endDate', 'createdAt'],
  tickets: ['status', 'priority', 'type', 'category', 'assignedToName', 'customerName', 'createdAt', 'resolvedAt'],
};

const OPERATORS = [
  ['equals', 'equals'],
  ['not_equals', 'is not'],
  ['contains', 'contains'],
  ['not_contains', 'does not contain'],
  ['in', 'is one of (comma list)'],
  ['greater_than', '>'],
  ['greater_or_equal', '≥'],
  ['less_than', '<'],
  ['less_or_equal', '≤'],
  ['is_empty', 'is empty'],
  ['is_not_empty', 'is not empty'],
] as const;

const DATE_RANGES: { value: ReportDateRange; label: string }[] = [
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'last_quarter', label: 'Last 90 days' },
  { value: 'last_year', label: 'Last 12 months' },
  { value: 'all_time', label: 'All time' },
  { value: 'custom', label: 'Custom range' },
];

const CATEGORIES = ['sales', 'customers', 'revenue', 'activities', 'performance', 'custom'];
const TYPES = [
  ['table', 'Table'],
  ['bar_chart', 'Bar chart'],
  ['pie_chart', 'Pie chart'],
  ['line_chart', 'Line chart'],
  ['metric_card', 'Metric card'],
] as const;

type MetricRow = { fn: 'count' | 'sum' | 'avg' | 'min' | 'max'; field: string };

const toMetricRows = (metrics: string[] | undefined): MetricRow[] =>
  (metrics?.length ? metrics : ['count']).map((m) => {
    const [fn, field] = m.split(':');
    return { fn: (fn as MetricRow['fn']) || 'count', field: field ?? '' };
  });

export interface ReportBuilderProps {
  /** Existing report to edit; omit to create. */
  report?: SavedReportRecord | null;
  createdBy?: string;
  onClose: () => void;
  onSaved: (r: SavedReportRecord) => void;
}

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

export function ReportBuilderDialog({ report, createdBy, onClose, onSaved }: ReportBuilderProps) {
  const def = report?.definition ?? null;
  const [name, setName] = useState(report?.name ?? '');
  const [description, setDescription] = useState(report?.description ?? '');
  const [category, setCategory] = useState(report?.category ?? 'custom');
  const [reportType, setReportType] = useState(report?.reportType ?? 'table');
  const [dataSource, setDataSource] = useState<ReportDataSource>(
    // A report can carry a module name ("sales") that is not a data source.
    [def?.dataSource, report?.module].find((v): v is ReportDataSource => !!v && v in REPORT_FIELDS) ?? 'leads',
  );
  const [metrics, setMetrics] = useState<MetricRow[]>(toMetricRows(def?.metrics));
  const [dimensions, setDimensions] = useState((def?.dimensions ?? []).join(', '));
  const [filters, setFilters] = useState(Array.isArray(def?.filters) ? def.filters : []);
  const [dateRange, setDateRange] = useState<ReportDateRange>(def?.dateRange ?? 'last_30_days');
  const [dateField, setDateField] = useState(def?.dateField ?? 'createdAt');
  const [dateFrom, setDateFrom] = useState(def?.dateFrom ?? '');
  const [dateTo, setDateTo] = useState(def?.dateTo ?? '');
  const [status, setStatus] = useState(def?.status ?? 'active');
  const [preview, setPreview] = useState<ReportRunResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fieldListId = 'report-fields';

  const buildDefinition = (): ReportDefinition => ({
    ...(def ?? {}),
    dataSource,
    metrics: metrics.map((m) => (m.fn === 'count' ? 'count' : `${m.fn}:${(m.field ?? '').trim()}`)),
    dimensions: dimensions
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean),
    filters: filters.filter((f) => (f.field ?? '').trim()),
    dateRange,
    dateField: dateField.trim() || 'createdAt',
    ...(dateRange === 'custom' ? { dateFrom, dateTo } : { dateFrom: undefined, dateTo: undefined }),
    status: status as ReportDefinition['status'],
  });

  const validate = (): string | null => {
    if (metrics.some((m) => m.fn !== 'count' && !m.field.trim())) return 'Pick a field for every sum / average / min / max metric.';
    if (dateRange === 'custom' && !dateFrom && !dateTo) return 'Give a start or end date for the custom range.';
    return null;
  };

  const runPreview = async () => {
    const problem = validate();
    if (problem) return setError(problem);
    setPreviewing(true);
    setError(null);
    try {
      setPreview(await crmService.savedReports.preview(buildDefinition()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Preview failed');
    } finally {
      setPreviewing(false);
    }
  };

  const save = async () => {
    if (!name.trim()) return setError('Give the report a name.');
    const problem = validate();
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const body = {
      name: name.trim(),
      description: description.trim() || null,
      category,
      reportType,
      module: dataSource,
      definition: JSON.stringify(buildDefinition()),
      ...(report ? {} : { createdBy: createdBy ?? null }),
    };
    try {
      const saved = report
        ? await crmService.savedReports.update(report.id, body)
        : await crmService.savedReports.create(body);
      onSaved(saved as SavedReportRecord);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the report');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={report ? `Edit report: ${report.name}` : 'New report'}
      subtitle="Reports run on your company's live CRM records"
      onClose={onClose}
      onSubmit={save}
      submitLabel={report ? 'Save changes' : 'Create report'}
      busy={busy}
      error={error}
      wide
    >
      <datalist id={fieldListId}>
        {REPORT_FIELDS[dataSource].map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Name *</span>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Data source</span>
          <select className={inputCls} value={dataSource} onChange={(e) => setDataSource(e.target.value as ReportDataSource)}>
            {REPORT_SOURCES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm md:col-span-2">
          <span className="block font-medium text-gray-700 mb-1">Description</span>
          <input className={inputCls} value={description ?? ''} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Category</span>
          <select className={inputCls} value={category ?? 'custom'} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Visualisation</span>
          <select className={inputCls} value={reportType} onChange={(e) => setReportType(e.target.value)}>
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Date range</span>
          <select className={inputCls} value={dateRange} onChange={(e) => setDateRange(e.target.value as ReportDateRange)}>
            {DATE_RANGES.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Date field</span>
          <input className={inputCls} list={fieldListId} value={dateField} onChange={(e) => setDateField(e.target.value)} />
        </label>
        {dateRange === 'custom' && (
          <>
            <label className="text-sm">
              <span className="block font-medium text-gray-700 mb-1">From</span>
              <input type="date" className={inputCls} value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </label>
            <label className="text-sm">
              <span className="block font-medium text-gray-700 mb-1">To</span>
              <input type="date" className={inputCls} value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </label>
          </>
        )}
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Status</span>
          <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="block font-medium text-gray-700 mb-1">Group by (comma separated)</span>
          <input
            className={inputCls}
            list={fieldListId}
            value={dimensions}
            placeholder="e.g. status, createdAt:month"
            onChange={(e) => setDimensions(e.target.value)}
          />
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm font-medium text-gray-700">Metrics</span>
          <button
            type="button"
            onClick={() => setMetrics([...metrics, { fn: 'sum', field: '' }])}
            className="text-xs text-blue-600 flex items-center gap-1"
          >
            <Plus className="h-3 w-3" /> Add metric
          </button>
        </div>
        <div className="space-y-2">
          {metrics.map((m, i) => (
            <div key={i} className="flex gap-2">
              <select
                className={`${inputCls} w-40`}
                value={m.fn}
                onChange={(e) => setMetrics(metrics.map((x, j) => (j === i ? { ...x, fn: e.target.value as MetricRow['fn'] } : x)))}
              >
                <option value="count">Count</option>
                <option value="sum">Sum</option>
                <option value="avg">Average</option>
                <option value="min">Minimum</option>
                <option value="max">Maximum</option>
              </select>
              {m.fn !== 'count' && (
                <input
                  className={inputCls}
                  list={fieldListId}
                  placeholder="Numeric field"
                  value={m.field}
                  onChange={(e) => setMetrics(metrics.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))}
                />
              )}
              {metrics.length > 1 && (
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label="Remove metric"
                  onClick={() => setMetrics(metrics.filter((_, j) => j !== i))}
                  className="text-red-700"
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-sm font-medium text-gray-700">Filters (all must match)</span>
          <button
            type="button"
            onClick={() => setFilters([...filters, { field: '', operator: 'equals', value: '' }])}
            className="text-xs text-blue-600 flex items-center gap-1"
          >
            <Plus className="h-3 w-3" /> Add filter
          </button>
        </div>
        {filters.length === 0 && <p className="text-xs text-gray-500">No filters: every record in the date range counts.</p>}
        <div className="space-y-2">
          {filters.map((f, i) => (
            <div key={i} className="flex gap-2">
              <input
                className={inputCls}
                list={fieldListId}
                placeholder="Field"
                value={f.field}
                onChange={(e) => setFilters(filters.map((x, j) => (j === i ? { ...x, field: e.target.value } : x)))}
              />
              <select
                className={`${inputCls} w-48`}
                value={f.operator}
                onChange={(e) => setFilters(filters.map((x, j) => (j === i ? { ...x, operator: e.target.value } : x)))}
              >
                {OPERATORS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              {f.operator !== 'is_empty' && f.operator !== 'is_not_empty' && (
                <input
                  className={inputCls}
                  placeholder="Value"
                  value={f.value ?? ''}
                  onChange={(e) => setFilters(filters.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                />
              )}
              <Button
                variant="ghost"
                size="icon"
                type="button"
                aria-label="Remove filter"
                onClick={() => setFilters(filters.filter((_, j) => j !== i))}
                className="text-red-700"
              >
                <Trash2 />
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t pt-3">
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={runPreview}
          disabled={previewing}
        >
          <Play /> {previewing ? 'Running…' : 'Preview on live data'}
        </Button>
        {preview && (
          <div className="mt-3">
            <ReportResultTable result={preview} />
          </div>
        )}
      </div>
    </Shell>
  );
}
