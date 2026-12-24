'use client';

import { dateText } from '@/lib/date-text';
import React, { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { errorText } from '@/services/cpq/http';
import { exportToCsv } from '@/lib/export';
import { companyCurrency } from '@/lib/currency';

export { Shell };

/** Success / error banner shown above a CPQ page's content. */
export function Notice({
  notice,
  onClose,
}: {
  notice: { kind: 'ok' | 'error'; text: string } | null;
  onClose: () => void;
}) {
  if (!notice) return null;
  const tone =
    notice.kind === 'ok'
      ? 'border-green-200 bg-green-50 text-green-800'
      : 'border-red-200 bg-red-50 text-red-700';
  return (
    <div className={`mb-2 flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${tone}`} role="status">
      <span>{notice.text}</span>
      <button type="button" onClick={onClose} className="text-xs underline">
        Dismiss
      </button>
    </div>
  );
}

export type NoticeState = { kind: 'ok' | 'error'; text: string } | null;

/**
 * Runs an action and reports the outcome in a notice: the page passes
 * setNotice and an optional reload callback.
 */
export function useAction(setNotice: (n: NoticeState) => void, reload?: () => unknown) {
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      setNotice({ kind: 'ok', text: ok });
      if (reload) await reload();
      return true;
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

/** Asks for a (required or optional) note before an action. */
export function ReasonDialog({
  title,
  subtitle,
  label = 'Reason',
  required = true,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  subtitle?: string;
  label?: string;
  required?: boolean;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (text: string) => Promise<unknown>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel={submitLabel}
      onSubmit={async () => {
        if (required && !text.trim()) {
          setError(`${label} is required`);
          return;
        }
        setBusy(true);
        setError(null);
        try {
          await onSubmit(text.trim());
          onClose();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="block text-sm font-medium text-gray-700">
        {label}
        {required && <span className="text-red-500"> *</span>}
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
        />
      </label>
    </Shell>
  );
}

/** Plain confirmation for destructive or irreversible actions. */
export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell
      title={title}
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel={confirmLabel}
      onSubmit={async () => {
        setBusy(true);
        setError(null);
        try {
          await onConfirm();
          onClose();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="text-sm text-gray-700">{message}</div>
    </Shell>
  );
}

export const inputCls =
  'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent';

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      {label}
      {children}
    </label>
  );
}

export const money = (value: number | string | undefined, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: currency || companyCurrency(),
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);

export const day = (v?: string | Date | null) =>
  v ? dateText(v, 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

/**
 * Exports several dashboard tables as one CSV: a `section` column names the
 * table each row came from.
 */
export function exportDashboardCsv(filename: string, sections: Record<string, readonly object[]>) {
  const rows: Record<string, unknown>[] = [];
  Object.entries(sections).forEach(([section, list]) =>
    (Array.isArray(list) ? list : []).forEach((r) => {
      const flat: Record<string, unknown> = { section };
      Object.entries(r as Record<string, unknown>).forEach(([k, v]) => {
        if (k === 'color') return;
        flat[k] = v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
      });
      rows.push(flat);
    }),
  );
  exportToCsv(filename, rows);
}

/** Row of KPI tiles computed from a dashboard's metrics. */
export function KpiRow({ items }: { items: { label: string; value: React.ReactNode; hint?: string }[] }) {
  return (
    <div className="mb-2 grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-4">
      {items.map((k) => (
        <div key={k.label} className="rounded-lg border border-gray-200 bg-white p-3">
          <p className="text-sm font-medium text-gray-600">{k.label}</p>
          <p className="mt-1 text-xl font-semibold text-gray-900">{k.value}</p>
          {k.hint && <p className="mt-1 text-xs text-gray-500">{k.hint}</p>}
        </div>
      ))}
    </div>
  );
}
