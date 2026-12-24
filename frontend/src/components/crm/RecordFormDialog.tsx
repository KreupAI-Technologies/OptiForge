'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import React, { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';

export type FieldType = 'text' | 'textarea' | 'select' | 'number' | 'checkbox' | 'tags' | 'date' | 'email' | 'url';

export interface FieldDef {
  key: string;
  label: string;
  type?: FieldType;
  options?: Array<string | { value: string; label: string }>;
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
  required?: boolean;
  /** Spans both columns of the form grid. */
  wide?: boolean;
  placeholder?: string;
  min?: number;
}

type Values = Record<string, any>;

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm disabled:bg-gray-50';

function initialValue(field: FieldDef, value: any): any {
  switch (field.type) {
    case 'checkbox':
      return Boolean(value);
    case 'tags':
      return Array.isArray(value) ? value.join(', ') : value ?? '';
    case 'number':
      return value === null || value === undefined ? '' : String(value);
    case 'date':
      return typeof value === 'string' ? value.slice(0, 10) : '';
    case 'select': {
      if (value !== null && value !== undefined && value !== '') return String(value);
      const first = field.options?.[0];
      return field.required && first !== undefined ? (typeof first === 'string' ? first : first.value) : '';
    }
    default:
      return value ?? '';
  }
}

function outputValue(field: FieldDef, value: any): any {
  switch (field.type) {
    case 'checkbox':
      return Boolean(value);
    case 'tags':
      return String(value ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
    case 'number':
      return value === '' ? null : Number(value);
    case 'date':
      return value || null;
    default: {
      const v = typeof value === 'string' ? value.trim() : value;
      return v === '' ? null : v;
    }
  }
}

/**
 * A small create / view / edit form for one CRM record, described by a list of
 * fields. View mode shows the same form read-only with an Edit button. The
 * caller persists the values through `onSave`.
 */
export function RecordFormDialog({
  title,
  subtitle,
  fields,
  initial,
  mode: initialMode = 'edit',
  submitLabel = 'Save',
  wide,
  onClose,
  onSave,
  children,
}: {
  title: string;
  subtitle?: string;
  fields: FieldDef[];
  initial?: Values;
  mode?: 'edit' | 'view';
  submitLabel?: string;
  wide?: boolean;
  onClose: () => void;
  onSave: (values: Values) => Promise<unknown>;
  children?: React.ReactNode;
}) {
  const [mode, setMode] = useState(initialMode);
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(fields.map((f) => [f.key, initialValue(f, initial?.[f.key])])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const readOnly = mode === 'view';

  const submit = async () => {
    if (readOnly) {
      setMode('edit');
      return;
    }
    for (const f of fields) {
      if (f.required && (values[f.key] === '' || values[f.key] === null || values[f.key] === undefined)) {
        setError(`${f.label} is required`);
        return;
      }
      if (f.type === 'number' && values[f.key] !== '' && !Number.isFinite(Number(values[f.key]))) {
        setError(`${f.label} must be a number`);
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      await onSave(Object.fromEntries(fields.map((f) => [f.key, outputValue(f, values[f.key])])));
    } catch (e: any) {
      setError(e?.message || 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const set = (key: string, value: any) => setValues((v) => ({ ...v, [key]: value }));

  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={readOnly ? 'Edit' : submitLabel}
      busy={busy}
      error={error}
      wide={wide}
    >
      <fieldset disabled={readOnly || busy} className="grid grid-cols-2 gap-3">
        {fields.map((f) => {
          const id = `rf-${f.key}`;
          const cls = f.wide || f.type === 'textarea' ? 'col-span-2 text-sm' : 'text-sm';
          if (f.type === 'checkbox') {
            return (
              <label key={f.key} htmlFor={id} className={`${cls} flex items-center gap-2 pt-3`}>
                <input id={id} type="checkbox" checked={Boolean(values[f.key])} onChange={(e) => set(f.key, e.target.checked)} />
                {f.label}
              </label>
            );
          }
          return (
            <label key={f.key} htmlFor={id} className={cls}>
              {f.label}
              {f.required && <span className="text-red-500"> *</span>}
              {f.type === 'textarea' ? (
                <textarea id={id} rows={4} className={input} value={values[f.key]} placeholder={f.placeholder} onChange={(e) => set(f.key, e.target.value)} />
              ) : f.list ? (
                <ListSelect list={f.list} keepEmpty={Boolean(initial?.id)} id={id} className={input} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                  {!f.required && <option value="">—</option>}
                </ListSelect>
              ) : f.type === 'select' ? (
                <select id={id} className={input} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                  {!f.required && <option value="">—</option>}
                  {(f.options ?? []).map((o) => {
                    const opt = typeof o === 'string' ? { value: o, label: o } : o;
                    return (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    );
                  })}
                </select>
              ) : (
                <input
                  id={id}
                  className={input}
                  type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text'}
                  min={f.min}
                  value={values[f.key]}
                  placeholder={f.type === 'tags' ? f.placeholder ?? 'comma, separated' : f.placeholder}
                  onChange={(e) => set(f.key, e.target.value)}
                />
              )}
            </label>
          );
        })}
      </fieldset>
      {children}
    </Shell>
  );
}

export default RecordFormDialog;
