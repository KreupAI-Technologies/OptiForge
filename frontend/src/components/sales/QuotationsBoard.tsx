'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { quotationService } from '@/services/quotation.service';
import { Shell } from './DialogShell';

/** A quotation row as the backend returns it (status in lower case). */
export interface QuotationRow {
  id: string;
  quotationNumber: string;
  customerName: string;
  contactPerson?: string;
  quotationDate: string;
  validUntil: string;
  status: QStatus;
  revision: number;
  currency: string;
  totalAmount: number | string;
  marginStatus?: 'healthy' | 'warning' | 'critical';
  overallMarginPercentage?: number | string;
  notes?: string;
  convertedToOrderId?: string;
  items?: unknown[];
}

export type QStatus = 'draft' | 'sent' | 'under_review' | 'accepted' | 'rejected' | 'expired' | 'converted';

export const Q_LABEL: Record<QStatus, string> = {
  draft: 'Draft',
  sent: 'Sent, awaiting customer',
  under_review: 'Margin approval needed',
  accepted: 'Accepted',
  rejected: 'Rejected',
  expired: 'Expired',
  converted: 'Converted to order',
};

const TONE: Record<QStatus, string> = {
  draft: 'bg-gray-100 text-gray-700',
  sent: 'bg-blue-100 text-blue-800',
  under_review: 'bg-amber-100 text-amber-800',
  accepted: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  expired: 'bg-orange-100 text-orange-800',
  converted: 'bg-emerald-100 text-emerald-800',
};

const money = (n: number | string, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(n) || 0);
const day = (s?: string) => (s ? String(s).slice(0, 10) : '—');
const daysLeft = (s: string) => Math.ceil((new Date(String(s).slice(0, 10)).getTime() - new Date(new Date().toISOString().slice(0, 10)).getTime()) / 86_400_000);
const err = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

type Dialog = { kind: 'accept' | 'reject'; q: QuotationRow };

/**
 * One Sales > Quotations status page: real quotations in the given statuses
 * with the lifecycle step each can take next.
 */
