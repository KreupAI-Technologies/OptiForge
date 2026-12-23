'use client';

/**
 * Small shared building blocks for the production "advanced" screens
 * (advanced features tabs, digital twin, smart analytics, ...). GAP-23:
 * every list here is loaded from the backend; actions call the API and
 * report the server's answer instead of a fake success alert.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';

export function useApiList<T = any>(loader: () => Promise<T[]>, deps: React.DependencyList = []) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await loader();
      setItems(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
      setItems([]);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    reload();
  }, [reload]);

  /** Background refresh for polling: no loading state, and a failed poll keeps what is shown. */
  const refresh = useCallback(async () => {
    try {
      const rows = await loader();
      setItems(Array.isArray(rows) ? rows : []);
    } catch {
      // The next poll tries again.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { items, setItems, loading, error, reload, refresh };
}

/**
 * Calls `fn` every `ms` while the page is visible, and once when it becomes
 * visible again, so lists other people change (chat, activity) stay current.
 */
export function usePolling(fn: () => unknown, ms: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const tick = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') ref.current();
    };
    const id = window.setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [ms]);
}

export interface Notice {
  kind: 'success' | 'error';
  text: string;
}

/** Runs an API action and turns its outcome into a notice. */
export function useActionRunner(onDone?: () => void | Promise<void>) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, success: string | (() => string)) => {
      setBusy(key);
      setNotice(null);
      try {
        await action();
        setNotice({ kind: 'success', text: typeof success === 'function' ? success() : success });
        if (onDone) await onDone();
      } catch (e) {
        setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'Action failed' });
      } finally {
        setBusy(null);
      }
    },
    [onDone],
  );

  return { notice, setNotice, busy, run };
}

export function NoticeBar({ notice, onClose }: { notice: Notice | null; onClose: () => void }) {
  if (!notice) return null;
  const ok = notice.kind === 'success';
  return (
    <div
      role="status"
      className={`flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
        ok ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'
      }`}
    >
      <span className="flex items-center gap-2">
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
        {notice.text}
      </span>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="opacity-70 hover:opacity-100">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function LoadState({
  loading,
  error,
  empty,
  emptyText,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyText: string;
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-3 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (error) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        <AlertCircle className="h-4 w-4" /> {error}
      </div>
    );
  }
  if (empty) {
    return <div className="rounded-lg border border-dashed border-gray-300 px-3 py-3 text-center text-sm text-gray-500">{emptyText}</div>;
  }
  return null;
}

const STATUS_COLOURS: Record<string, string> = {
  green: 'bg-green-100 text-green-800',
  blue: 'bg-blue-100 text-blue-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-800',
  gray: 'bg-gray-100 text-gray-700',
};

export function statusTone(status: unknown): keyof typeof STATUS_COLOURS {
  const s = String(status ?? '').toLowerCase();
  if (/(complete|approved|active|running|connected|healthy|good|resolved|closed|pass|done|acted)/.test(s)) return 'green';
  if (/(progress|released|scheduled|investigat|acknowledg|syncing|open|new|pending|submitted)/.test(s)) return 'blue';
  if (/(hold|paused|warning|draft|due|medium|idle|maintenance)/.test(s)) return 'amber';
  if (/(fail|reject|error|critical|high|down|overdue|cancel|breakdown|disconnected|inactive)/.test(s)) return 'red';
  return 'gray';
}

export function StatusBadge({ status }: { status: unknown }) {
  const label = status == null || status === '' ? '—' : String(status);
  return (
    <span className={`inline-flex rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_COLOURS[statusTone(status)]}`}>
      {label}
    </span>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-xl font-semibold text-gray-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

export function fmtDate(value: unknown): string {
  if (!value) return '—';
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtNum(value: unknown, digits = 0): string {
  const n = Number(value);
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : '—';
}

export function avg(values: unknown[]): number | null {
  const nums = values.map(Number).filter((n) => Number.isFinite(n));
  return nums.length ? nums.reduce((a, b) => a + b, 0) / (nums.length || 1) : null;
}
