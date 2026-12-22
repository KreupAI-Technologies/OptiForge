'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { vendorService, type Vendor } from '@/services/VendorService';
import {
  procurementCategoryService,
  type CategoryAnalytics,
  type CategorySupplierAssignment,
} from '@/services/procurement-category.service';
import { exportToCsv } from '@/lib/export';
import type { Category } from './CategoryManagement';

const money = (n: number) =>
  `$${(Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

const errText = (err: unknown, fallback: string) =>
  err instanceof Error ? err.message : fallback;

/** Assign procurement vendors to a category with a role and allocation %. */
export function AssignSuppliersModal({
  category,
  onClose,
  onSaved,
}: {
  category: Category | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [rows, setRows] = useState<CategorySupplierAssignment[]>([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!category) return;
    setError(null);
    setPick('');
    (async () => {
      try {
        const [list, full] = await Promise.all([
          vendorService.getVendors(),
          procurementCategoryService.getCategories(),
        ]);
        setVendors(Array.isArray(list?.data) ? list.data : []);
        const current = full.find((c) => c.id === category.id);
        setRows(current?.supplierAssignments ?? []);
      } catch (err) {
        setError(errText(err, 'Failed to load suppliers'));
      }
    })();
  }, [category]);

  const available = vendors.filter((v) => !rows.some((r) => r.vendorId === v.id));
  const totalPct = rows.reduce((s, r) => s + (Number(r.allocationPct) || 0), 0);

  const add = () => {
    const v = vendors.find((x) => x.id === pick);
    if (!v) return;
    setRows([
      ...rows,
      {
        vendorId: v.id,
        vendorName: v.vendorName,
        role: rows.some((r) => r.role === 'primary') ? 'secondary' : 'primary',
      },
    ]);
    setPick('');
  };

  const update = (i: number, patch: Partial<CategorySupplierAssignment>) =>
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!category) return;
    setBusy(true);
    setError(null);
    try {
      await procurementCategoryService.assignSuppliers(
        category.id,
        rows.map((r) => ({
          ...r,
          allocationPct:
            r.allocationPct === undefined || Number.isNaN(Number(r.allocationPct))
              ? undefined
              : Number(r.allocationPct),
        })),
      );
      onSaved();
      onClose();
    } catch (err) {
      setError(errText(err, 'Failed to save supplier assignments'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalWrapper
      isOpen={!!category}
      onClose={onClose}
      title={`Assign suppliers: ${category?.name ?? ''}`}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Cancel</button>
          <button
            onClick={save}
            disabled={busy}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save assignments'}
          </button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="flex gap-2 mb-3">
        <select
          value={pick}
          onChange={(e) => setPick(e.target.value)}
          className="flex-1 border rounded-lg px-3 py-2 text-sm"
          aria-label="Supplier to add"
        >
          <option value="">Select a supplier…</option>
          {available.map((v) => (
            <option key={v.id} value={v.id}>
              {v.vendorName} {v.vendorCode ? `(${v.vendorCode})` : ''}
            </option>
          ))}
        </select>
        <button
          onClick={add}
          disabled={!pick}
          className="inline-flex items-center gap-1 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">No suppliers assigned to this category yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500">
              <th className="py-1">Supplier</th>
              <th className="py-1">Role</th>
              <th className="py-1">Allocation %</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.vendorId} className="border-t">
                <td className="py-2">{r.vendorName || r.vendorId}</td>
                <td className="py-2">
                  <select
                    value={r.role}
                    onChange={(e) => update(i, { role: e.target.value as CategorySupplierAssignment['role'] })}
                    className="border rounded px-2 py-1"
                    aria-label="Role"
                  >
                    <option value="primary">Primary</option>
                    <option value="secondary">Secondary</option>
                    <option value="backup">Backup</option>
                  </select>
                </td>
                <td className="py-2">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={r.allocationPct ?? ''}
                    onChange={(e) =>
                      update(i, { allocationPct: e.target.value === '' ? undefined : Number(e.target.value) })
                    }
                    className="w-24 border rounded px-2 py-1"
                    aria-label="Allocation percent"
                  />
                </td>
                <td className="py-2 text-right">
                  <button
                    onClick={() => setRows(rows.filter((_, idx) => idx !== i))}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                    title="Remove supplier"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className={`mt-2 text-xs ${totalPct > 100 ? 'text-red-600' : 'text-gray-500'}`}>
        Total allocation: {totalPct}% (at most 100%, one primary supplier)
      </p>
    </ModalWrapper>
  );
}

/** Set the category's annual budget and savings target. */
export function SetBudgetModal({
  category,
  onClose,
  onSaved,
}: {
  category: Category | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [budget, setBudget] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!category) return;
    setBudget(String(category.budget));
    setTarget(String(category.savingsTarget));
    setError(null);
  }, [category]);

  const save = async () => {
    if (!category) return;
    const b = Number(budget);
    const t = Number(target);
    if (!Number.isFinite(b) || b < 0 || !Number.isFinite(t) || t < 0) {
      setError('Budget and savings target must be zero or more.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await procurementCategoryService.setBudget(category.id, { budget: b, savingsTarget: t });
      onSaved();
      onClose();
    } catch (err) {
      setError(errText(err, 'Failed to save budget'));
    } finally {
      setBusy(false);
    }
  };

  const remaining = (Number(budget) || 0) - (category?.spent ?? 0);
  return (
    <ModalWrapper
      isOpen={!!category}
      onClose={onClose}
      title={`Set budget: ${category?.name ?? ''}`}
      size="md"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Cancel</button>
          <button
            onClick={save}
            disabled={busy}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save budget'}
          </button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="space-y-3 text-sm">
        <label className="block">
          <span className="text-gray-700">Annual budget</span>
          <input
            type="number"
            min={0}
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="mt-1 w-full border rounded-lg px-3 py-2"
          />
        </label>
        <label className="block">
          <span className="text-gray-700">Savings target</span>
          <input
            type="number"
            min={0}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="mt-1 w-full border rounded-lg px-3 py-2"
          />
        </label>
        <div className="rounded-lg bg-gray-50 p-3">
          <div>Spent to date: {money(category?.spent ?? 0)}</div>
          <div className={remaining < 0 ? 'text-red-600' : ''}>Remaining after change: {money(remaining)}</div>
        </div>
      </div>
    </ModalWrapper>
  );
}

/** Category analytics computed by the backend from POs, initiatives and strategies. */
export function CategoryAnalyticsModal({
  category,
  onClose,
}: {
  category: Category | null;
  onClose: () => void;
}) {
  const [data, setData] = useState<CategoryAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!category) return;
    setData(null);
    setError(null);
    procurementCategoryService
      .getAnalytics(category.id)
      .then(setData)
      .catch((err) => setError(errText(err, 'Failed to load analytics')));
  }, [category]);

  const exportCsv = () => {
    if (!data || !category) return;
    exportToCsv(
      `category-${(category.name ?? '').replace(/\W+/g, '-').toLowerCase()}-supplier-spend.csv`,
      (data.supplierSpend ?? []).map((s) => ({
        supplier: s.vendorName,
        role: s.role,
        plannedAllocationPct: s.allocationPct ?? '',
        spendYtd: s.spend,
        orders: s.orders,
        actualSharePct: s.sharePct,
      })),
    );
  };

  return (
    <ModalWrapper
      isOpen={!!category}
      onClose={onClose}
      title={`Category analytics: ${category?.name ?? ''}`}
      size="xl"
      footer={
        <div className="flex justify-end gap-2">
          <button
            onClick={exportCsv}
            disabled={!data || (data.supplierSpend ?? []).length === 0}
            className="inline-flex items-center gap-1 px-4 py-2 border rounded-lg disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export supplier spend
          </button>
          <button onClick={onClose} className="px-4 py-2 bg-gray-100 rounded-lg">Close</button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {!data && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {data && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            <Stat label="Budget utilization" value={`${data.budgetUtilizationPct}%`} />
            <Stat label="Savings vs target" value={`${data.savingsAchievementPct}%`} />
            <Stat label="Supplier PO spend (YTD)" value={money(data.supplierSpendYtd)} />
            <Stat label="Purchase orders (YTD)" value={String(data.purchaseOrderCount)} />
          </div>
          <section>
            <h4 className="font-semibold mb-1">Assigned suppliers</h4>
            {(data.supplierSpend ?? []).length === 0 ? (
              <p className="text-gray-500">No suppliers assigned. Use Assign Suppliers to add them.</p>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="text-left text-gray-500">
                    <th>Supplier</th><th>Role</th><th>Planned %</th><th>Spend YTD</th><th>Orders</th><th>Actual share</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.supplierSpend ?? []).map((s) => (
                    <tr key={s.vendorId} className="border-t">
                      <td className="py-1">{s.vendorName}</td>
                      <td className="py-1 capitalize">{s.role}</td>
                      <td className="py-1">{s.allocationPct ?? '—'}</td>
                      <td className="py-1">{money(s.spend)}</td>
                      <td className="py-1">{s.orders}</td>
                      <td className="py-1">{s.sharePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <section>
            <h4 className="font-semibold mb-1">Savings initiatives in this category</h4>
            {(data.savingsInitiatives ?? []).length === 0 ? (
              <p className="text-gray-500">None recorded.</p>
            ) : (
              <ul className="space-y-1">
                {(data.savingsInitiatives ?? []).map((i) => (
                  <li key={i.id} className="flex justify-between border-b py-1">
                    <span>{i.title} <span className="text-gray-500">({i.status})</span></span>
                    <span>{money(i.actualSavings)} of {money(i.targetSavings)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h4 className="font-semibold mb-1">Sourcing strategies</h4>
            {(data.sourcingStrategies ?? []).length === 0 ? (
              <p className="text-gray-500">None recorded.</p>
            ) : (
              <ul className="space-y-1">
                {(data.sourcingStrategies ?? []).map((s) => (
                  <li key={s.id} className="flex justify-between border-b py-1">
                    <span>{s.name} <span className="text-gray-500">({(s.strategyType ?? '').replace(/_/g, ' ')})</span></span>
                    <span>{s.status} · {s.progress}%</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </ModalWrapper>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-gray-50 p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}

/**
 * Year-end projection per category: spend so far extrapolated linearly over
 * the elapsed share of the calendar year, compared with the budget.
 */
export function BudgetForecastModal({
  open,
  categories,
  onClose,
}: {
  open: boolean;
  categories: Category[];
  onClose: () => void;
}) {
  const rows = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1).getTime();
    const end = new Date(now.getFullYear() + 1, 0, 1).getTime();
    const elapsed = Math.max((now.getTime() - start) / (end - start), 1 / 365);
    return categories.map((c) => {
      const projected = c.spent / elapsed;
      const variance = projected - c.budget;
      return {
        category: c.name,
        budget: c.budget,
        spentToDate: c.spent,
        projectedYearEnd: Math.round(projected),
        variance: Math.round(variance),
        variancePct: c.budget ? Math.round((variance / c.budget) * 1000) / 10 : 0,
      };
    });
  }, [categories]);
  const totals = rows.reduce(
    (t, r) => ({ budget: t.budget + r.budget, spent: t.spent + r.spentToDate, projected: t.projected + r.projectedYearEnd }),
    { budget: 0, spent: 0, projected: 0 },
  );

  return (
    <ModalWrapper
      isOpen={open}
      onClose={onClose}
      title="Budget forecast (linear projection to year end)"
      size="xl"
      footer={
        <div className="flex justify-end gap-2">
          <button
            onClick={() => exportToCsv(`category-budget-forecast-${new Date().toISOString().slice(0, 10)}.csv`, rows)}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1 px-4 py-2 border rounded-lg disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export forecast
          </button>
          <button onClick={onClose} className="px-4 py-2 bg-gray-100 rounded-lg">Close</button>
        </div>
      }
    >
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">No categories to forecast.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500">
              <th>Category</th><th>Budget</th><th>Spent to date</th><th>Projected year end</th><th>Variance</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.category} className="border-t">
                <td className="py-1">{r.category}</td>
                <td className="py-1">{money(r.budget)}</td>
                <td className="py-1">{money(r.spentToDate)}</td>
                <td className="py-1">{money(r.projectedYearEnd)}</td>
                <td className={`py-1 ${r.variance > 0 ? 'text-red-600' : 'text-green-700'}`}>
                  {r.variance > 0 ? '+' : ''}{money(r.variance)} ({r.variancePct}%)
                </td>
              </tr>
            ))}
            <tr className="border-t font-semibold">
              <td className="py-1">Total</td>
              <td className="py-1">{money(totals.budget)}</td>
              <td className="py-1">{money(totals.spent)}</td>
              <td className="py-1">{money(totals.projected)}</td>
              <td className="py-1">{money(totals.projected - totals.budget)}</td>
            </tr>
          </tbody>
        </table>
      )}
    </ModalWrapper>
  );
}
