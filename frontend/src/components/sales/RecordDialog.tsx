'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import React, { useState } from 'react';
import { Shell } from './DialogShell';

export type FieldType = 'text' | 'number' | 'date' | 'textarea' | 'select' | 'list' | 'checkbox';

export interface Field {
  key: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: { value: string; label: string }[];
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  help?: string;
  /** Shown read-only (e.g. a code that cannot change after creation). */
  readOnly?: boolean;
  /** Spans both columns of the form grid. */
  wide?: boolean;
}

type Values = Record<string, any>;

const toInput = (f: Field, v: any): any => {
  if (f.type === 'list') return Array.isArray(v) ? v.join(', ') : v ?? '';
  if (f.type === 'date') return v ? String(v).slice(0, 10) : '';
  if (f.type === 'checkbox') return Boolean(v);
  return v ?? '';
};

const fromInput = (f: Field, v: any): any => {
  if (f.type === 'number') return v === '' || v === null ? undefined : Number(v);
  if (f.type === 'list') return String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (f.type === 'date') return v || undefined;
  if (f.type === 'checkbox') return Boolean(v);
  return typeof v === 'string' ? v.trim() : v;
};

/**
 * Create/edit form for one record, driven by a field list. Saves through
 * `onSave` and shows the backend's error message when it fails.
 */
export default function RecordDialog({
  title,
  subtitle,
  fields,
  initial,
  submitLabel = 'Save',
  onClose,
  onSave,
}: {
  title: string;
  subtitle?: string;
  fields: Field[];
  initial?: Values;
  submitLabel?: string;
  onClose: () => void;
  onSave: (values: Values) => Promise<void>;
}) {
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(
      fields.map((f) => [f.key, toInput(f, initial?.[f.key] ?? (f.required && f.type === 'select' ? f.options?.[0]?.value : undefined))]),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    for (const f of fields) {
      const v = values[f.key];
      if (f.required && (v === '' || v === undefined || v === null)) {
        setError(`${f.label} is required`);
        return;
      }
      if (f.type === 'number' && v !== '' && v !== undefined) {
        const n = Number(v);
        if (!Number.isFinite(n) || (f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) {
          setError(`${f.label} must be a number${f.min !== undefined ? ` from ${f.min}` : ''}${f.max !== undefined ? ` to ${f.max}` : ''}`);
          return;
        }
      }
    }
    setBusy(true);
    setError(null);
    try {
      const out: Values = {};
      for (const f of fields) {
        if (f.readOnly) continue;
        const v = fromInput(f, values[f.key]);
        if (v !== undefined) out[f.key] = v;
      }
      await onSave(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  };

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-50';
  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={submitLabel}
      busy={busy}
      error={error}
      wide={fields.length > 8}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {fields.map((f) => {
          const set = (v: any) => setValues((s) => ({ ...s, [f.key]: v }));
          const id = `rd-${f.key}`;
          const wide = f.wide || f.type === 'textarea';
          return (
            <label key={f.key} htmlFor={id} className={`block text-sm ${wide ? 'md:col-span-2' : ''}`}>
              {f.type === 'checkbox' ? (
                <span className="flex items-center gap-2 mt-3">
                  <input id={id} type="checkbox" checked={Boolean(values[f.key])} disabled={f.readOnly} onChange={(e) => set(e.target.checked)} />
                  <span className="text-gray-700">{f.label}</span>
                </span>
              ) : (
                <>
                  <span className="text-gray-700">
                    {f.label}
                    {f.required && <span className="text-red-500"> *</span>}
                  </span>
                  {f.type === 'textarea' ? (
                    <textarea id={id} className={input} rows={4} value={values[f.key]} disabled={f.readOnly} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />
                  ) : f.list ? (
                    <ListSelect list={f.list} keepEmpty={Boolean(initial?.id)} id={id} className={input} value={values[f.key]} disabled={f.readOnly} onChange={(e) => set(e.target.value)}>
                      {!f.required && <option value="">—</option>}
                    </ListSelect>
                  ) : f.type === 'select' ? (
                    <select id={id} className={input} value={values[f.key]} disabled={f.readOnly} onChange={(e) => set(e.target.value)}>
                      {!f.required && <option value="">—</option>}
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={id}
                      className={input}
                      type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}
                      min={f.min}
                      max={f.max}
                      step={f.step ?? (f.type === 'number' ? 'any' : undefined)}
                      value={values[f.key]}
                      disabled={f.readOnly}
                      placeholder={f.placeholder ?? (f.type === 'list' ? 'Comma separated' : undefined)}
                      onChange={(e) => set(e.target.value)}
                    />
                  )}
                </>
              )}
              {f.help && <span className="block text-xs text-gray-500 mt-0.5">{f.help}</span>}
            </label>
          );
        })}
      </div>
    </Shell>
  );
}
