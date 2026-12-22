'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CheckCircle,
  Download,
  Edit,
  Eye,
  Plus,
  RefreshCw,
  Scale,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { exportToCsv } from '@/lib/export';
import {
  BANK_ACCOUNT_STATUSES,
  BANK_ACCOUNT_TYPES,
  BankAccount,
  BankAccountInput,
  FinanceBankingService,
  isoDay,
  LedgerAccount,
  money,
} from '@/services/finance-banking.service';

const empty: BankAccountInput = {
  accountCode: '',
  accountName: '',
  bankName: '',
  branchName: '',
  accountNumber: '',
  accountType: 'Current',
  currency: 'INR',
  ifscCode: '',
  swiftCode: '',
  glAccountId: '',
  openingBalance: 0,
  notes: '',
  isDefault: false,
};

const INPUT = 'w-full border border-gray-300 rounded-lg px-2.5 py-1.5';

const statusClass: Record<string, string> = {
  Active: 'bg-green-100 text-green-700',
  Inactive: 'bg-gray-100 text-gray-700',
  Frozen: 'bg-blue-100 text-blue-700',
  Closed: 'bg-red-100 text-red-700',
};

/**
 * Bank accounts (finance /finance/bank-accounts). The book balance comes from
 * the linked ledger account; the statement balance from the last approved
 * reconciliation.
 */
