'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft, FileText, User, Calendar, Package, Send, CheckCircle, XCircle, ShoppingCart,
  Edit, Copy, Printer, GitBranch, Trash2, Ban, ClipboardCheck,
} from 'lucide-react';
import {
  cpqQuoteService, Quote, QuoteItem, QuoteApprovalStatus, QUOTE_STATUS_STYLE, quoteActions,
} from '@/services/cpq/cpq-quote.service';
import { errorText } from '@/services/cpq/http';
import { Notice, NoticeState, ReasonDialog, ConfirmDialog, money, day } from '@/components/cpq/CpqUi';
import { printCurrentView } from '@/lib/export';

type Dialog = null | 'reject' | 'decline' | 'accept' | 'cancel' | 'version' | 'delete' | 'approve';

export default function QuoteViewPage() {
  const router = useRouter();
  const params = useParams();
  const id = String(params?.id ?? '');

  const [quote, setQuote] = useState<Quote | null>(null);
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [approval, setApproval] = useState<QuoteApprovalStatus | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [q, its, appr] = await Promise.all([
        cpqQuoteService.findOne(id),
        cpqQuoteService.findItems(id),
        cpqQuoteService.approvalStatus(id).catch(() => null),
      ]);
      setQuote(q);
      setApproval(appr);
      setItems(Array.isArray(its) ? its : []);
    } catch (err) {
      setError(errorText(err, 'Failed to load quote'));
      setQuote(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (id) load();
  }, [id, load]);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      setNotice({ kind: 'ok', text: ok });
      await load();
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const can = quote ? quoteActions(quote.status) : null;
  const btn = 'px-3 py-2 text-sm rounded-lg border flex items-center gap-2 disabled:opacity-50';

  return (
    <div className="min-h-screen bg-gray-50 px-4 py-3">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/cpq/quotes')} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back to quotes">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <FileText className="w-6 h-6 text-blue-600" />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{quote?.quoteNumber || 'Quote'}</h1>
            <p className="text-sm text-gray-500">Quote detail{quote ? ` · version ${quote.version}` : ''}</p>
          </div>
        </div>
        {quote && can && (
          <div className="flex flex-wrap gap-2">
            {can.edit && (
              <button className={`${btn} bg-white border-gray-300`} onClick={() => router.push(`/cpq/quotes/create?id=${quote.id}`)}>
                <Edit className="w-4 h-4" /> Edit
              </button>
            )}
            {can.submit && (
              <button className={`${btn} bg-white border-yellow-300 text-yellow-800`} disabled={busy}
                onClick={() => act(() => cpqQuoteService.submitForApproval(quote.id), 'Submitted for approval')}>
                <ClipboardCheck className="w-4 h-4" /> Submit for approval
              </button>
            )}
            {can.approve && (
              <>
                <button className={`${btn} bg-green-600 border-green-600 text-white`} disabled={busy} onClick={() => setDialog('approve')}>
                  <CheckCircle className="w-4 h-4" /> Approve
                </button>
                <button className={`${btn} bg-white border-red-300 text-red-700`} disabled={busy} onClick={() => setDialog('reject')}>
                  <XCircle className="w-4 h-4" /> Reject
                </button>
              </>
            )}
            {can.send && (
              <button className={`${btn} bg-blue-600 border-blue-600 text-white`} disabled={busy}
                onClick={() => act(() => cpqQuoteService.sendToCustomer(quote.id), 'Quote sent to the customer')}>
                <Send className="w-4 h-4" /> Send to customer
              </button>
            )}
            {can.respond && (
              <>
                <button className={`${btn} bg-green-600 border-green-600 text-white`} disabled={busy} onClick={() => setDialog('accept')}>
                  <CheckCircle className="w-4 h-4" /> Customer accepted
                </button>
                <button className={`${btn} bg-white border-red-300 text-red-700`} disabled={busy} onClick={() => setDialog('decline')}>
                  <XCircle className="w-4 h-4" /> Customer declined
                </button>
              </>
            )}
            {can.convert && (
              <button className={`${btn} bg-purple-600 border-purple-600 text-white`} disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await cpqQuoteService.convertToOrder(quote.id);
                    setNotice({ kind: 'ok', text: `Sales order ${res.orderNumber} created` });
                    await load();
                  } catch (err) {
                    setNotice({ kind: 'error', text: errorText(err) });
                  } finally {
                    setBusy(false);
                  }
                }}>
                <ShoppingCart className="w-4 h-4" /> Convert to order
              </button>
            )}
            {quote.convertedOrderId && (
              <button className={`${btn} bg-white border-purple-300 text-purple-700`} onClick={() => router.push(`/sales/orders/${quote.convertedOrderId}`)}>
                <ShoppingCart className="w-4 h-4" /> Open sales order
              </button>
            )}
            <button className={`${btn} bg-white border-gray-300`} disabled={busy} onClick={() => setDialog('version')}>
              <GitBranch className="w-4 h-4" /> New version
            </button>
            <button className={`${btn} bg-white border-gray-300`} disabled={busy}
              onClick={async () => {
                try {
                  const copy = await cpqQuoteService.duplicate(quote.id);
                  router.push(`/cpq/quotes/view/${copy.id}`);
                } catch (err) {
                  setNotice({ kind: 'error', text: errorText(err) });
                }
              }}>
              <Copy className="w-4 h-4" /> Copy
            </button>
            <button className={`${btn} bg-white border-gray-300`} onClick={printCurrentView}>
              <Printer className="w-4 h-4" /> Print
            </button>
            {can.cancel && (
              <button className={`${btn} bg-white border-gray-300 text-gray-700`} disabled={busy} onClick={() => setDialog('cancel')}>
                <Ban className="w-4 h-4" /> Cancel quote
              </button>
            )}
            {can.remove && (
              <button className={`${btn} bg-white border-red-300 text-red-700`} disabled={busy} onClick={() => setDialog('delete')}>
                <Trash2 className="w-4 h-4" /> Delete
              </button>
            )}
          </div>
        )}
      </div>

      <Notice notice={notice} onClose={() => setNotice(null)} />

      {loading && (
        <div className="text-center py-16">
          <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
          <p className="mt-3 text-gray-500">Loading quote…</p>
        </div>
      )}

      {!loading && error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-center text-red-700">{error}</div>
      )}

      {!loading && !error && quote && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">{quote.name || quote.quoteNumber}</h2>
                {quote.notes && <p className="text-sm text-gray-500 mt-1 whitespace-pre-line">{quote.notes}</p>}
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium border ${QUOTE_STATUS_STYLE[quote.status] ?? ''}`}>
                {quote.status}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="flex items-start gap-2">
                <User className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-500">Customer</p>
                  <p className="font-medium text-gray-900">{quote.customerName || quote.customerId}</p>
                  {quote.contactName && <p className="text-gray-500">{quote.contactName}</p>}
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-500">Quote date / expires</p>
                  <p className="font-medium text-gray-900">
                    {day(quote.quoteDate)} · {quote.expirationDate ? day(quote.expirationDate) : `${quote.validityDays} days after sending`}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <FileText className="w-4 h-4 text-gray-400 mt-0.5" />
                <div>
                  <p className="text-gray-500">Terms</p>
                  <p className="font-medium text-gray-900">{quote.paymentTerms || '—'} · {quote.deliveryTerms || '—'}</p>
                </div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs text-gray-600">
              <p>Created by: <span className="font-medium">{quote.createdBy || '—'}</span></p>
              <p>Approved by: <span className="font-medium">{quote.approvedBy || '—'}</span>{quote.approvedAt ? ` (${day(quote.approvedAt)})` : ''}</p>
              <p>Sent: <span className="font-medium">{quote.sentAt ? `${day(quote.sentAt)} by ${quote.sentBy ?? ''}` : '—'}</span></p>
              <p>Customer response: <span className="font-medium">{quote.customerResponseAt ? day(quote.customerResponseAt) : '—'}</span></p>
            </div>
            {approval && (approval.required ?? []).length > 0 && (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                <p className="font-medium text-gray-900">
                  Approval matrix: {(approval.rules ?? []).map((r) => r.name).join(', ')}
                </p>
                <p className="text-gray-700">
                  Needs {(approval.required ?? []).map((r) => `${r.count} × ${r.role}`).join(' + ')}.{' '}
                  {(approval.signoffs ?? []).length > 0 &&
                    `Signed off: ${(approval.signoffs ?? []).map((s) => `${s.by} (${s.role})`).join(', ')}. `}
                  {quote.status === 'Pending Approval' && (approval.outstanding ?? []).length > 0 &&
                    `Still needed: ${(approval.outstanding ?? []).map((r) => `${r.count} × ${r.role}`).join(' + ')}.`}
                </p>
              </div>
            )}
            {(quote.approvalNotes || quote.customerFeedback) && (
              <div className="mt-3 space-y-1 text-sm">
                {quote.approvalNotes && <p><span className="text-gray-500">Approval notes:</span> {quote.approvalNotes}</p>}
                {quote.customerFeedback && <p><span className="text-gray-500">Customer feedback:</span> {quote.customerFeedback}</p>}
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-200">
              <Package className="w-4 h-4 text-gray-500" />
              <h3 className="font-semibold text-gray-900">Line items ({items.length})</h3>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">#</th>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Item</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">List price</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Disc %</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Amount</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-gray-500">No line items yet.</td>
                  </tr>
                )}
                {items.map((it) => (
                  <tr key={it.id}>
                    <td className="px-4 py-2 text-gray-500">{it.lineNumber}</td>
                    <td className="px-4 py-2">
                      <p className="font-medium text-gray-900">{it.name}</p>
                      <p className="text-xs text-gray-500">{it.sku}{it.description ? ` · ${it.description}` : ''}</p>
                    </td>
                    <td className="px-4 py-2 text-right">{Number(it.quantity)} {it.unit ?? ''}</td>
                    <td className="px-4 py-2 text-right">{money(it.listPrice, quote.currency)}</td>
                    <td className="px-4 py-2 text-right">{Number(it.discountPercentage).toFixed(2)}</td>
                    <td className="px-4 py-2 text-right font-medium">{money(it.extendedPrice, quote.currency)}</td>
                    <td className="px-4 py-2 text-right">{it.marginPercentage != null ? Number(it.marginPercentage).toFixed(1) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-gray-200 px-4 py-3 flex justify-end">
              <dl className="w-72 space-y-1 text-sm">
                <Row k="Subtotal" v={money(quote.subtotal, quote.currency)} />
                <Row k={`Discount (${Number(quote.discountPercentage).toFixed(2)}%)`} v={`- ${money(quote.totalDiscount, quote.currency)}`} />
                <Row k={`Tax (${Number(quote.taxPercentage).toFixed(2)}%)`} v={money(quote.taxAmount, quote.currency)} />
                <Row k="Shipping" v={money(quote.shippingAmount, quote.currency)} />
                <div className="border-t pt-1">
                  <Row k="Total" v={money(quote.totalAmount, quote.currency)} bold />
                </div>
                {quote.marginPercentage != null && <Row k="Margin" v={`${Number(quote.marginPercentage).toFixed(1)}%`} />}
              </dl>
            </div>
          </div>

          {quote.termsAndConditions && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="font-semibold text-gray-900 mb-2">Terms and conditions</h3>
              <p className="text-sm text-gray-700 whitespace-pre-line">{quote.termsAndConditions}</p>
            </div>
          )}
        </div>
      )}

      {quote && dialog === 'approve' && (
        <ReasonDialog title={`Approve ${quote.quoteNumber}`} label="Approval notes" required={false} submitLabel="Approve"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqQuoteService.approve(quote.id, t || undefined); setNotice({ kind: 'ok', text: 'Quote approved' }); await load(); }} />
      )}
      {quote && dialog === 'reject' && (
        <ReasonDialog title={`Reject ${quote.quoteNumber}`} submitLabel="Reject"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqQuoteService.reject(quote.id, t); setNotice({ kind: 'ok', text: 'Quote rejected' }); await load(); }} />
      )}
      {quote && dialog === 'accept' && (
        <ReasonDialog title="Customer accepted" label="Customer reference / feedback" required={false} submitLabel="Record acceptance"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqQuoteService.recordCustomerResponse(quote.id, true, t || undefined); setNotice({ kind: 'ok', text: 'Acceptance recorded' }); await load(); }} />
      )}
      {quote && dialog === 'decline' && (
        <ReasonDialog title="Customer declined" label="Why the customer declined" submitLabel="Record decline"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqQuoteService.recordCustomerResponse(quote.id, false, t); setNotice({ kind: 'ok', text: 'Decline recorded' }); await load(); }} />
      )}
      {quote && dialog === 'cancel' && (
        <ReasonDialog title={`Cancel ${quote.quoteNumber}`} submitLabel="Cancel quote"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqQuoteService.cancel(quote.id, t); setNotice({ kind: 'ok', text: 'Quote cancelled' }); await load(); }} />
      )}
      {quote && dialog === 'version' && (
        <ReasonDialog title={`New version of ${quote.quoteNumber}`} label="What changes in this version" required={false} submitLabel="Create version"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { const v = await cpqQuoteService.createVersion(quote.id, t || undefined); router.push(`/cpq/quotes/view/${v.id}`); }} />
      )}
      {quote && dialog === 'delete' && (
        <ConfirmDialog title={`Delete ${quote.quoteNumber}`} message="This draft quote and its lines will be deleted. This cannot be undone." confirmLabel="Delete"
          onClose={() => setDialog(null)}
          onConfirm={async () => { await cpqQuoteService.delete(quote.id); router.push('/cpq/quotes'); }} />
      )}
    </div>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
