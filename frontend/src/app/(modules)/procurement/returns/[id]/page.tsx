'use client'

import { dateTimeText } from '@/lib/date-text';
import { use, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  BookCheck,
  CheckCircle2,
  Circle,
  FileText,
  Loader2,
  PackageCheck,
  Send,
  Trash2,
  Truck,
  Undo2,
  XCircle,
} from 'lucide-react'
import {
  allowedReturnActions,
  purchaseReturnService,
  type PurchaseReturn,
  type PurchaseReturnDebitNote,
  type SupplierDocumentSummary,
} from '@/services/purchase-return.service'
import { STATUS_STYLE, formatDay, formatMoney } from '@/components/procurement/purchase-returns/shared'

type Panel = null | 'approve' | 'reject' | 'dispatch' | 'vendorReceived' | 'complete' | 'cancel' | 'delete'

const fmtTime = (v?: string | null) => (v ? dateTimeText(v, 'en-IN') : '')

interface TimelineStep {
  label: string
  at?: string | null
  by?: string | null
  detail?: string | null
  done: boolean
  tone?: 'bad'
}

function timeline(r: PurchaseReturn): TimelineStep[] {
  const steps: TimelineStep[] = [
    { label: 'Created', at: r.createdAt, by: r.createdBy, detail: r.goodsReceiptNumber ? `From GRN ${r.goodsReceiptNumber}` : null, done: true },
  ]
  if (r.status === 'Submitted' || r.status === 'Rejected') steps.push({ label: 'Submitted for approval', done: true })
  if (r.status === 'Rejected') {
    steps.push({ label: 'Rejected', at: r.rejectedAt, by: r.rejectedBy, detail: r.rejectionReason, done: true, tone: 'bad' })
    return steps
  }
  steps.push({ label: 'Approved', at: r.approvedAt, by: r.approvedBy, detail: r.approvalNotes, done: !!r.approvedAt })
  if (r.status === 'Cancelled') {
    steps.push({ label: 'Cancelled', at: r.updatedAt, done: true, tone: 'bad' })
    return steps
  }
  const transport = [r.transporterName, r.vehicleNumber && `vehicle ${r.vehicleNumber}`, r.lrNumber && `LR ${r.lrNumber}`, r.eWayBillNumber && `e-way bill ${r.eWayBillNumber}`]
    .filter(Boolean)
    .join(' · ')
  steps.push({
    label: 'Dispatched to vendor',
    at: r.dispatchDate,
    by: r.dispatchedBy,
    detail: [transport, r.debitNoteNumber && `debit note ${r.debitNoteNumber} raised`, r.isInventoryAdjusted && 'stock issued out']
      .filter(Boolean)
      .join(' · '),
    done: !!r.dispatchDate,
  })
  steps.push({
    label: 'Received by vendor',
    at: r.vendorAcknowledgedAt ?? r.vendorAcknowledgmentDate,
    by: r.vendorAcknowledgedBy,
    detail: [
      r.vendorAcknowledgmentDate && `received ${formatDay(r.vendorAcknowledgmentDate)}`,
      r.vendorAcknowledgmentReference && `ref ${r.vendorAcknowledgmentReference}`,
      r.vendorAcknowledgmentRemarks,
    ]
      .filter(Boolean)
      .join(' · '),
    done: r.status === 'Received by Vendor' || r.status === 'Completed' || !!r.vendorAcknowledgedAt,
  })
  steps.push({
    label: 'Credit note received · completed',
    at: r.creditNoteDate,
    detail: r.creditNoteNumber ? `${r.creditNoteNumber} for ${formatMoney(r.creditNoteAmount, r.currency)}` : null,
    done: r.status === 'Completed',
  })
  return steps
}

