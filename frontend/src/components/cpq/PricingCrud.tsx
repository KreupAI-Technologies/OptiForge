'use client';

/**
 * Schema-driven maintenance screen for one CPQ pricing resource
 * (`/cpq/pricing/<resource>`): list, search, tabs, CSV export, create/edit
 * dialog, activate/deactivate and delete, all against the backend.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Edit, Plus, Power, RefreshCw, Search, Trash2 } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { crmService } from '@/services/crm.service';
import { cpqProductService, CPQProduct } from '@/services/cpq/cpq-product.service';
import { cpqContractService, Contract } from '@/services/cpq/cpq-contract.service';
import { errorText } from '@/services/cpq/http';
import { ConfirmDialog, Field, inputCls, Notice, NoticeState, Shell, useAction } from './CpqUi';

type Row = { id: string; isActive?: boolean } & Record<string, any>;

export interface SubColumn {
  key: string;
  label: string;
  /** product: a catalog product, stored by id. */
  type?: 'text' | 'number' | 'select' | 'product';
  options?: { value: string; label: string }[];
}

export type FieldDef = {
  key: string;
  label: string;
  required?: boolean;
  help?: string;
  /** Show the field only when this returns true for the current draft. */
  when?: (draft: Record<string, any>) => boolean;
} & (
  | { type: 'text' | 'textarea' | 'number' | 'date' | 'checkbox' }
  | { type: 'select'; options: { value: string; label: string }[] }
  /** CRM customer: writes customerId and, when nameKey is set, the name too. */
  | { type: 'customer'; nameKey?: string }
  /** CPQ product: writes productId (and productCategory when empty). */
  | { type: 'product' }
  /** CPQ contract: writes contractId, contractNumber and customerId. */
  | { type: 'contract' }
  /** Array of objects edited as a table (tiers, rule steps). */
  | { type: 'rows'; columns: SubColumn[] }
  /** One nested object edited as a row of inputs. */
  | { type: 'object'; columns: SubColumn[] }
  /** string[] edited as comma-separated text. */
  | { type: 'list' }
);

export interface ColumnDef {
  label: string;
  render: (row: Row) => React.ReactNode;
  /** Value written to the CSV export; defaults to the rendered text when it is a string. */
  csv?: (row: Row) => unknown;
}

export interface PricingResource<T> {
  list: (filters?: Record<string, string | number | boolean | undefined>) => Promise<T[]>;
  create: (data: Partial<T>) => Promise<T>;
  update: (id: string, data: Partial<T>) => Promise<T>;
  remove: (id: string) => Promise<void>;
}

export interface PricingCrudProps<T extends Row> {
  title: string;
  subtitle: string;
  noun: string;
  resource: PricingResource<T>;
  fields: FieldDef[];
  columns: ColumnDef[];
  defaults: Record<string, any>;
  csvName: string;
  search: (row: T) => string;
  rowLabel: (row: T) => string;
  tabs?: { label: string; filter: (row: T) => boolean }[];
  stats?: { label: string; value: (rows: T[]) => React.ReactNode }[];
  /** Extra toolbar content (e.g. a calculator) rendered after the buttons. */
  toolbar?: React.ReactNode;
  /** The resource has no isActive flag: hide the status column and toggle. */
  noActive?: boolean;
  /** Extra per-row actions; a returned promise is awaited and the list reloads. */
  rowActions?: (row: T) => { label: string; icon: React.ReactNode; run: () => unknown; done?: string }[];
  /** Cleans the draft before it is sent (drop UI-only keys, derive fields). */
  beforeSave?: (draft: Record<string, any>) => Record<string, any>;
}

function toDraft(row: Record<string, any>, fields: FieldDef[]) {
  const d: Record<string, any> = { ...row };
  fields.forEach((f) => {
    const v = d[f.key];
    if (f.type === 'date' && v) d[f.key] = String(v).slice(0, 10);
    if (f.type === 'number' && v !== null && v !== undefined && v !== '') d[f.key] = Number(v);
    if (f.type === 'list') d[f.key] = Array.isArray(v) ? v.join(', ') : v ?? '';
    if (f.type === 'rows') d[f.key] = Array.isArray(v) ? v.map((r) => ({ ...r })) : [];
    if (f.type === 'object') d[f.key] = v && typeof v === 'object' ? { ...v } : {};
  });
  return d;
}

