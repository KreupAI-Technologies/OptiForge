'use client';

import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Download,
  Edit,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  Unlock,
} from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { InvoicePartyPicker } from '@/components/finance/InvoicePartyPicker';
import { exportToCsv } from '@/lib/export';
import {
  CreditLimitRequest,
  CreditPosition,
  FinanceBankingService,
  isoDay,
  money,
} from '@/services/finance-banking.service';

const INPUT = 'w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm';
const RISKS = ['low', 'medium', 'high', 'very_high'];
const positionClass: Record<CreditPosition['position'], string> = {
  good: 'bg-green-100 text-green-700',
  warning: 'bg-yellow-100 text-yellow-800',
  critical: 'bg-orange-100 text-orange-800',
  blocked: 'bg-red-100 text-red-700',
};
const positionLabel: Record<CreditPosition['position'], string> = {
  good: 'Within limit',
  warning: 'Near limit',
  critical: 'Over limit',
  blocked: 'On hold',
};

type Dialog =
  | { kind: 'new'; customerId: string; customerName: string; creditLimit: string; paymentTerms: string; creditRating: string; riskCategory: string; reviewDate: string; notes: string }
  | { kind: 'terms'; c: CreditPosition; paymentTerms: string; creditRating: string; riskCategory: string; reviewDate: string; notes: string }
  | { kind: 'hold' | 'release'; c: CreditPosition; reason: string }
  | { kind: 'request'; c: CreditPosition; requestedLimit: string; justification: string; urgency: string }
  | { kind: 'decide'; r: CreditLimitRequest; approve: boolean; approvedLimit: string; notes: string; effectiveDate: string };

/**
 * Credit control: each customer's limit against open receivables (posted,
 * unpaid sales invoices), holds, and limit changes approved by a second user.
 * Approving a sales invoice for a customer on hold or over the limit is refused.
 */