function DocCard({ title, doc, href }: { title: string; doc: SupplierDocumentSummary; href: string }) {
  return (
    <div className="border border-gray-100 rounded-lg p-3 text-sm space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-gray-500">{title}</span>
        <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-700">{doc.status}</span>
      </div>
      <Link href={href} className="font-semibold text-indigo-700 hover:underline">
        {doc.internalInvoiceNumber}
      </Link>
      {doc.vendorInvoiceNumber && <div className="text-gray-500 text-xs">Ref {doc.vendorInvoiceNumber}</div>}
      <div className="grid grid-cols-2 gap-x-3 text-xs text-gray-600 pt-1">
        <span>Total</span>
        <span className="text-right">{formatMoney(doc.totalAmount, doc.currency)}</span>
        <span>Balance</span>
        <span className="text-right">{formatMoney(doc.balanceAmount, doc.currency)}</span>
        {doc.debitNoteAmount > 0 && (
          <>
            <span>Debit notes applied</span>
            <span className="text-right">{formatMoney(doc.debitNoteAmount, doc.currency)}</span>
          </>
        )}
        {doc.journalEntryNumber && (
          <>
            <span>Journal</span>
            <span className="text-right">{doc.journalEntryNumber}</span>
          </>
        )}
      </div>
    </div>
  )
}

