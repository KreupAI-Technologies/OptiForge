'use client';

import React from 'react';
import { RefreshCw, Search } from 'lucide-react';

export const STATUS_TONE: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  pending: 'bg-yellow-100 text-yellow-800',
  approved: 'bg-blue-100 text-blue-800',
  rejected: 'bg-red-100 text-red-700',
  paid: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-200 text-gray-600',
  completed: 'bg-green-100 text-green-800',
  disbursed: 'bg-indigo-100 text-indigo-800',
  settled: 'bg-green-100 text-green-800',
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${STATUS_TONE[status] ?? 'bg-gray-100 text-gray-700'}`}>
      {label ?? status}
    </span>
  );
}

export function Tiles({ items }: { items: { label: string; value: React.ReactNode; hint?: string }[] }) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
      {items.map((t) => (
        <div key={t.label} className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="text-xs text-gray-500">{t.label}</div>
          <div className="text-xl font-semibold text-gray-900">{t.value}</div>
          {t.hint && <div className="text-xs text-gray-400">{t.hint}</div>}
        </div>
      ))}
    </div>
  );
}

export function Toolbar({
  search,
  onSearch,
  status,
  onStatus,
  statuses,
  onReload,
  children,
}: {
  search: string;
  onSearch: (v: string) => void;
  status: string;
  onStatus: (v: string) => void;
  statuses: { value: string; label: string }[];
  onReload: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-3">
      <div className="relative flex-1 min-w-[200px]">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
        <input
          className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
          placeholder="Search by number, employee, purpose..."
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>
      {statuses.length > 1 && (
        <select className="border border-gray-300 rounded-lg px-3 py-2 text-sm" value={status} onChange={(e) => onStatus(e.target.value)}>
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      )}
      <button type="button" onClick={onReload} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50" title="Reload">
        <RefreshCw className="h-4 w-4" />
      </button>
      {children}
    </div>
  );
}

export const btn = {
  primary: 'px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50',
  outline: 'px-3 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50',
  link: 'text-xs font-medium text-blue-600 hover:underline disabled:opacity-50',
  danger: 'text-xs font-medium text-red-600 hover:underline disabled:opacity-50',
  ok: 'text-xs font-medium text-green-700 hover:underline disabled:opacity-50',
};

export const matches = (q: string, ...vals: (string | number | null | undefined)[]) =>
  !q.trim() || vals.some((v) => v !== null && v !== undefined && String(v).toLowerCase().includes(q.trim().toLowerCase()));

export const sum = (rows: { [k: string]: any }[], key: string) => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);