export default function CreditManagementPage() {
  const [rows, setRows] = useState<CreditPosition[]>([]);
  const [requests, setRequests] = useState<CreditLimitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [positionFilter, setPositionFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, r] = await Promise.all([
        FinanceBankingService.creditPositions(),
        FinanceBankingService.limitRequests('Pending'),
      ]);
      setRows(p);
      setRequests(r);
    } catch (e: any) {
      setError(e.message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (c) =>
        (positionFilter === 'all' || c.position === positionFilter) &&
        (riskFilter === 'all' || (c.riskCategory ?? 'low') === riskFilter) &&
        (!q || (c.customerName ?? '').toLowerCase().includes(q) || String(c.customerId ?? '').toLowerCase().includes(q)),
    );
  }, [rows, search, positionFilter, riskFilter]);

  const totals = useMemo(() => {
    const limit = rows.reduce((s, c) => s + Number(c.creditLimit || 0), 0);
    const used = rows.reduce((s, c) => s + (Number(c.outstanding) || 0), 0);
    return {
      limit,
      used,
      pct: limit > 0 ? percentOf(used, limit) : 0,
      overdue: rows.reduce((s, c) => s + (Number(c.overdue) || 0), 0),
      atRisk: rows.filter((c) => c.position === 'critical' || c.position === 'blocked').length,
    };
  }, [rows]);

  const open = (d: Dialog) => {
    setDialogError(null);
    setDialog(d);
  };

  const submit = async () => {
    if (!dialog) return;
    setBusy(true);
    setDialogError(null);
    try {
      switch (dialog.kind) {
        case 'new':
          if (!dialog.customerId) throw new Error('Choose the customer');
          if (dialog.creditLimit === '' || Number(dialog.creditLimit) < 0) throw new Error('Enter the credit limit');
          await FinanceBankingService.createCreditLimit({
            customerId: dialog.customerId,
            customerName: dialog.customerName,
            creditLimit: Number(dialog.creditLimit),
            paymentTerms: dialog.paymentTerms || undefined,
            creditRating: dialog.creditRating || undefined,
            riskCategory: dialog.riskCategory,
            reviewDate: dialog.reviewDate || undefined,
            notes: dialog.notes || undefined,
          });
          break;
        case 'terms':
          await FinanceBankingService.updateCreditTerms(dialog.c.id, {
            paymentTerms: dialog.paymentTerms || undefined,
            creditRating: dialog.creditRating || undefined,
            riskCategory: dialog.riskCategory,
            reviewDate: dialog.reviewDate || undefined,
            notes: dialog.notes,
          });
          break;
        case 'hold':
          await FinanceBankingService.hold(dialog.c.id, dialog.reason);
          break;
        case 'release':
          await FinanceBankingService.release(dialog.c.id, dialog.reason);
          break;
        case 'request':
          if (dialog.requestedLimit === '') throw new Error('Enter the new limit');
          await FinanceBankingService.requestLimitChange(dialog.c.id, {
            requestedLimit: Number(dialog.requestedLimit),
            justification: dialog.justification,
            urgency: dialog.urgency,
          });
          break;
        case 'decide':
          await FinanceBankingService.decideLimitRequest(dialog.r.id, {
            approve: dialog.approve,
            approvedLimit: dialog.approve && dialog.approvedLimit !== '' ? Number(dialog.approvedLimit) : undefined,
            notes: dialog.notes || undefined,
            effectiveDate: dialog.effectiveDate || undefined,
          });
          break;
      }
      setDialog(null);
      await load();
    } catch (e: any) {
      setDialogError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: CreditPosition) => {
    if (!window.confirm(`Remove the credit limit for ${c.customerName}? Their invoices will no longer be credit-checked.`)) return;
    try {
      await FinanceBankingService.deleteCreditLimit(c.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const cancelRequest = async (r: CreditLimitRequest) => {
    try {
      await FinanceBankingService.cancelLimitRequest(r.id);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const exportCsv = () =>
    exportToCsv(
      `credit-positions-${new Date().toISOString().slice(0, 10)}.csv`,
      filtered.map((c) => ({
        customer: c.customerName,
        customerId: c.customerId ?? '',
        creditLimit: Number(c.creditLimit),
        outstanding: c.outstanding,
        available: c.available,
        utilizationPercent: c.utilizationPercent,
        overdue: c.overdue,
        oldestOverdueDays: c.oldestOverdueDays,
        openInvoices: c.openInvoices,
        paymentTerms: c.paymentTerms ?? '',
        risk: c.riskCategory ?? '',
        position: positionLabel[c.position],
        nextReview: isoDay(c.reviewDate),
      })),
    );

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Credit Management</h1>
          <p className="text-sm text-gray-600">Credit limits against open receivables; invoices over the limit or on hold are not approved</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button onClick={exportCsv} className="flex items-center gap-2 px-3 py-2 border rounded-lg text-sm hover:bg-gray-50"><Download className="h-4 w-4" />Export</button>
          <button
            onClick={() => open({ kind: 'new', customerId: '', customerName: '', creditLimit: '', paymentTerms: 'Net 30', creditRating: '', riskCategory: 'low', reviewDate: '', notes: '' })}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />New Credit Limit
          </button>
        </div>
      </div>

      {error && <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Total credit limit" value={money(totals.limit)} />
        <Stat label="Open receivables" value={`${money(totals.used)} (${totals.pct}%)`} />
        <Stat label="Overdue" value={money(totals.overdue)} warn={totals.overdue > 0} />
        <Stat label="Over limit or on hold" value={String(totals.atRisk)} warn={totals.atRisk > 0} />
      </div>

      {requests.length > 0 && (
        <div className="bg-white border rounded-lg">
          <h2 className="px-3 py-2 border-b font-semibold text-sm">Limit change requests awaiting approval</h2>
          <table className="w-full text-sm">
            <tbody>
              {requests.map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-3 py-2">{r.requestNumber}<div className="text-xs text-gray-500">by {r.requestedBy} on {isoDay(r.createdAt)} · {r.urgency}</div></td>
                  <td className="px-3 py-2">{r.customerName}</td>
                  <td className="px-3 py-2">{money(r.currentLimit)} → <span className="font-semibold">{money(r.requestedLimit)}</span></td>
                  <td className="px-3 py-2 text-gray-600">{r.justification}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <button onClick={() => open({ kind: 'decide', r, approve: true, approvedLimit: String(Number(r.requestedLimit)), notes: '', effectiveDate: new Date().toISOString().slice(0, 10) })} className="text-green-700 hover:underline mr-3">Approve</button>
                    <button onClick={() => open({ kind: 'decide', r, approve: false, approvedLimit: '', notes: '', effectiveDate: '' })} className="text-red-700 hover:underline mr-3">Reject</button>
                    <button onClick={() => cancelRequest(r)} className="text-gray-600 hover:underline">Withdraw</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search customer" className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm" />
        </div>
        <select value={positionFilter} onChange={(e) => setPositionFilter(e.target.value)} className="px-3 py-2 border rounded-lg text-sm">
          <option value="all">All positions</option>
          {Object.entries(positionLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} className="px-3 py-2 border rounded-lg text-sm">
          <option value="all">All risk levels</option>
          {RISKS.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}
        </select>
      </div>

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600 text-left">
            <tr>
              <th className="px-3 py-2">Customer</th>
              <th className="px-3 py-2 text-right">Limit</th>
              <th className="px-3 py-2 text-right">Open receivables</th>
              <th className="px-3 py-2 text-right">Available</th>
              <th className="px-3 py-2 text-right">Overdue</th>
              <th className="px-3 py-2">Position</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No credit limits</td></tr>}
            {filtered.map((c) => (
              <tr key={c.id} className="border-t align-top">
                <td className="px-3 py-2">
                  <div className="font-medium">{c.customerName}</div>
                  <div className="text-xs text-gray-500">
                    {[c.paymentTerms, c.riskCategory && `${(c.riskCategory ?? '').replace('_', ' ')} risk`, c.creditRating && `rating ${c.creditRating}`, c.reviewDate && `review ${isoDay(c.reviewDate)}`].filter(Boolean).join(' · ')}
                  </div>
                  {c.pendingRequest && <div className="text-xs text-blue-700">Pending: {money(c.pendingRequest.requestedLimit)} ({c.pendingRequest.requestNumber})</div>}
                </td>
                <td className="px-3 py-2 text-right">{money(c.creditLimit)}</td>
                <td className="px-3 py-2 text-right">
                  {money(c.outstanding)}
                  <div className="w-24 ml-auto bg-gray-200 rounded-full h-1.5 mt-1">
                    <div className={`h-1.5 rounded-full ${c.utilizationPercent > 100 ? 'bg-red-600' : c.utilizationPercent >= 90 ? 'bg-orange-500' : 'bg-green-600'}`} style={{ width: `${Math.min(c.utilizationPercent, 100)}%` }} />
                  </div>
                  <div className="text-xs text-gray-500">{c.utilizationPercent}% · {c.openInvoices} invoice(s)</div>
                </td>
                <td className={`px-3 py-2 text-right ${c.available < 0 ? 'text-red-700' : ''}`}>{money(c.available)}</td>
                <td className="px-3 py-2 text-right">{money(c.overdue)}{c.oldestOverdueDays > 0 && <div className="text-xs text-red-700">oldest {c.oldestOverdueDays} days</div>}</td>
                <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs ${positionClass[c.position]}`}>{positionLabel[c.position]}</span></td>
                <td className="px-3 py-2">
                  <div className="flex justify-end gap-1">
                    {c.customerId && (
                      <Link href={`/finance/receivables/invoices?q=${encodeURIComponent(c.customerName)}`} title="Open invoices" className="p-1.5 rounded hover:bg-gray-100"><FileText className="h-4 w-4" /></Link>
                    )}
                    <button onClick={() => open({ kind: 'request', c, requestedLimit: '', justification: '', urgency: 'normal' })} disabled={!!c.pendingRequest} title="Request limit change" className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-40"><TrendingUp className="h-4 w-4" /></button>
                    <button onClick={() => open({ kind: 'terms', c, paymentTerms: c.paymentTerms ?? '', creditRating: c.creditRating ?? '', riskCategory: c.riskCategory ?? 'low', reviewDate: isoDay(c.reviewDate), notes: c.notes ?? '' })} title="Edit terms" className="p-1.5 rounded hover:bg-gray-100"><Edit className="h-4 w-4" /></button>
                    {c.onHold ? (
                      <button onClick={() => open({ kind: 'release', c, reason: '' })} title="Release hold" className="p-1.5 rounded hover:bg-green-50 text-green-700"><Unlock className="h-4 w-4" /></button>
                    ) : (
                      <button onClick={() => open({ kind: 'hold', c, reason: '' })} title="Place on credit hold" className="p-1.5 rounded hover:bg-red-50 text-red-700"><Lock className="h-4 w-4" /></button>
                    )}
                    <button onClick={() => remove(c)} title="Remove limit" className="p-1.5 rounded hover:bg-red-50 text-red-600"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {dialog && (
        <Shell
          title={dialogTitle(dialog)}
          subtitle={
            dialog.kind === 'request' ? `Current limit ${money(dialog.c.creditLimit)}, open receivables ${money(dialog.c.outstanding)}`
              : dialog.kind === 'decide' ? `${dialog.r.customerName}: ${money(dialog.r.currentLimit)} → ${money(dialog.r.requestedLimit)}`
              : undefined
          }
          onClose={() => setDialog(null)}
          onSubmit={submit}
          submitLabel={dialog.kind === 'hold' ? 'Place hold' : dialog.kind === 'release' ? 'Release' : dialog.kind === 'request' ? 'Submit for approval' : dialog.kind === 'decide' ? (dialog.approve ? 'Approve' : 'Reject') : 'Save'}
          busy={busy}
          error={dialogError}
        >
          {dialog.kind === 'new' && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="col-span-2">Customer *
                <InvoicePartyPicker side="Customer" value={dialog.customerId} onChange={(p) => setDialog({ ...dialog, customerId: p?.id ?? '', customerName: p?.name ?? '' })} className={INPUT} />
              </label>
              <label>Credit limit *<input type="number" min="0" step="0.01" value={dialog.creditLimit} onChange={(e) => setDialog({ ...dialog, creditLimit: e.target.value })} className={INPUT} /></label>
              <label>Payment terms<input value={dialog.paymentTerms} onChange={(e) => setDialog({ ...dialog, paymentTerms: e.target.value })} className={INPUT} /></label>
              <label>Risk<select value={dialog.riskCategory} onChange={(e) => setDialog({ ...dialog, riskCategory: e.target.value })} className={INPUT}>{RISKS.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}</select></label>
              <label>Rating<input value={dialog.creditRating} onChange={(e) => setDialog({ ...dialog, creditRating: e.target.value })} className={INPUT} maxLength={20} /></label>
              <label>Next review<input type="date" value={dialog.reviewDate} onChange={(e) => setDialog({ ...dialog, reviewDate: e.target.value })} className={INPUT} /></label>
              <label className="col-span-2">Notes<textarea value={dialog.notes} onChange={(e) => setDialog({ ...dialog, notes: e.target.value })} className={INPUT} rows={2} /></label>
            </div>
          )}
          {dialog.kind === 'terms' && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <p className="col-span-2 text-xs text-gray-500">The limit itself changes through an approved request.</p>
              <label>Payment terms<input value={dialog.paymentTerms} onChange={(e) => setDialog({ ...dialog, paymentTerms: e.target.value })} className={INPUT} /></label>
              <label>Risk<select value={dialog.riskCategory} onChange={(e) => setDialog({ ...dialog, riskCategory: e.target.value })} className={INPUT}>{RISKS.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}</select></label>
              <label>Rating<input value={dialog.creditRating} onChange={(e) => setDialog({ ...dialog, creditRating: e.target.value })} className={INPUT} maxLength={20} /></label>
              <label>Next review<input type="date" value={dialog.reviewDate} onChange={(e) => setDialog({ ...dialog, reviewDate: e.target.value })} className={INPUT} /></label>
              <label className="col-span-2">Notes<textarea value={dialog.notes} onChange={(e) => setDialog({ ...dialog, notes: e.target.value })} className={INPUT} rows={3} /></label>
            </div>
          )}
          {(dialog.kind === 'hold' || dialog.kind === 'release') && (
            <label className="block text-sm">
              {dialog.kind === 'hold' ? (
                <span className="flex items-center gap-1 text-red-700 mb-1"><AlertTriangle className="h-4 w-4" />New sales invoices for this customer will not be approved while on hold.</span>
              ) : (
                <span className="flex items-center gap-1 text-green-700 mb-1"><CheckCircle className="h-4 w-4" />Invoices are approved again within the credit limit.</span>
              )}
              Reason *
              <textarea value={dialog.reason} onChange={(e) => setDialog({ ...dialog, reason: e.target.value })} className={INPUT} rows={3} required />
            </label>
          )}
          {dialog.kind === 'request' && (
            <div className="space-y-3 text-sm">
              <label className="block">New limit *<input type="number" min="0" step="0.01" value={dialog.requestedLimit} onChange={(e) => setDialog({ ...dialog, requestedLimit: e.target.value })} className={INPUT} /></label>
              <label className="block">Urgency<select value={dialog.urgency} onChange={(e) => setDialog({ ...dialog, urgency: e.target.value })} className={INPUT}>{['low', 'normal', 'high', 'urgent'].map((u) => <option key={u}>{u}</option>)}</select></label>
              <label className="block">Justification *<textarea value={dialog.justification} onChange={(e) => setDialog({ ...dialog, justification: e.target.value })} className={INPUT} rows={3} required /></label>
              <p className="text-xs text-gray-500">Another user approves the change.</p>
            </div>
          )}
          {dialog.kind === 'decide' && (
            <div className="space-y-3 text-sm">
              <p className="text-gray-600">{dialog.r.justification}</p>
              {dialog.approve && (
                <>
                  <label className="block">Approved limit<input type="number" min="0" step="0.01" value={dialog.approvedLimit} onChange={(e) => setDialog({ ...dialog, approvedLimit: e.target.value })} className={INPUT} /></label>
                  <label className="block">Effective from<input type="date" value={dialog.effectiveDate} onChange={(e) => setDialog({ ...dialog, effectiveDate: e.target.value })} className={INPUT} /></label>
                </>
              )}
              <label className="block">{dialog.approve ? 'Notes / conditions' : 'Reason *'}<textarea value={dialog.notes} onChange={(e) => setDialog({ ...dialog, notes: e.target.value })} className={INPUT} rows={3} /></label>
            </div>
          )}
        </Shell>
      )}
    </div>
  );
}

function dialogTitle(d: Dialog): string {
  switch (d.kind) {
    case 'new':
      return 'New credit limit';
    case 'terms':
      return `Credit terms: ${d.c.customerName}`;
    case 'hold':
      return `Credit hold: ${d.c.customerName}`;
    case 'release':
      return `Release hold: ${d.c.customerName}`;
    case 'request':
      return `Request limit change: ${d.c.customerName}`;
    case 'decide':
      return `${d.approve ? 'Approve' : 'Reject'} ${d.r.requestNumber}`;
  }
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="bg-white border rounded-lg p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-lg font-semibold ${warn ? 'text-amber-700' : 'text-gray-900'}`}>{value}</div>
    </div>
  );
}