export default function BankAccountsPage() {
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [ledger, setLedger] = useState<LedgerAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [view, setView] = useState<BankAccount | null>(null);
  const [editing, setEditing] = useState<{ id: string | null; form: BankAccountInput } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, gl] = await Promise.all([
        FinanceBankingService.listBankAccounts(),
        FinanceBankingService.ledgerAccounts('Asset').catch(() => [] as LedgerAccount[]),
      ]);
      setAccounts(rows);
      setLedger(gl);
    } catch (e: any) {
      setError(e.message);
      setAccounts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter(
      (a) =>
        (statusFilter === 'all' || a.status === statusFilter) &&
        (typeFilter === 'all' || a.accountType === typeFilter) &&
        (!q ||
          [a.accountCode, a.accountName, a.bankName, a.accountNumber, a.branchName]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [accounts, search, statusFilter, typeFilter]);

  const totals = useMemo(() => {
    const active = accounts.filter((a) => a.status === 'Active');
    return {
      active: active.length,
      book: active.reduce((s, a) => s + (Number(a.bookBalance) || 0), 0),
      unlinked: accounts.filter((a) => !a.glAccountId).length,
      toReconcile: accounts.reduce((s, a) => s + (a.unreconciledStatementLines || 0), 0),
    };
  }, [accounts]);

  const openCreate = () => {
    setFormError(null);
    setEditing({ id: null, form: { ...empty, isDefault: accounts.length === 0 } });
  };

  const openEdit = (a: BankAccount) => {
    setFormError(null);
    setEditing({
      id: a.id,
      form: {
        accountCode: a.accountCode,
        accountName: a.accountName,
        bankName: a.bankName,
        branchName: a.branchName,
        branchCode: a.branchCode ?? '',
        accountNumber: a.accountNumber,
        accountType: a.accountType,
        currency: a.currency,
        ifscCode: a.ifscCode ?? '',
        swiftCode: a.swiftCode ?? '',
        glAccountId: a.glAccountId ?? '',
        openingBalance: Number(a.openingBalance) || 0,
        overdraftLimit: a.overdraftLimit != null ? Number(a.overdraftLimit) : undefined,
        notes: a.notes ?? '',
        isDefault: a.isDefault,
        status: a.status,
      },
    });
  };

  const save = async () => {
    if (!editing) return;
    const f = editing.form;
    if (!f.accountCode.trim() || !f.accountName.trim() || !f.bankName.trim() || !f.branchName.trim() || !f.accountNumber.trim()) {
      setFormError('Code, name, bank, branch and account number are required');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const payload: BankAccountInput = {
        ...f,
        accountCode: (f.accountCode ?? '').trim(),
        accountName: (f.accountName ?? '').trim(),
        bankName: (f.bankName ?? '').trim(),
        branchName: (f.branchName ?? '').trim(),
        accountNumber: (f.accountNumber ?? '').trim(),
        ifscCode: f.ifscCode?.trim() || undefined,
        swiftCode: f.swiftCode?.trim() || undefined,
        branchCode: f.branchCode?.trim() || undefined,
        glAccountId: f.glAccountId || undefined,
        notes: f.notes?.trim() || undefined,
        openingBalance: Number(f.openingBalance) || 0,
        overdraftLimit: f.overdraftLimit != null && String(f.overdraftLimit) !== '' ? Number(f.overdraftLimit) : undefined,
      };
      if (editing.id) {
        await FinanceBankingService.updateBankAccount(editing.id, payload);
      } else {
        const { status, ...create } = payload;
        await FinanceBankingService.createBankAccount(create);
      }
      setEditing(null);
      await load();
    } catch (e: any) {
      setFormError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const makeDefault = async (a: BankAccount) => {
    try {
      await FinanceBankingService.updateBankAccount(a.id, { isDefault: true });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async (a: BankAccount) => {
    if (!window.confirm(`Delete bank account ${a.accountName}? Only an account with no activity can be deleted.`)) return;
    try {
      await FinanceBankingService.deleteBankAccount(a.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const exportCsv = () =>
    exportToCsv(
      `bank-accounts-${new Date().toISOString().slice(0, 10)}.csv`,
      filtered.map((a) => ({
        code: a.accountCode,
        name: a.accountName,
        bank: a.bankName,
        branch: a.branchName,
        accountNumber: a.accountNumber,
        type: a.accountType,
        currency: a.currency,
        ledgerAccount: a.glAccountCode ? `${a.glAccountCode} ${a.glAccountName}` : '',
        bookBalance: a.bookBalance ?? '',
        statementBalance: a.currentBalance,
        lastReconciled: isoDay(a.lastReconciledDate),
        status: a.status,
      })),
    );

  const set = (patch: Partial<BankAccountInput>) =>
    setEditing((e) => (e ? { ...e, form: { ...e.form, ...patch } } : e));

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Bank Accounts</h1>
          <p className="text-sm text-gray-600">Book balances come from each account&apos;s ledger account</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={exportCsv} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={openCreate} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
            <Plus className="h-4 w-4" /> Add Account
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Active accounts" value={String(totals.active)} />
        <Stat label="Book balance (active)" value={money(totals.book)} />
        <Stat label="Not linked to a ledger account" value={String(totals.unlinked)} warn={totals.unlinked > 0} />
        <Stat label="Statement lines to reconcile" value={String(totals.toReconcile)} warn={totals.toReconcile > 0} />
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code, name, bank, account number"
            className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border rounded-lg text-sm">
          <option value="all">All statuses</option>
          {BANK_ACCOUNT_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-2 border rounded-lg text-sm">
          <option value="all">All types</option>
          {BANK_ACCOUNT_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-left">
            <tr>
              <th className="px-3 py-2">Account</th>
              <th className="px-3 py-2">Bank / number</th>
              <th className="px-3 py-2">Ledger account</th>
              <th className="px-3 py-2 text-right">Book balance</th>
              <th className="px-3 py-2">Last reconciled</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No bank accounts</td></tr>
            )}
            {filtered.map((a) => (
              <tr key={a.id} className="border-t hover:bg-gray-50">
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900 flex items-center gap-1">
                    {a.accountName}
                    {a.isDefault && <Star className="h-3.5 w-3.5 text-amber-500 fill-amber-400" aria-label="Default" />}
                  </div>
                  <div className="text-xs text-gray-500">{a.accountCode} · {a.accountType} · {a.currency}</div>
                </td>
                <td className="px-3 py-2">
                  <div>{a.bankName}, {a.branchName}</div>
                  <div className="text-xs text-gray-500">{a.accountNumber}{a.ifscCode ? ` · ${a.ifscCode}` : ''}</div>
                </td>
                <td className="px-3 py-2">
                  {a.glAccountCode ? (
                    <span>{a.glAccountCode} {a.glAccountName}</span>
                  ) : (
                    <span className="text-amber-700 text-xs">Not linked: link it to reconcile and post payments</span>
                  )}
                </td>
                <td className="px-3 py-2 text-right font-medium">{a.bookBalance == null ? '—' : money(a.bookBalance, a.currency)}</td>
                <td className="px-3 py-2">
                  {a.lastReconciledDate ? (
                    <span className="flex items-center gap-1"><CheckCircle className="h-3.5 w-3.5 text-green-600" />{isoDay(a.lastReconciledDate)}</span>
                  ) : (
                    <span className="text-gray-400">Never</span>
                  )}
                  {a.unreconciledStatementLines > 0 && (
                    <div className="text-xs text-amber-700">{a.unreconciledStatementLines} statement line(s) open</div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <span className={`px-2 py-0.5 rounded-full text-xs ${statusClass[a.status] ?? 'bg-gray-100'}`}>{a.status}</span>
                </td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setView(a)} title="View" className="p-1.5 rounded hover:bg-gray-100"><Eye className="h-4 w-4" /></button>
                    <button onClick={() => openEdit(a)} title="Edit" className="p-1.5 rounded hover:bg-gray-100"><Edit className="h-4 w-4" /></button>
                    <Link href={`/finance/cash/bank-reconciliation?bankAccountId=${a.id}`} title="Reconcile" className="p-1.5 rounded hover:bg-gray-100">
                      <Scale className="h-4 w-4" />
                    </Link>
                    {!a.isDefault && a.status === 'Active' && (
                      <button onClick={() => makeDefault(a)} title="Make default" className="p-1.5 rounded hover:bg-gray-100"><Star className="h-4 w-4" /></button>
                    )}
                    <button onClick={() => remove(a)} title="Delete" className="p-1.5 rounded hover:bg-red-50 text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {view && (
        <Shell
          title={view.accountName}
          subtitle={`${view.bankName} · ${view.accountNumber}`}
          onClose={() => setView(null)}
          onSubmit={() => {
            const a = view;
            setView(null);
            openEdit(a);
          }}
          submitLabel="Edit"
          busy={false}
          error={null}
        >
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {[
              ['Code', view.accountCode],
              ['Type', view.accountType],
              ['Branch', `${view.branchName}${view.branchCode ? ` (${view.branchCode})` : ''}`],
              ['IFSC / SWIFT', [view.ifscCode, view.swiftCode].filter(Boolean).join(' / ') || '—'],
              ['Currency', view.currency],
              ['Ledger account', view.glAccountCode ? `${view.glAccountCode} ${view.glAccountName}` : 'Not linked'],
              ['Book balance', view.bookBalance == null ? '—' : money(view.bookBalance, view.currency)],
              ['Statement balance', `${money(view.currentBalance, view.currency)}${view.balanceAsOfDate ? ` on ${isoDay(view.balanceAsOfDate)}` : ''}`],
              ['Opening balance', money(view.openingBalance, view.currency)],
              ['Overdraft limit', view.overdraftLimit != null ? money(view.overdraftLimit, view.currency) : '—'],
              ['Last reconciled', isoDay(view.lastReconciledDate) || 'Never'],
              ['Status', view.status],
            ].map(([k, v]) => (
              <React.Fragment key={k}>
                <dt className="text-gray-500">{k}</dt>
                <dd className="text-gray-900">{v}</dd>
              </React.Fragment>
            ))}
          </dl>
          {view.notes && <p className="text-sm text-gray-600 whitespace-pre-line">{view.notes}</p>}
        </Shell>
      )}

      {editing && (
        <Shell
          title={editing.id ? 'Edit bank account' : 'Add bank account'}
          onClose={() => setEditing(null)}
          onSubmit={save}
          submitLabel={editing.id ? 'Save' : 'Create'}
          busy={busy}
          error={formError}
          wide
        >
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Field label="Account code *"><input value={editing.form.accountCode} onChange={(e) => set({ accountCode: e.target.value })} className={INPUT} maxLength={50} /></Field>
            <Field label="Account name *"><input value={editing.form.accountName} onChange={(e) => set({ accountName: e.target.value })} className={INPUT} /></Field>
            <Field label="Bank *"><input value={editing.form.bankName} onChange={(e) => set({ bankName: e.target.value })} className={INPUT} /></Field>
            <Field label="Branch *"><input value={editing.form.branchName} onChange={(e) => set({ branchName: e.target.value })} className={INPUT} /></Field>
            <Field label="Account number *"><input value={editing.form.accountNumber} onChange={(e) => set({ accountNumber: e.target.value })} className={INPUT} /></Field>
            <Field label="Type">
              <select value={editing.form.accountType} onChange={(e) => set({ accountType: e.target.value as any })} className={INPUT}>
                {BANK_ACCOUNT_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="IFSC"><input value={editing.form.ifscCode ?? ''} onChange={(e) => set({ ifscCode: e.target.value.toUpperCase() })} className={INPUT} maxLength={50} /></Field>
            <Field label="SWIFT"><input value={editing.form.swiftCode ?? ''} onChange={(e) => set({ swiftCode: e.target.value.toUpperCase() })} className={INPUT} maxLength={50} /></Field>
            <Field label="Currency"><input value={editing.form.currency ?? 'INR'} onChange={(e) => set({ currency: e.target.value.toUpperCase() })} className={INPUT} maxLength={3} /></Field>
            <Field label="Ledger account (asset)">
              <select value={editing.form.glAccountId ?? ''} onChange={(e) => set({ glAccountId: e.target.value })} className={INPUT}>
                <option value="">Not linked</option>
                {ledger.map((g) => (
                  <option key={g.id} value={g.id}>{g.accountCode} {g.accountName}</option>
                ))}
              </select>
            </Field>
            <Field label="Opening balance (before any activity)">
              <input type="number" step="0.01" value={editing.form.openingBalance ?? 0} onChange={(e) => set({ openingBalance: Number(e.target.value) })} className={INPUT} />
            </Field>
            <Field label="Overdraft limit">
              <input type="number" step="0.01" min="0" value={editing.form.overdraftLimit ?? ''} onChange={(e) => set({ overdraftLimit: e.target.value === '' ? undefined : Number(e.target.value) })} className={INPUT} />
            </Field>
            {editing.id && (
              <Field label="Status">
                <select value={editing.form.status ?? 'Active'} onChange={(e) => set({ status: e.target.value as any })} className={INPUT}>
                  {BANK_ACCOUNT_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </Field>
            )}
            <label className="flex items-center gap-2 mt-6">
              <input type="checkbox" checked={!!editing.form.isDefault} onChange={(e) => set({ isDefault: e.target.checked })} />
              Default account for payments
            </label>
            <div className="col-span-2">
              <Field label="Notes"><textarea value={editing.form.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} className={INPUT} rows={2} /></Field>
            </div>
          </div>
        </Shell>
      )}
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="bg-white border rounded-lg p-3">
      <div className="flex items-center gap-2 text-xs text-gray-500"><Building2 className="h-3.5 w-3.5" />{label}</div>
      <div className={`text-lg font-semibold ${warn ? 'text-amber-700' : 'text-gray-900'}`}>{value}</div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
