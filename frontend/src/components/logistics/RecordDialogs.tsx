'use client';

import { ListSelect } from '@/components/ui/ListSelect';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';

export type FieldType = 'text' | 'password' | 'number' | 'date' | 'datetime-local' | 'time' | 'select' | 'textarea' | 'checkbox';

export interface FieldDef {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: Array<string | { value: string; label: string }>;
  /** Dropdown list of the company that holds the choices, in place of `options`. */
  list?: string;
  /** Options loaded from the API when the form opens (e.g. vehicles). */
  optionsFrom?: () => Promise<Array<{ value: string; label: string }>>;
  placeholder?: string;
  /** Full row width. */
  wide?: boolean;
  /** Send a date as an ISO timestamp (Prisma DateTime columns). */
  asDateTime?: boolean;
}

export type FormValues = Record<string, string | number | boolean | null>;

const toInput = (type: FieldType | undefined, v: unknown): string | boolean => {
  if (type === 'checkbox') return Boolean(v);
  if (v === null || v === undefined) return '';
  if (type === 'date') return String(v).slice(0, 10);
  if (type === 'datetime-local') return String(v).slice(0, 16);
  return String(v);
};

/** A new record starts on the first of a field's fixed choices. */
const firstOption = (f: FieldDef): string | undefined => {
  const first = f.type === 'select' ? f.options?.[0] : undefined;
  return typeof first === 'string' ? first : first?.value;
};

/** Values typed into the form, converted to what the API expects. */
export function collect(fields: FieldDef[], raw: Record<string, string | boolean>, before?: Record<string, unknown>): FormValues {
  const out: FormValues = {};
  for (const f of fields) {
    const v = raw[f.name];
    if (f.type === 'checkbox') out[f.name] = Boolean(v);
    else if (v === '' || v === undefined) {
      // Emptied while editing: say so, or the old value stays.
      const had = before?.[f.name];
      if (before?.id && had !== undefined && had !== null && had !== '') out[f.name] = null;
    }
    else if (f.type === 'number') out[f.name] = Number(v);
    else if (f.type === 'datetime-local') out[f.name] = new Date(String(v)).toISOString();
    else if (f.type === 'date' && f.asDateTime) out[f.name] = `${String(v)}T00:00:00.000Z`;
    else out[f.name] = String(v);
  }
  return out;
}

/**
 * Create / edit form for one logistics record, built from a field list. The
 * caller saves through its service and closes the dialog; a failed save keeps
 * the dialog open with the server's message.
 */
