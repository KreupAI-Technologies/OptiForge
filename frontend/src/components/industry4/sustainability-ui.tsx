'use client';

/** Shared pieces for the sustainability panels (dark theme): stats, bar lists, trend chart and a record form. */
import { ListSelect } from '@/components/ui/ListSelect';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const fmt = (v: number | null | undefined, digits = 0) =>
  v === null || v === undefined ? '—' : v.toLocaleString(undefined, { maximumFractionDigits: digits });
export const label = (s: string) => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export function Panel({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold text-gray-900">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

export function Stat({ title, value, hint, tone = 'text-gray-900' }: { title: string; value: React.ReactNode; hint?: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg bg-white p-3">
      <p className="text-xs text-gray-600">{title}</p>
      <p className={`mt-1 text-xl font-semibold ${tone}`}>{value}</p>
      {hint !== undefined && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export function Change({ value, goodWhenDown = true }: { value: number | null; goodWhenDown?: boolean }) {
  if (value === null) return <span>no prior 30 days</span>;
  const good = goodWhenDown ? value <= 0 : value >= 0;
  return <span className={good ? 'text-green-700' : 'text-red-700'}>{value > 0 ? '+' : ''}{value}% vs prior 30 days</span>;
}

export function BarList({ rows, unit, empty = 'Nothing recorded.' }: { rows: Array<{ name: string; value: number; share?: number; note?: React.ReactNode }>; unit?: string; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-gray-500">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.name}>
          <div className="flex justify-between text-sm">
            <span className="text-gray-700">{label(r.name)} {r.note}</span>
            <span className="text-gray-600">{fmt(r.value, 1)}{unit ? ` ${unit}` : ''}{r.share !== undefined ? ` · ${r.share}%` : ''}</span>
          </div>
          <div className="mt-1 h-2 rounded bg-white">
            <div className="h-2 rounded bg-emerald-500" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Trend({ data, bars }: { data: Array<Record<string, string | number>>; bars: Array<{ key: string; name: string; color: string; stack?: string }> }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: 'var(--chart-5)', fontSize: 11 }} />
          <YAxis tick={{ fill: 'var(--chart-5)', fontSize: 11 }} />
          <Tooltip contentStyle={{ background: '#111827', border: '1px solid #374151', color: '#fff' }} />
          <Legend />
          {bars.map((b) => <Bar key={b.key} dataKey={b.key} name={b.name} fill={b.color} stackId={b.stack} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface Field {
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
  /** May stay empty, so nothing is chosen for the user. */
  optional?: boolean;
  required?: boolean;
  initial?: string;
}

/** A small "record" form: values come back as strings; the caller converts them. */
export function RecordForm({ title, fields, onSubmit }: { title: string; fields: Field[]; onSubmit: (v: Record<string, string>) => Promise<unknown> }) {
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.initial ?? (f.type === 'select' ? f.options?.[0] ?? '' : f.type === 'date' ? new Date().toISOString().slice(0, 10) : '')]));
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<Record<string, string>>(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = fields.every((f) => !f.required || String(v[f.key] ?? '').trim() !== '');

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(v);
      setOpen(false);
      setV(blank());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size="sm" type="button" onClick={() => setOpen(true)}>
        <Plus /> {title}
      </Button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-lg rounded-lg border border-gray-200 bg-white text-gray-900">
            <div className="flex items-center justify-between border-b border-gray-200 p-3">
              <h3 className="font-semibold">{title}</h3>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 p-3 text-sm">
              {fields.map((f) => (
                <label key={f.key} className={f.type === 'text' ? 'col-span-2' : ''}>
                  <span className="text-gray-600">{f.label}{f.required ? ' *' : ''}</span>
                  {f.list ? (
                    <ListSelect list={f.list} keepEmpty={f.optional} value={v[f.key]} onChange={(e) => setV((now) => ({ ...now, [f.key]: e.target.value }))} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                      {f.optional && <option value="">None</option>}
                    </ListSelect>
                  ) : f.type === 'select' ? (
                    <select value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                      {f.options?.map((o) => <option key={o} value={o}>{label(o)}</option>)}
                    </select>
                  ) : (
                    <input
                      type={f.type}
                      step={f.type === 'number' ? 'any' : undefined}
                      value={v[f.key]}
                      onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
                      className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  )}
                </label>
              ))}
              {error && <p className="col-span-2 rounded bg-red-50 p-2 text-red-300">{error}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-200 p-3">
              <Button variant="outline" size="sm" type="button" onClick={() => setOpen(false)}>Cancel</Button>
              <button type="button" disabled={!valid || busy} onClick={submit} className="inline-flex items-center gap-2 rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium disabled:opacity-50">
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Save
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export const num = (s: string | undefined) => (s === undefined || s.trim() === '' ? undefined : Number(s));
