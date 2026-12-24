'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface RecordField {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'select' | 'textarea' | 'time' | 'date';
  options?: { value: string; label: string }[];
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
  required?: boolean;
  placeholder?: string;
}

interface RecordFormModalProps {
  open: boolean;
  title: string;
  fields: RecordField[];
  initial?: Record<string, any> | null;
  submitLabel?: string;
  onClose: () => void;
  /** Persist the values; throw to show the error in the form. */
  onSubmit: (values: Record<string, any>) => Promise<void>;
}

/**
 * Small create/edit form used by the production settings and planning pages.
 * The caller persists the values through the backend in onSubmit.
 */
export default function RecordFormModal({
  open,
  title,
  fields,
  initial,
  submitLabel = 'Save',
  onClose,
  onSubmit,
}: RecordFormModalProps) {
  const [values, setValues] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const start: Record<string, any> = {};
    for (const f of fields) {
      const v = initial?.[f.name];
      start[f.name] = v === null || v === undefined ? (f.type === 'select' ? f.options?.[0]?.value ?? '' : '') : v;
    }
    setValues(start);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial]);

  if (!open) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const out: Record<string, any> = {};
      for (const f of fields) {
        const v = values[f.name];
        if (f.type === 'number') {
          if (v !== '' && v !== undefined && v !== null) out[f.name] = Number(v);
        } else if (v !== '' && v !== undefined) {
          out[f.name] = v;
        }
      }
      await onSubmit(out);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <div className="w-full max-w-lg rounded-lg bg-white">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <Button variant="ghost" size="icon" type="button" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <form onSubmit={submit} className="max-h-[70vh] space-y-3 overflow-y-auto px-3 py-3">
          {fields.map((f) => (
            <div key={f.name}>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                {f.label}
                {f.required && <span className="text-red-500"> *</span>}
              </label>
              {f.list ? (
                <ListSelect
                  list={f.list}
                  keepEmpty={Boolean(initial?.id)}
                  className={inputClass}
                  value={values[f.name] ?? ''}
                  required={f.required}
                  onChange={(e) => setValues((s) => ({ ...s, [f.name]: e.target.value }))}
                />
              ) : f.type === 'select' ? (
                <select
                  className={inputClass}
                  value={values[f.name] ?? ''}
                  required={f.required}
                  onChange={(e) => setValues((s) => ({ ...s, [f.name]: e.target.value }))}
                >
                  {(f.options ?? []).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea
                  className={inputClass}
                  rows={3}
                  value={values[f.name] ?? ''}
                  required={f.required}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues((s) => ({ ...s, [f.name]: e.target.value }))}
                />
              ) : (
                <input
                  className={inputClass}
                  type={f.type ?? 'text'}
                  step={f.type === 'number' ? 'any' : undefined}
                  value={values[f.name] ?? ''}
                  required={f.required}
                  placeholder={f.placeholder}
                  onChange={(e) => setValues((s) => ({ ...s, [f.name]: e.target.value }))}
                />
              )}
            </div>
          ))}
          {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button variant="outline" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
            >
              {saving ? 'Saving...' : submitLabel}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
