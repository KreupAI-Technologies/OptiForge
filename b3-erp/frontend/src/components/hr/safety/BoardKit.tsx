'use client';

import React from 'react';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';

export const inputCls = 'mt-1 w-full border rounded px-2 py-1.5';
export const btn = 'px-2 py-1 text-xs rounded border disabled:opacity-50';
export const btnPrimary = `${btn} bg-blue-600 text-white border-blue-600`;
export const btnGood = `${btn} bg-green-600 text-white border-green-600`;
export const today = () => new Date().toISOString().slice(0, 10);

export const TONE: Record<string, string> = {
  scheduled: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-600',
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-green-100 text-green-800',
  retired: 'bg-gray-100 text-gray-500',
  issued: 'bg-blue-100 text-blue-800',
  returned: 'bg-green-100 text-green-800',
  replaced: 'bg-amber-100 text-amber-800',
  lost: 'bg-red-100 text-red-800',
  'in-stock': 'bg-green-100 text-green-800',
  reorder: 'bg-amber-100 text-amber-800',
  'out-of-stock': 'bg-red-100 text-red-800',
  identified: 'bg-amber-100 text-amber-800',
  assessed: 'bg-blue-100 text-blue-800',
  controlled: 'bg-purple-100 text-purple-800',
  closed: 'bg-green-100 text-green-800',
  Low: 'bg-green-100 text-green-800',
  Medium: 'bg-yellow-100 text-yellow-800',
  High: 'bg-orange-100 text-orange-800',
  Critical: 'bg-red-100 text-red-800',
};

export function Pill({ value }: { value?: string | null }) {
  if (!value) return <span className="text-gray-400">—</span>;
  return <span className={`px-2 py-0.5 rounded-full text-xs whitespace-nowrap ${TONE[value] ?? 'bg-gray-100 text-gray-700'}`}>{value}</span>;
}

export function BoardHeader({
  icon,
  title,
  subtitle,
  onRefresh,
  onExport,
  actionLabel,
  onAction,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onRefresh: () => void;
  onExport?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          {icon} {title}
        </h1>
        <p className="text-sm text-gray-600">{subtitle}</p>
      </div>
      <div className="flex gap-2">
        <button onClick={onRefresh} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
        {onExport && (
          <button onClick={onExport} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
        )}
        {actionLabel && onAction && (
          <button onClick={onAction} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function StatGrid({ stats }: { stats: ReadonlyArray<readonly [string, React.ReactNode]> }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
      {stats.map(([l, v]) => (
        <div key={l} className="bg-white border rounded-lg p-3">
          <div className="text-xs text-gray-500">{l}</div>
          <div className="text-xl font-semibold">{v}</div>
        </div>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-80">
      <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
      <input className="pl-8 pr-3 py-2 border rounded-lg text-sm w-full" placeholder="Search" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function Notices({ error, notice }: { error: string | null; notice: string | null }) {
  return (
    <>
      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}
    </>
  );
}

export function TableShell({ head, loading, empty, cols, children }: { head: string[]; loading: boolean; empty: boolean; cols?: number; children: React.ReactNode }) {
  const span = cols ?? head.length;
  return (
    <div className="bg-white border rounded-lg overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-gray-600">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading && (
            <tr>
              <td colSpan={span} className="px-3 py-6 text-center text-gray-500">Loading…</td>
            </tr>
          )}
          {!loading && empty && (
            <tr>
              <td colSpan={span} className="px-3 py-6 text-center text-gray-500">Nothing here yet.</td>
            </tr>
          )}
          {children}
        </tbody>
      </table>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="text-gray-700">{label}</span>
      {children}
    </label>
  );
}

/** Runs a board action: busy flag, error capture, success notice and reload. */
export function useBoardAction(load: () => void, apiError: (e: unknown, f: string) => string) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const run = React.useCallback(
    async (fn: () => Promise<unknown>, message: string, after?: () => void): Promise<boolean> => {
      setBusy(true);
      setError(null);
      try {
        await fn();
        setNotice(message);
        after?.();
        load();
        return true;
      } catch (e) {
        setError(apiError(e, 'That did not work'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [load, apiError],
  );
  return { busy, error, setError, notice, setNotice, run };
}