function numOrNull(v: unknown) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function cleanSub(obj: Record<string, any>, columns: SubColumn[]) {
  const out: Record<string, any> = {};
  columns.forEach((c) => {
    const v = obj?.[c.key];
    if (c.type === 'number') {
      const n = numOrNull(v);
      if (n !== null) out[c.key] = n;
    } else if (v !== undefined && v !== '') out[c.key] = v;
  });
  return out;
}

function toPayload(draft: Record<string, any>, fields: FieldDef[]) {
  const out: Record<string, any> = {};
  fields.forEach((f) => {
    if (f.when && !f.when(draft)) return;
    const v = draft[f.key];
    switch (f.type) {
      case 'number':
        out[f.key] = numOrNull(v);
        break;
      case 'date':
      case 'text':
      case 'textarea':
      case 'select':
        out[f.key] = v === '' || v === undefined ? null : v;
        break;
      case 'checkbox':
        out[f.key] = !!v;
        break;
      case 'list':
        out[f.key] = String(v ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        break;
      case 'rows':
        out[f.key] = (Array.isArray(v) ? v : [])
          .map((r) => cleanSub(r, f.columns))
          .filter((r) => Object.keys(r).length > 0);
        break;
      case 'object':
        out[f.key] = Object.keys(cleanSub(v, f.columns)).length ? cleanSub(v, f.columns) : null;
        break;
      case 'customer':
        out.customerId = draft.customerId || null;
        if (f.nameKey) out[f.nameKey] = draft[f.nameKey] || null;
        break;
      case 'product':
        out.productId = draft.productId || null;
        break;
      case 'contract':
        out.contractId = draft.contractId || null;
        out.contractNumber = draft.contractNumber || null;
        out.customerId = draft.customerId || null;
        break;
    }
  });
  return out;
}

function missing(draft: Record<string, any>, fields: FieldDef[]): string | null {
  for (const f of fields) {
    if (!f.required || (f.when && !f.when(draft))) continue;
    const key = f.type === 'customer' ? 'customerId' : f.type === 'product' ? 'productId' : f.type === 'contract' ? 'contractId' : f.key;
    const v = draft[key];
    if (f.type === 'rows' ? !Array.isArray(v) || v.length === 0 : v === undefined || v === null || v === '') {
      return `${f.label} is required`;
    }
  }
  return null;
}

function SubRow({
  columns,
  products,
  value,
  onChange,
}: {
  columns: SubColumn[];
  products: CPQProduct[];
  value: Record<string, any>;
  onChange: (v: Record<string, any>) => void;
}) {
  return (
    <>
      {columns.map((c) => (
        <td key={c.key} className="px-1 py-1">
          {c.type === 'select' || c.type === 'product' ? (
            <select
              aria-label={c.label}
              value={value?.[c.key] ?? ''}
              onChange={(e) => onChange({ ...value, [c.key]: e.target.value })}
              className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
            >
              <option value="">—</option>
              {(c.type === 'product'
                ? products.map((p) => ({ value: p.id, label: `${p.sku} - ${p.name}` }))
                : (c.options ?? [])
              ).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              aria-label={c.label}
              type={c.type === 'number' ? 'number' : 'text'}
              step="any"
              value={value?.[c.key] ?? ''}
              onChange={(e) => onChange({ ...value, [c.key]: e.target.value })}
              className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
            />
          )}
        </td>
      ))}
    </>
  );
}

function EditDialog({
  noun,
  fields,
  initial,
  isNew,
  onClose,
  onSave,
}: {
  noun: string;
  fields: FieldDef[];
  initial: Record<string, any>;
  isNew: boolean;
  onClose: () => void;
  onSave: (draft: Record<string, any>) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState<Record<string, any>>(() => toDraft(initial, fields));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([]);
  const [products, setProducts] = useState<CPQProduct[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const needs = (t: FieldDef['type']) => fields.some((f) => f.type === t);
  const set = (patch: Record<string, any>) => setDraft((d) => ({ ...d, ...patch }));

  useEffect(() => {
    if (needs('customer'))
      crmService.customers
        .getAll()
        .then((res: any[]) =>
          setCustomers(
            (Array.isArray(res) ? res : []).map((c) => ({
              id: String(c?.id ?? ''),
              name: c?.name ?? c?.customerName ?? c?.companyName ?? 'Unnamed customer',
            })),
          ),
        )
        .catch((err) => setError(errorText(err, 'Could not load customers')));
    if (needs('product') || fields.some((f) => 'columns' in f && f.columns.some((c) => c.type === 'product')))
      cpqProductService
        .findAllProducts()
        .then((p) => setProducts(Array.isArray(p) ? p : []))
        .catch((err) => setError(errorText(err, 'Could not load products')));
    if (needs('contract'))
      cpqContractService
        .findAllContracts()
        .then((c) => setContracts(Array.isArray(c) ? c : []))
        .catch((err) => setError(errorText(err, 'Could not load contracts')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const render = (f: FieldDef) => {
    if (f.when && !f.when(draft)) return null;
    const label = `${f.label}${f.required ? ' *' : ''}`;
    switch (f.type) {
      case 'textarea':
        return (
          <Field key={f.key} label={label}>
            <textarea rows={3} className={inputCls} value={draft[f.key] ?? ''} onChange={(e) => set({ [f.key]: e.target.value })} />
          </Field>
        );
      case 'checkbox':
        return (
          <label key={f.key} className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={!!draft[f.key]} onChange={(e) => set({ [f.key]: e.target.checked })} />
            {f.label}
          </label>
        );
      case 'select':
        return (
          <Field key={f.key} label={label}>
            <select className={inputCls} value={draft[f.key] ?? ''} onChange={(e) => set({ [f.key]: e.target.value })}>
              {!f.required && <option value="">—</option>}
              {(f.options ?? []).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        );
      case 'customer':
        return (
          <Field key={f.key} label={label}>
            <select
              className={inputCls}
              value={draft.customerId ?? ''}
              onChange={(e) => {
                const c = customers.find((x) => x.id === e.target.value);
                set({ customerId: e.target.value, ...(f.nameKey ? { [f.nameKey]: c?.name ?? '' } : {}) });
              }}
            >
              <option value="">Select a customer</option>
              {draft.customerId && !customers.some((c) => c.id === draft.customerId) && (
                <option value={draft.customerId}>{(f.nameKey && draft[f.nameKey]) || draft.customerId}</option>
              )}
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        );
      case 'product':
        return (
          <Field key={f.key} label={label}>
            <select
              className={inputCls}
              value={draft.productId ?? ''}
              onChange={(e) => {
                const p = products.find((x) => x.id === e.target.value);
                set({
                  productId: e.target.value,
                  ...(p && !draft.productCategory && 'productCategory' in draft ? { productCategory: p.category } : {}),
                });
              }}
            >
              <option value="">All products</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku ? `${p.sku} — ` : ''}
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        );
      case 'contract':
        return (
          <Field key={f.key} label={label}>
            <select
              className={inputCls}
              value={draft.contractId ?? ''}
              onChange={(e) => {
                const c = contracts.find((x) => x.id === e.target.value);
                set({
                  contractId: e.target.value,
                  contractNumber: c?.contractNumber ?? '',
                  customerId: c?.customerId ?? '',
                  ...(c?.startDate && !draft.startDate ? { startDate: String(c.startDate).slice(0, 10) } : {}),
                  ...(c?.endDate && !draft.endDate ? { endDate: String(c.endDate).slice(0, 10) } : {}),
                });
              }}
            >
              <option value="">Select a contract</option>
              {draft.contractId && !contracts.some((c) => c.id === draft.contractId) && (
                <option value={draft.contractId}>{draft.contractNumber || draft.contractId}</option>
              )}
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.contractNumber} — {c.customerName || c.name}
                </option>
              ))}
            </select>
          </Field>
        );
      case 'rows': {
        const rows: Record<string, any>[] = Array.isArray(draft[f.key]) ? draft[f.key] : [];
        const update = (next: Record<string, any>[]) => set({ [f.key]: next });
        return (
          <div key={f.key} className="sm:col-span-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">{label}</span>
              <button type="button" onClick={() => update([...rows, {}])} className="text-xs font-medium text-blue-600 hover:underline">
                + Add row
              </button>
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500">
                  {(f.columns ?? []).map((c) => (
                    <th key={c.key} className="px-1 font-medium">
                      {c.label}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <SubRow products={products} columns={f.columns} value={r} onChange={(v) => update(rows.map((x, j) => (j === i ? v : x)))} />
                    <td className="px-1">
                      <button
                        type="button"
                        aria-label="Remove row"
                        onClick={() => update(rows.filter((_, j) => j !== i))}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={(f.columns ?? []).length + 1} className="px-1 py-2 text-gray-400">
                      No rows yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {f.help && <p className="mt-1 text-xs text-gray-500">{f.help}</p>}
          </div>
        );
      }
      case 'object':
        return (
          <div key={f.key} className="sm:col-span-2">
            <span className="text-sm font-medium text-gray-700">{label}</span>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-gray-500">
                  {(f.columns ?? []).map((c) => (
                    <th key={c.key} className="px-1 font-medium">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <SubRow products={products} columns={f.columns} value={draft[f.key] ?? {}} onChange={(v) => set({ [f.key]: v })} />
                </tr>
              </tbody>
            </table>
          </div>
        );
      default:
        return (
          <Field key={f.key} label={label}>
            <input
              type={f.type === 'list' ? 'text' : f.type}
              step={f.type === 'number' ? 'any' : undefined}
              className={inputCls}
              value={draft[f.key] ?? ''}
              onChange={(e) => set({ [f.key]: e.target.value })}
            />
            {f.help && <span className="mt-1 block text-xs font-normal text-gray-500">{f.help}</span>}
          </Field>
        );
    }
  };

  return (
    <Shell
      title={isNew ? `New ${noun}` : `Edit ${noun}`}
      onClose={onClose}
      busy={busy}
      error={error}
      wide
      submitLabel={isNew ? 'Create' : 'Save changes'}
      onSubmit={async () => {
        const problem = missing(draft, fields);
        if (problem) {
          setError(problem);
          return;
        }
        setBusy(true);
        setError(null);
        try {
          await onSave(draft);
          onClose();
        } catch (err) {
          setError(errorText(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{fields.map(render)}</div>
    </Shell>
  );
}

export function PricingCrud<T extends Row>(props: PricingCrudProps<T>) {
  const { title, subtitle, noun, resource, fields, columns, defaults, csvName, tabs, stats } = props;
  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(0);
  const [editing, setEditing] = useState<{ row: Record<string, any>; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await resource.list());
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, `Could not load ${noun}s`) });
    } finally {
      setLoading(false);
    }
  }, [resource, noun]);

  useEffect(() => {
    load();
  }, [load]);

  const { busy, run } = useAction(setNotice, load);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) => (!tabs || tabs[tab].filter(r)) && (!q || props.search(r).toLowerCase().includes(q)),
    );
  }, [rows, query, tab, tabs, props.search]);

  const save = async (draft: Record<string, any>, id?: string) => {
    let payload = toPayload(draft, fields);
    if (props.beforeSave) payload = props.beforeSave(payload);
    if (id) await resource.update(id, payload as Partial<T>);
    else await resource.create(payload as Partial<T>);
    setNotice({ kind: 'ok', text: id ? `${noun} updated` : `${noun} created` });
    await load();
  };

  const exportCsv = () =>
    exportToCsv(
      csvName,
      visible.map((r) => {
        const o: Record<string, unknown> = {};
        columns.forEach((c) => {
          const v = c.csv ? c.csv(r) : c.render(r);
          o[c.label] = typeof v === 'string' || typeof v === 'number' ? v : '';
        });
        return o;
      }),
    );

  return (
    <div className="w-full p-3">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => load()}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={visible.length === 0}
            className="flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => setEditing({ row: { ...defaults }, isNew: true })}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> New {noun}
          </button>
        </div>
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />
      {props.toolbar}

      {stats && (
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg border border-gray-200 bg-white p-3">
              <p className="text-xs text-gray-500">{s.label}</p>
              <p className="text-xl font-bold text-gray-900">{s.value(rows)}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${noun}s...`}
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm"
          />
        </div>
        {tabs && (
          <div className="flex gap-1">
            {tabs.map((t, i) => (
              <button
                key={t.label}
                type="button"
                onClick={() => setTab(i)}
                className={`rounded-lg px-3 py-1.5 text-sm ${i === tab ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                {t.label} ({rows.filter(t.filter).length})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              {columns.map((c) => (
                <th key={c.label} className="px-3 py-2 font-medium">
                  {c.label}
                </th>
              ))}
              {!props.noActive && <th className="px-3 py-2 font-medium">Status</th>}
              <th className="px-3 py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && (
              <tr>
                <td colSpan={columns.length + 2} className="px-3 py-6 text-center text-gray-500">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && visible.length === 0 && (
              <tr>
                <td colSpan={columns.length + 2} className="px-3 py-6 text-center text-gray-500">
                  No {noun}s{query || (tabs && tab) ? ' match the current filter' : ' yet'}.
                </td>
              </tr>
            )}
            {!loading &&
              visible.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  {columns.map((c) => (
                    <td key={c.label} className="px-3 py-2 align-top">
                      {c.render(r)}
                    </td>
                  ))}
{!props.noActive && (
                  <td className="px-3 py-2 align-top">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${r.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}
                    >
                      {r.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  )}
                  <td className="whitespace-nowrap px-3 py-2 text-right align-top">
                    {props.rowActions?.(r).map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        title={a.label}
                        disabled={busy === `${r.id}:${a.label}`}
                        onClick={() => {
                          if (a.done) run(`${r.id}:${a.label}`, async () => a.run(), a.done);
                          else a.run();
                        }}
                        className="mr-2 text-gray-600 hover:text-gray-900 disabled:opacity-50"
                      >
                        {a.icon}
                      </button>
                    ))}
                    {!props.noActive && (
                    <button
                      type="button"
                      title={r.isActive ? 'Deactivate' : 'Activate'}
                      disabled={busy === r.id}
                      onClick={() =>
                        run(
                          r.id,
                          () => resource.update(r.id, { isActive: !r.isActive } as Partial<T>),
                          `${props.rowLabel(r)} ${r.isActive ? 'deactivated' : 'activated'}`,
                        )
                      }
                      className="mr-2 text-gray-600 hover:text-gray-900 disabled:opacity-50"
                    >
                      <Power className="inline h-4 w-4" />
                    </button>
                    )}
                    <button
                      type="button"
                      title="Edit"
                      onClick={() => setEditing({ row: r, isNew: false })}
                      className="mr-2 text-blue-600 hover:text-blue-800"
                    >
                      <Edit className="inline h-4 w-4" />
                    </button>
                    <button type="button" title="Delete" onClick={() => setDeleting(r)} className="text-red-600 hover:text-red-800">
                      <Trash2 className="inline h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <EditDialog
          noun={noun}
          fields={fields}
          initial={editing.row}
          isNew={editing.isNew}
          onClose={() => setEditing(null)}
          onSave={(draft) => save(draft, editing.isNew ? undefined : String(editing.row.id))}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${noun}`}
          message={`Delete ${props.rowLabel(deleting)}? This cannot be undone.`}
          confirmLabel="Delete"
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await resource.remove(deleting.id);
            setNotice({ kind: 'ok', text: `${props.rowLabel(deleting)} deleted` });
            await load();
          }}
        />
      )}
    </div>
  );
}

export const opts = (pairs: Record<string, string>) => Object.entries(pairs).map(([value, label]) => ({ value, label }));
export const pct = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : `${Number(v)}%`);
export const dateRange = (from?: string | null, to?: string | null) =>
  `${from ? String(from).slice(0, 10) : '…'} → ${to ? String(to).slice(0, 10) : 'open'}`;