export function RecordFormDialog({
  title,
  subtitle,
  fields,
  initial,
  submitLabel = 'Save',
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle?: string;
  fields: FieldDef[];
  initial?: Record<string, unknown>;
  submitLabel?: string;
  onSubmit: (values: FormValues) => Promise<unknown>;
  onClose: () => void;
}) {
  const [raw, setRaw] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, toInput(f.type, initial?.[f.name] ?? (initial?.id ? undefined : firstOption(f)))])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Record<string, Array<{ value: string; label: string }>>>({});

  useEffect(() => {
    let cancelled = false;
    for (const f of fields) {
      if (!f.optionsFrom) continue;
      f.optionsFrom()
        .then((opts) => {
          if (!cancelled) setLoaded((l) => ({ ...l, [f.name]: opts }));
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    const missing = fields.filter((f) => f.required && (raw[f.name] === '' || raw[f.name] === undefined));
    if (missing.length) {
      setError(`Required: ${missing.map((f) => f.label).join(', ')}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(collect(fields, raw, initial));
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={title} subtitle={subtitle} onClose={onClose} onSubmit={submit} submitLabel={submitLabel} busy={busy} error={error} wide>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {fields.map((f) => (
          <label key={f.name} className={`text-sm ${f.wide || f.type === 'textarea' ? 'md:col-span-2' : ''}`}>
            <span className="block text-gray-700 mb-1">
              {f.label}
              {f.required && <span className="text-red-500"> *</span>}
            </span>
            {f.list ? (
              <ListSelect
                list={f.list}
                keepEmpty={Boolean(initial?.id) || f.name === 'gender'}
                value={String(raw[f.name] ?? '')}
                onChange={(e) => setRaw((r) => ({ ...r, [f.name]: e.target.value }))}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select…</option>
              </ListSelect>
            ) : f.type === 'select' ? (
              <select
                value={String(raw[f.name] ?? '')}
                onChange={(e) => setRaw((r) => ({ ...r, [f.name]: e.target.value }))}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select…</option>
                {(loaded[f.name] ?? f.options ?? []).map((o) => {
                  const opt = typeof o === 'string' ? { value: o, label: o } : o;
                  return (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  );
                })}
              </select>
            ) : f.type === 'textarea' ? (
              <textarea
                value={String(raw[f.name] ?? '')}
                onChange={(e) => setRaw((r) => ({ ...r, [f.name]: e.target.value }))}
                rows={3}
                placeholder={f.placeholder}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              />
            ) : f.type === 'checkbox' ? (
              <input
                type="checkbox"
                checked={Boolean(raw[f.name])}
                onChange={(e) => setRaw((r) => ({ ...r, [f.name]: e.target.checked }))}
                className="h-4 w-4"
              />
            ) : (
              <input
                type={f.type ?? 'text'}
                value={String(raw[f.name] ?? '')}
                onChange={(e) => setRaw((r) => ({ ...r, [f.name]: e.target.value }))}
                placeholder={f.placeholder}
                step={f.type === 'number' ? 'any' : undefined}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            )}
          </label>
        ))}
      </div>
    </Shell>
  );
}

const label = (key: string) =>
  key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return dateTimeText(v);
  return String(v);
};

/** Read-only view of a record as returned by the API. */
export function RecordDetailsDialog({
  title,
  record,
  onClose,
  hide = ['id', 'companyId', 'createdBy', 'updatedBy'],
  actions,
}: {
  title: string;
  record: Record<string, unknown>;
  onClose: () => void;
  hide?: string[];
  actions?: React.ReactNode;
}) {
  const entries = Object.entries(record).filter(
    ([k, v]) => !hide.includes(k) && (v === null || typeof v !== 'object'),
  );
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" role="dialog" aria-modal="true">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center px-3 py-2 border-b">
          <h2 className="font-semibold text-gray-900">{title}</h2>
          <Button variant="ghost" size="icon" type="button" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <dl className="p-3 grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-2 overflow-y-auto text-sm">
          {entries.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-gray-100 py-1">
              <dt className="text-gray-500">{label(k)}</dt>
              <dd className="text-gray-900 text-right break-all">{show(v)}</dd>
            </div>
          ))}
        </dl>
        <div className="px-3 py-2 border-t bg-gray-50 rounded-b-lg flex justify-end gap-2">
          {actions}
          <Button variant="outline" type="button" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}

/** The API's error message (Nest puts it in `message`, sometimes a list). */
export function errorMessage(e: unknown): string {
  const anyE = e as { response?: { data?: { message?: unknown } }; message?: string };
  const m = anyE?.response?.data?.message ?? anyE?.message;
  if (Array.isArray(m)) return m.join('; ');
  return typeof m === 'string' && m ? m : 'Request failed';
}

export type DialogState = { mode: 'create' | 'edit' | 'view'; record?: Record<string, unknown> } | null;

/**
 * The create / edit / view dialog of a logistics list page. Saves through
 * /logistics/<resource> (POST to create, PUT /:id to edit) and calls onSaved
 * so the page reloads its list. `editable={false}` for read-only feeds.
 */
export function RecordDialogHost({
  state,
  setState,
  onSaved,
  resource,
  noun,
  fields,
  save,
  editable = true,
}: {
  state: DialogState;
  setState: (s: DialogState) => void;
  onSaved: () => void;
  resource: string;
  noun: string;
  fields: FieldDef[];
  /** Custom save; defaults to POST / PUT on the resource. */
  save?: (values: FormValues, record?: Record<string, unknown>) => Promise<unknown>;
  editable?: boolean;
}) {
  if (!state) return null;
  const { mode, record } = state;
  const close = () => setState(null);
  if (mode === 'view') {
    if (!record) return null;
    return (
      <RecordDetailsDialog
        title={`${noun} details`}
        record={record}
        onClose={close}
        actions={
          editable && record.id ? (
            <Button
              type="button"
              onClick={() => setState({ mode: 'edit', record })}
            >
              Edit
            </Button>
          ) : undefined
        }
      />
    );
  }
  const persist = async (values: FormValues) => {
    const { LogisticsService } = await import('@/services/logistics.service');
    if (save) await save(values, record);
    else if (mode === 'edit' && record?.id) await LogisticsService.updateRecord(resource, String(record.id), values);
    else await LogisticsService.createRecord(resource, values);
    onSaved();
  };
  return (
    <RecordFormDialog
      title={mode === 'edit' ? `Edit ${noun}` : `New ${noun}`}
      fields={fields}
      initial={mode === 'edit' ? record : undefined}
      submitLabel={mode === 'edit' ? 'Save changes' : `Create ${noun}`}
      onSubmit={persist}
      onClose={close}
    />
  );
}