export default function PurchaseReturnDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [ret, setRet] = useState<PurchaseReturn | null>(null)
  const [note, setNote] = useState<PurchaseReturnDebitNote | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [noteError, setNoteError] = useState<string | null>(null)
  const [panel, setPanel] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [dispatch, setDispatch] = useState({ dispatchDate: '', transporterName: '', vehicleNumber: '', driverName: '', lrNumber: '', eWayBillNumber: '' })
  const [received, setReceived] = useState({ receivedDate: '', reference: '', remarks: '' })
  const [credit, setCredit] = useState({ creditNoteNumber: '', creditNoteAmount: '', creditNoteDate: '' })

  const loadNote = useCallback(async () => {
    setNoteError(null)
    try {
      setNote(await purchaseReturnService.debitNote(id))
    } catch (err) {
      setNoteError(err instanceof Error ? err.message : 'Failed to load the debit note')
    }
  }, [id])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setRet(await purchaseReturnService.get(id))
      await loadNote()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the purchase return')
    } finally {
      setLoading(false)
    }
  }, [id, loadNote])

  useEffect(() => {
    load()
  }, [load])

  const run = async (fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(true)
    setActionError(null)
    try {
      await fn()
      setPanel(null)
      setText('')
      after?.()
      await load()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'The action failed')
    } finally {
      setBusy(false)
    }
  }

  if (loading && !ret) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin mr-2" /> Loading purchase return...
      </div>
    )
  }
  if (error || !ret) {
    return (
      <div className="px-3 py-2 space-y-3">
        <Link href="/procurement/returns" className="text-sm text-indigo-700 flex items-center gap-1 hover:underline">
          <ArrowLeft className="w-4 h-4" /> Purchase returns
        </Link>
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600" />
          <span className="text-red-700 text-sm">{error ?? 'Purchase return not found'}</span>
          <button onClick={load} className="ml-auto px-3 py-1 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700">
            Retry
          </button>
        </div>
      </div>
    )
  }

  const can = allowedReturnActions(ret.status)
  const dn = note?.debitNote ?? null
  const inv = note?.againstInvoice ?? null
  const btn = 'px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50'
  const input = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm'

  return (
    <div className="w-full min-h-screen px-3 py-2 space-y-3">
      <Link href="/procurement/returns" className="text-sm text-indigo-700 flex items-center gap-1 hover:underline">
        <ArrowLeft className="w-4 h-4" /> Purchase returns
      </Link>

      <div className="bg-white rounded-xl shadow border border-gray-100 p-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Undo2 className="w-6 h-6 text-indigo-600" />
            {ret.returnNumber}
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[ret.status] ?? ''}`}>{ret.status}</span>
          </h1>
          <div className="text-sm text-gray-600 mt-1 flex flex-wrap gap-x-5 gap-y-1">
            <span>{ret.vendorName}{ret.vendorCode ? ` (${ret.vendorCode})` : ''}</span>
            <span>Dated {formatDay(ret.returnDate)}</span>
            {ret.goodsReceiptNumber && <span>GRN {ret.goodsReceiptNumber}</span>}
            {ret.purchaseOrderNumber && <span>PO {ret.purchaseOrderNumber}</span>}
            <span>{ret.returnReason}</span>
          </div>
          {ret.returnReasonDescription && <p className="text-sm text-gray-700 mt-2">{ret.returnReasonDescription}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {can.submit && (
            <button disabled={busy} onClick={() => run(() => purchaseReturnService.submit(ret.id))} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
              <Send className="w-4 h-4" /> Submit
            </button>
          )}
          {can.approve && (
            <button disabled={busy} onClick={() => setPanel('approve')} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>
              <CheckCircle2 className="w-4 h-4" /> Approve
            </button>
          )}
          {can.reject && (
            <button disabled={busy} onClick={() => setPanel('reject')} className={`${btn} border border-red-300 text-red-700 hover:bg-red-50`}>
              <XCircle className="w-4 h-4" /> Reject
            </button>
          )}
          {can.dispatch && (
            <button disabled={busy} onClick={() => setPanel('dispatch')} className={`${btn} bg-amber-600 text-white hover:bg-amber-700`}>
              <Truck className="w-4 h-4" /> Dispatch
            </button>
          )}
          {can.vendorReceived && (
            <button disabled={busy} onClick={() => setPanel('vendorReceived')} className={`${btn} bg-teal-600 text-white hover:bg-teal-700`}>
              <PackageCheck className="w-4 h-4" /> Vendor received
            </button>
          )}
          {can.complete && (
            <button disabled={busy} onClick={() => setPanel('complete')} className={`${btn} bg-green-600 text-white hover:bg-green-700`}>
              <BookCheck className="w-4 h-4" /> Record credit note
            </button>
          )}
          {can.cancel && (
            <button disabled={busy} onClick={() => setPanel('cancel')} className={`${btn} border border-gray-300 text-gray-700 hover:bg-gray-50`}>
              <Ban className="w-4 h-4" /> Cancel return
            </button>
          )}
          {can.remove && (
            <button disabled={busy} onClick={() => setPanel('delete')} className={`${btn} border border-red-300 text-red-700 hover:bg-red-50`}>
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3 text-sm text-red-700">
          <AlertCircle className="h-5 w-5" /> {actionError}
          <button onClick={() => setActionError(null)} className="ml-auto underline">Dismiss</button>
        </div>
      )}

      {panel && (
        <div className="bg-white rounded-xl shadow border border-indigo-100 p-4 space-y-3">
          {panel === 'approve' && (
            <>
              <h2 className="font-semibold">Approve the return</h2>
              <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2} placeholder="Approval notes (optional)" className={input} />
            </>
          )}
          {panel === 'reject' && (
            <>
              <h2 className="font-semibold">Reject the return</h2>
              <p className="text-sm text-gray-600">The goods receipt lines are released so they can be returned again later.</p>
              <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={2} placeholder="Reason *" className={input} />
            </>
          )}
          {panel === 'dispatch' && (
            <>
              <h2 className="font-semibold">Dispatch to {ret.vendorName}</h2>
              <p className="text-sm text-gray-600">
                Issues stock that went into the warehouse out again and raises a draft supplier debit note for {formatMoney(ret.totalAmount, ret.currency)}.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <label className="text-xs text-gray-600">Dispatch date
                  <input type="date" value={dispatch.dispatchDate} onChange={(e) => setDispatch({ ...dispatch, dispatchDate: e.target.value })} className={input} />
                </label>
                {([
                  ['transporterName', 'Transporter', 255],
                  ['vehicleNumber', 'Vehicle number', 50],
                  ['driverName', 'Driver', 100],
                  ['lrNumber', 'LR number', 100],
                  ['eWayBillNumber', 'E-way bill', 100],
                ] as const).map(([key, label, max]) => (
                  <label key={key} className="text-xs text-gray-600">{label}
                    <input value={dispatch[key]} maxLength={max} onChange={(e) => setDispatch({ ...dispatch, [key]: e.target.value })} className={input} />
                  </label>
                ))}
              </div>
            </>
          )}
          {panel === 'vendorReceived' && (
            <>
              <h2 className="font-semibold">{ret.vendorName} received the goods</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <label className="text-xs text-gray-600">Received on
                  <input type="date" value={received.receivedDate} min={ret.dispatchDate?.slice(0, 10)} onChange={(e) => setReceived({ ...received, receivedDate: e.target.value })} className={input} />
                </label>
                <label className="text-xs text-gray-600">Vendor reference (their GRN / inward no.)
                  <input value={received.reference} maxLength={100} onChange={(e) => setReceived({ ...received, reference: e.target.value })} className={input} />
                </label>
                <label className="text-xs text-gray-600">Remarks
                  <input value={received.remarks} maxLength={2000} onChange={(e) => setReceived({ ...received, remarks: e.target.value })} className={input} />
                </label>
              </div>
            </>
          )}
          {panel === 'complete' && (
            <>
              <h2 className="font-semibold">Record the vendor&apos;s credit note</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <label className="text-xs text-gray-600">Credit note number *
                  <input value={credit.creditNoteNumber} maxLength={100} onChange={(e) => setCredit({ ...credit, creditNoteNumber: e.target.value })} className={input} />
                </label>
                <label className="text-xs text-gray-600">Amount * (up to {formatMoney(ret.totalAmount, ret.currency)})
                  <input type="number" min={0} step="0.01" value={credit.creditNoteAmount} onChange={(e) => setCredit({ ...credit, creditNoteAmount: e.target.value })} className={input} />
                </label>
                <label className="text-xs text-gray-600">Date
                  <input type="date" value={credit.creditNoteDate} onChange={(e) => setCredit({ ...credit, creditNoteDate: e.target.value })} className={input} />
                </label>
              </div>
            </>
          )}
          {panel === 'cancel' && <p className="text-sm">Cancel {ret.returnNumber}? Its goods receipt lines are released so they can be returned again.</p>}
          {panel === 'delete' && <p className="text-sm">Delete draft {ret.returnNumber}? This cannot be undone; its goods receipt lines are released.</p>}
          <div className="flex justify-end gap-2">
            <button onClick={() => { setPanel(null); setText('') }} className={`${btn} border hover:bg-gray-50`}>Close</button>
            <button
              disabled={
                busy ||
                (panel === 'reject' && !text.trim()) ||
                (panel === 'complete' && (!credit.creditNoteNumber.trim() || credit.creditNoteAmount === '' || Number(credit.creditNoteAmount) < 0))
              }
              onClick={() => {
                if (panel === 'approve') run(() => purchaseReturnService.approve(ret.id, text.trim() || undefined))
                else if (panel === 'reject') run(() => purchaseReturnService.reject(ret.id, text.trim()))
                else if (panel === 'dispatch') run(() => purchaseReturnService.dispatch(ret.id, dispatch))
                else if (panel === 'vendorReceived')
                  run(() =>
                    purchaseReturnService.vendorReceived(ret.id, {
                      receivedDate: received.receivedDate || undefined,
                      reference: (received.reference ?? '').trim() || undefined,
                      remarks: (received.remarks ?? '').trim() || undefined,
                    }),
                  )
                else if (panel === 'complete')
                  run(() =>
                    purchaseReturnService.complete(ret.id, {
                      creditNoteNumber: (credit.creditNoteNumber ?? '').trim(),
                      creditNoteAmount: Number(credit.creditNoteAmount),
                      creditNoteDate: credit.creditNoteDate || undefined,
                    }),
                  )
                else if (panel === 'cancel') run(() => purchaseReturnService.cancel(ret.id))
                else if (panel === 'delete') {
                  setBusy(true)
                  setActionError(null)
                  purchaseReturnService
                    .remove(ret.id)
                    .then(() => router.push('/procurement/returns'))
                    .catch((err) => {
                      setActionError(err instanceof Error ? err.message : 'Delete failed')
                      setBusy(false)
                    })
                }
              }}
              className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} Confirm
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b font-semibold">Lines</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                <tr className="text-left">
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2 text-right">Received</th>
                  <th className="px-3 py-2 text-right">Returned</th>
                  <th className="px-3 py-2 text-right">Rate</th>
                  <th className="px-3 py-2 text-right">Tax</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(ret.items ?? []).length === 0 ? (
                  <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">No lines on this return.</td></tr>
                ) : (
                  (ret.items ?? []).map((l) => (
                    <tr key={l.lineNumber}>
                      <td className="px-3 py-2">{l.lineNumber}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{l.itemCode}</div>
                        <div className="text-xs text-gray-500">{l.itemName}{l.batchNumber ? ` · batch ${l.batchNumber}` : ''}</div>
                      </td>
                      <td className="px-3 py-2 text-right">{l.receivedQuantity} {l.uom}</td>
                      <td className="px-3 py-2 text-right font-medium">{l.returnQuantity} {l.uom}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(l.unitPrice, ret.currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(l.taxAmount, ret.currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(l.totalAmount, ret.currency)}</td>
                      <td className="px-3 py-2 text-xs">{l.returnReason}{l.remarks ? ` · ${l.remarks}` : ''}</td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot className="bg-gray-50 text-sm">
                <tr><td colSpan={6} className="px-3 py-1 text-right text-gray-600">Subtotal</td><td className="px-3 py-1 text-right">{formatMoney(ret.subtotal, ret.currency)}</td><td /></tr>
                <tr><td colSpan={6} className="px-3 py-1 text-right text-gray-600">Tax</td><td className="px-3 py-1 text-right">{formatMoney(ret.taxAmount, ret.currency)}</td><td /></tr>
                <tr><td colSpan={6} className="px-3 py-1 text-right font-semibold">Total</td><td className="px-3 py-1 text-right font-semibold">{formatMoney(ret.totalAmount, ret.currency)}</td><td /></tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-xl shadow border border-gray-100 p-4">
            <h2 className="font-semibold mb-3">Status timeline</h2>
            <ol className="space-y-3">
              {timeline(ret).map((s) => (
                <li key={s.label} className="flex gap-2 text-sm">
                  {s.done ? (
                    s.tone === 'bad' ? <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5 shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-gray-300 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <div className={s.done ? 'font-medium text-gray-900' : 'text-gray-400'}>{s.label}</div>
                    {(s.at || s.by) && s.done && (
                      <div className="text-xs text-gray-500">{fmtTime(s.at)}{s.by ? ` · ${s.by}` : ''}</div>
                    )}
                    {s.detail && s.done && <div className="text-xs text-gray-600">{s.detail}</div>}
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="bg-white rounded-xl shadow border border-gray-100 p-4 space-y-3">
            <h2 className="font-semibold flex items-center gap-2"><FileText className="w-4 h-4" /> Supplier debit note</h2>
            {noteError ? (
              <div className="text-sm text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> {noteError}
                <button onClick={loadNote} className="underline ml-auto">Retry</button>
              </div>
            ) : !dn ? (
              <p className="text-sm text-gray-500">
                {ret.dispatchDate ? 'No debit note was raised for this return.' : 'A draft debit note is raised when the goods are dispatched.'}
              </p>
            ) : (
              <>
                <DocCard title="Debit note" doc={dn} href={`/procurement/invoices?search=${encodeURIComponent(dn.internalInvoiceNumber)}`} />
                {!dn.isPostedToAccounting && (
                  <div className="flex flex-wrap gap-2">
                    {['Draft', 'Rejected'].includes(dn.status) && (
                      <button disabled={busy} onClick={() => run(() => purchaseReturnService.submitDebitNote(dn.id))} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                        <Send className="w-4 h-4" /> Submit
                      </button>
                    )}
                    {['Submitted', 'Under Verification', 'Matched', 'Mismatch'].includes(dn.status) && (
                      <button disabled={busy} onClick={() => run(() => purchaseReturnService.approveDebitNote(dn.id, dn.status === 'Matched' ? undefined : `Debit note for return ${ret.returnNumber}`))} className={`${btn} bg-indigo-600 text-white hover:bg-indigo-700`}>
                        <CheckCircle2 className="w-4 h-4" /> Approve
                      </button>
                    )}
                    {dn.isApproved && (
                      <button disabled={busy} onClick={() => run(() => purchaseReturnService.postDebitNote(dn.id))} className={`${btn} bg-green-600 text-white hover:bg-green-700`}>
                        <BookCheck className="w-4 h-4" /> Post to ledger
                      </button>
                    )}
                  </div>
                )}
                {dn.isPostedToAccounting && (
                  <p className="text-xs text-gray-600">
                    Posted{dn.journalEntryNumber ? ` as ${dn.journalEntryNumber}` : ''}.{' '}
                    {inv ? 'Applied to the invoice below.' : dn.balanceAmount < 0 ? `${formatMoney(-dn.balanceAmount, dn.currency)} stays as a credit with the supplier.` : ''}
                  </p>
                )}
                {inv ? (
                  <DocCard title="Applied to supplier invoice" doc={inv} href={`/procurement/invoices?search=${encodeURIComponent(inv.internalInvoiceNumber)}`} />
                ) : (
                  <p className="text-xs text-gray-500">Not against a posted supplier invoice; once posted it is a credit with the supplier.</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