export default function QuotationsBoard({
  title,
  subtitle,
  statuses,
  emptyText,
}: {
  title: string;
  subtitle: string;
  statuses: QStatus[];
  emptyText: string;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<QuotationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; href?: string } | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | QStatus>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [text, setText] = useState('');
  const key = statuses.join(',');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await quotationService.getAllQuotations({ status: key as any });
      setRows((data ?? []) as unknown as QuotationRow[]);
    } catch (e) {
      setError(err(e, 'Could not load quotations'));
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = (q: QuotationRow) =>
    setRows((list) => (statuses.includes(q.status) ? list.map((x) => (x.id === q.id ? q : x)) : list.filter((x) => x.id !== q.id)));

  const run = async (q: QuotationRow, label: string, fn: () => Promise<unknown>, after: (r: any) => void) => {
    setBusy(q.id + label);
    setError(null);
    setNotice(null);
    try {
      after(await fn());
    } catch (e) {
      setError(err(e, `Could not ${label}`));
    } finally {
      setBusy(null);
    }
  };

  const confirmDialog = async () => {
    if (!dialog) return;
    const { q, kind } = dialog;
    if (kind === 'reject' && !text.trim()) return setError('Give the reason');
    await run(
      q,
      kind,
      () => (kind === 'accept' ? quotationService.acceptQuotation(q.id, text.trim() || undefined) : quotationService.rejectQuotation(q.id, text.trim())),
      (r) => {
        changed(r as QuotationRow);
        setNotice({ text: `${q.quotationNumber} ${kind === 'accept' ? 'accepted; convert it to an order when ready' : 'rejected'}` });
      },
    );
    setDialog(null);
    setText('');
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (!q || [r.quotationNumber, r.customerName, r.contactPerson].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [rows, search, status]);

  const total = rows.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0);
  const expiring = rows.filter((r) => r.status === 'sent' && daysLeft(r.validUntil) <= 7).length;

  const exportRows = () =>
    exportToCsv(
      `${title.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}`,
      visible.map((r) => ({
        quotation: r.quotationNumber,
        date: day(r.quotationDate),
        validUntil: day(r.validUntil),
        customer: r.customerName,
        status: Q_LABEL[r.status],
        margin: r.overallMarginPercentage !== undefined ? Number(r.overallMarginPercentage).toFixed(1) : '',
        amount: Number(r.totalAmount) || 0,
        currency: r.currency,
      })),
    );

  const btn = 'px-3 py-1.5 text-xs rounded-lg disabled:opacity-50';
  const actions = (r: QuotationRow) => {
    const b = (label: string) => busy === r.id + label;
    const go = (label: string, fn: () => Promise<unknown>, msg: (x: any) => { text: string; href?: string }) =>
      run(r, label, fn, (x) => {
        if (x?.quotation) changed(x.quotation);
        else if (x?.id === r.id) changed(x);
        else if (x?.id) load();
        setNotice(msg(x));
      });
    const out: React.ReactNode[] = [
      <Link key="view" href={`/sales/quotations/${r.id}`} className={`${btn} border border-gray-300 hover:bg-gray-50`}>View</Link>,
    ];
    if (r.status === 'draft') {
      out.push(
        <button key="send" type="button" disabled={!!busy} onClick={() => go('send', () => quotationService.sendQuotation(r.id), (x) => ({ text: x.status === 'under_review' ? `${r.quotationNumber} needs margin approval before it goes out` : `${r.quotationNumber} sent` }))}
          className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`}>{b('send') ? 'Sending…' : 'Send'}</button>,
      );
    }
    if (r.status === 'under_review') {
      out.push(
        <button key="approve" type="button" disabled={!!busy} onClick={() => go('approve', () => quotationService.approveQuotation(r.id), () => ({ text: `${r.quotationNumber} approved and sent` }))}
          className={`${btn} bg-amber-600 hover:bg-amber-700 text-white`}>{b('approve') ? 'Approving…' : 'Approve margin'}</button>,
        <button key="reject" type="button" onClick={() => setDialog({ kind: 'reject', q: r })} className={`${btn} border border-red-200 text-red-700 hover:bg-red-50`}>Reject</button>,
      );
    }
    if (r.status === 'sent') {
      out.push(
        <button key="accept" type="button" onClick={() => setDialog({ kind: 'accept', q: r })} className={`${btn} bg-green-600 hover:bg-green-700 text-white`}>Customer accepted</button>,
        <button key="reject" type="button" onClick={() => setDialog({ kind: 'reject', q: r })} className={`${btn} border border-red-200 text-red-700 hover:bg-red-50`}>Customer declined</button>,
      );
    }
    if (r.status === 'accepted') {
      out.push(
        <button key="convert" type="button" disabled={!!busy} onClick={() => go('convert', () => quotationService.convertToOrder(r.id), (x) => ({ text: `${r.quotationNumber} converted to draft order ${x.orderNumber}`, href: `/sales/orders/${x.orderId}` }))}
          className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>{b('convert') ? 'Converting…' : 'Convert to order'}</button>,
      );
    }
    if (r.status === 'expired' || r.status === 'rejected') {
      out.push(
        <button key="revise" type="button" disabled={!!busy} onClick={() => go('revise', () => quotationService.reviseQuotation(r.id), (x) => ({ text: `Revision ${x.quotationNumber} created as a draft`, href: `/sales/quotations/${x.id}` }))}
          className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`}>{b('revise') ? 'Revising…' : 'Revise'}</button>,
      );
    }
    if (r.status === 'converted' && r.convertedToOrderId) {
      out.push(<Link key="order" href={`/sales/orders/${r.convertedToOrderId}`} className={`${btn} border border-gray-300 hover:bg-gray-50`}>Open order</Link>);
    }
    out.push(
      <button key="dup" type="button" disabled={!!busy} onClick={() => go('copy', () => quotationService.duplicateQuotation(r.id), (x) => ({ text: `Copied as draft ${x.quotationNumber}`, href: `/sales/quotations/${x.id}` }))}
        className={`${btn} border border-gray-300 hover:bg-gray-50`}>{b('copy') ? 'Copying…' : 'Copy'}</button>,
    );
    return out;
  };

  return (
    <div className="w-full px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => window.history.back()} aria-label="Back" className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-600">{subtitle}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button type="button" onClick={exportRows} disabled={!visible.length}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <button type="button" onClick={() => router.push('/sales/quotations/create')}
            className="px-3 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-2">
            <Plus className="h-4 w-4" /> New quotation
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Quotations</p>
          <p className="text-2xl font-bold">{rows.length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Value</p>
          <p className="text-2xl font-bold">{money(total)}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Sent, expiring within 7 days</p>
          <p className={`text-2xl font-bold ${expiring ? 'text-amber-600' : ''}`}>{expiring}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search quotation, customer…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm" />
        </div>
        {statuses.length > 1 && (
          <select value={status} onChange={(e) => setStatus(e.target.value as 'all' | QStatus)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="all">All</option>
            {statuses.map((s) => <option key={s} value={s}>{Q_LABEL[s]}</option>)}
          </select>
        )}
      </div>

      {notice && (
        <div className="p-3 rounded-lg bg-green-50 text-green-800 text-sm">
          {notice.text}
          {notice.href && <> · <Link className="underline" href={notice.href}>open</Link></>}
        </div>
      )}
      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {loading ? (
        <div className="p-6 text-gray-500 text-sm">Loading quotations…</div>
      ) : !visible.length ? (
        <div className="p-6 text-gray-500 text-sm bg-white border rounded-lg">{emptyText}</div>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => {
            const left = daysLeft(r.validUntil);
            return (
              <div key={r.id} className="bg-white border rounded-lg p-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[240px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900">{r.quotationNumber}</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${TONE[r.status]}`}>{Q_LABEL[r.status]}</span>
                      {r.marginStatus && r.marginStatus !== 'healthy' && (
                        <span className={`px-2 py-0.5 rounded-full text-xs ${r.marginStatus === 'critical' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                          Margin {Number(r.overallMarginPercentage ?? 0).toFixed(1)}%
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-700">{r.customerName}{r.contactPerson ? ` · ${r.contactPerson}` : ''}</p>
                    <p className="text-xs text-gray-500">
                      Dated {day(r.quotationDate)} · Valid until {day(r.validUntil)}
                      {['draft', 'sent', 'under_review'].includes(r.status) && (left < 0 ? ' (lapsed)' : ` (${left} days left)`)}
                      {r.items ? ` · ${(r.items ?? []).length} line${(r.items ?? []).length === 1 ? '' : 's'}` : ''}
                    </p>
                    {r.notes && <p className="text-xs text-gray-500 whitespace-pre-line line-clamp-2">{r.notes}</p>}
                  </div>
                  <div className="text-right space-y-2">
                    <p className="text-lg font-bold text-gray-900">{money(r.totalAmount, r.currency)}</p>
                    <div className="flex flex-wrap gap-2 justify-end">{actions(r)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dialog && (
        <Shell
          title={dialog.kind === 'accept' ? 'Customer accepted' : 'Reject quotation'}
          subtitle={`${dialog.q.quotationNumber} · ${dialog.q.customerName}`}
          onClose={() => { setDialog(null); setText(''); }}
          onSubmit={confirmDialog}
          submitLabel={dialog.kind === 'accept' ? 'Record acceptance' : 'Reject'}
          busy={!!busy}
          error={null}
        >
          <label className="block text-sm">
            <span className="text-gray-700">{dialog.kind === 'accept' ? 'Customer reference or PO (optional)' : 'Reason'}</span>
            <textarea className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        </Shell>
      )}
    </div>
  );
}
