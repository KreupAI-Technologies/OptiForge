'use client';

import { useState, type ReactNode } from 'react';
import { AlertCircle, ChevronDown, ChevronRight, Download, Loader2, Printer, RefreshCw } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
  FinancialReportsService,
  type ExportFormat,
  type StatementName,
  type StatementSection,
} from '@/services/financial-reports.service';
import { EXPORT_EXTENSION, PERIOD_OPTIONS, formatAmount, formatPercent, saveBlob, type PeriodKey } from './statement-periods';

/** Page frame: title, period controls, export and print, and the loading / error states. */
export function StatementFrame(props: {
  title: string;
  subtitle: string;
  /** Leave out for a page with no statement export. */
  statement?: StatementName;
  exportRange?: { startDate?: string; endDate: string };
  controls: ReactNode;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const download = async (format: ExportFormat) => {
    if (!props.statement || !props.exportRange) return;
    setBusy(format);
    try {
      const blob = await FinancialReportsService.exportStatement(props.statement, format, props.exportRange);
      saveBlob(blob, `${props.statement}-${props.exportRange.endDate}.${EXPORT_EXTENSION[format]}`);
    } catch (e) {
      toast({ title: 'Export failed', description: e instanceof Error ? e.message : 'Could not export', variant: 'destructive' });
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="w-full space-y-4 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{props.title}</h1>
          <p className="text-sm text-gray-600">{props.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {props.statement && (['pdf', 'excel', 'csv'] as ExportFormat[]).map((f) => (
            <button
              key={f}
              onClick={() => download(f)}
              disabled={busy !== null || props.loading}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              {busy === f ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {f === 'excel' ? 'Excel' : f.toUpperCase()}
            </button>
          ))}
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50"
          >
            <Printer className="h-4 w-4" /> Print
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3 print:hidden">{props.controls}</div>
      {props.loading ? (
        <div className="flex items-center gap-2 rounded-lg bg-white p-4 text-sm text-gray-500 shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : props.error ? (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4" /> {props.error}
          </span>
          <button onClick={props.onRetry} className="inline-flex items-center gap-1 font-medium hover:underline">
            <RefreshCw className="h-4 w-4" /> Retry
          </button>
        </div>
      ) : (
        props.children
      )}
    </div>
  );
}

export function PeriodControls(props: {
  period: PeriodKey;
  onPeriod: (p: PeriodKey) => void;
  custom: { from: string; to: string };
  onCustom: (c: { from: string; to: string }) => void;
}) {
  return (
    <>
      <label className="text-sm">
        <span className="mb-1 block text-xs text-gray-500">Period</span>
        <select
          value={props.period}
          onChange={(e) => props.onPeriod(e.target.value as PeriodKey)}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
        >
          {PERIOD_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      {props.period === 'custom' && (
        <>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">From</span>
            <input
              type="date"
              value={props.custom.from}
              onChange={(e) => props.onCustom({ ...props.custom, from: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-xs text-gray-500">To</span>
            <input
              type="date"
              value={props.custom.to}
              onChange={(e) => props.onCustom({ ...props.custom, to: e.target.value })}
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            />
          </label>
        </>
      )}
    </>
  );
}

export function Figure({ label, value, note, tone = 'text-gray-900' }: { label: string; value: ReactNode; note?: ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
    </div>
  );
}

/** One statement section: a heading row that expands to its accounts, and its total. */
export function SectionRows({
  section,
  currency,
  compare,
  defaultOpen = true,
}: {
  section: StatementSection;
  currency: string;
  compare: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const cols = compare ? 4 : 2;
  return (
    <>
      <tr className="bg-gray-50">
        <td colSpan={cols} className="px-4 py-2">
          <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-sm font-semibold text-gray-900">
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            {section.name}
            <span className="ml-1 text-xs font-normal text-gray-500">({(section.items ?? []).length})</span>
          </button>
        </td>
      </tr>
      {open &&
        ((section.items ?? []).length ? (
          (section.items ?? []).map((i) => (
            <tr key={i.accountId} className="border-t border-gray-100">
              <td className="px-4 py-1.5 pl-10 text-sm text-gray-700">
                {i.accountCode && <span className="mr-2 font-mono text-xs text-gray-400">{i.accountCode}</span>}
                {i.accountName}
              </td>
              <td className="px-4 py-1.5 text-right text-sm tabular-nums">{formatAmount(i.amount, currency)}</td>
              {compare && <td className="px-4 py-1.5 text-right text-sm tabular-nums text-gray-500">{formatAmount(i.previousAmount, currency)}</td>}
              {compare && <td className="px-4 py-1.5 text-right text-xs text-gray-500">{formatPercent(i.variancePercent)}</td>}
            </tr>
          ))
        ) : (
          <tr className="border-t border-gray-100">
            <td colSpan={cols} className="px-4 py-1.5 pl-10 text-sm text-gray-400">
              Nothing posted
            </td>
          </tr>
        ))}
      <TotalRow label={`Total ${section.name}`} current={section.total} previous={section.previousTotal} change={section.variancePercent} currency={currency} compare={compare} />
    </>
  );
}

export function TotalRow({
  label,
  current,
  previous,
  change,
  currency,
  compare,
  strong = false,
}: {
  label: string;
  current: number;
  previous: number;
  change?: number | null;
  currency: string;
  compare: boolean;
  strong?: boolean;
}) {
  const cls = strong ? 'border-t-2 border-gray-300 bg-blue-50 font-bold' : 'border-t border-gray-200 font-semibold';
  const pct = change !== undefined ? change : previous ? ((current - previous) / Math.abs(previous)) * 100 : null;
  return (
    <tr className={cls}>
      <td className="px-4 py-2 text-sm">{label}</td>
      <td className={`px-4 py-2 text-right text-sm tabular-nums ${current < 0 ? 'text-red-600' : ''}`}>{formatAmount(current, currency)}</td>
      {compare && <td className="px-4 py-2 text-right text-sm tabular-nums text-gray-500">{formatAmount(previous, currency)}</td>}
      {compare && <td className="px-4 py-2 text-right text-xs text-gray-500">{formatPercent(pct)}</td>}
    </tr>
  );
}

export function StatementTable({ heads, compare, children }: { heads: [string, string]; compare: boolean; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
      <table className="w-full">
        <thead className="bg-gray-100 text-xs uppercase text-gray-600">
          <tr>
            <th className="px-4 py-2 text-left">Particulars</th>
            <th className="px-4 py-2 text-right">{heads[0]}</th>
            {compare && <th className="px-4 py-2 text-right">{heads[1]}</th>}
            {compare && <th className="px-4 py-2 text-right">Change</th>}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
