'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  FileText, Search, Filter, Plus, Download, Upload, Eye,
  CheckCircle, XCircle, AlertCircle, Clock, Banknote, Link,
  ChevronDown, Package, ShoppingCart, FileCheck,
  AlertTriangle, Check, X, RefreshCw, Send, Trash2, BookOpen,
} from 'lucide-react'
import {
  procurementPurchaseInvoiceService,
  type PurchaseInvoiceLineInput,
} from '@/services/procurement-purchase-invoice.service'
import { purchaseOrderService } from '@/services/purchase-order.service'
import { AttachmentsService } from '@/services/attachments.service'
import { exportToCsv } from '@/lib/export'
import { companyCurrency } from '@/lib/currency';

type UiStatus = 'draft' | 'pending' | 'approved' | 'rejected' | 'paid'

type InvoiceLineView = {
  name: string
  code: string
  qty: number
  poQty: number
  grnQty: number
  price: number
  poPrice: number
  lineStatus: string
}

type InvoiceView = {
  uuid: string
  number: string
  vendorInvoiceNumber: string
  vendor: string
  purchaseOrderId: string
  poNumber: string
  grnNumber: string
  grnDate: string
  date: string
  dueDate: string
  amount: number
  balance: number
  rawStatus: string
  status: UiStatus
  matchingStatus: 'matched' | 'partial' | 'unmatched'
  rawMatching: string
  isPosted: boolean
  matched: boolean
  poTotal: number
  grnTotal: number
  items: InvoiceLineView[]
  discrepancies: string[]
  rejectionReason: string
}

const AWAITING = ['submitted', 'under verification', 'matched', 'mismatch']

// Maps the backend PurchaseInvoice status to the tabs on this page.
const mapStatus = (raw?: string): UiStatus => {
  const s = (raw || '').toLowerCase()
  if (s === 'draft') return 'draft'
  if (s.includes('paid')) return 'paid'
  if (s === 'approved' || s === 'posted' || s === 'overdue') return 'approved'
  if (s === 'rejected' || s === 'cancelled') return 'rejected'
  return 'pending'
}

// Maps the backend MatchingStatus to matched | partial | unmatched.
const mapMatching = (raw?: string, isMatched?: boolean): InvoiceView['matchingStatus'] => {
  const s = (raw || '').toLowerCase()
  if (isMatched || s.includes('3-way') || s.includes('2-way')) return 'matched'
  if (s.includes('mismatch') || s.includes('variance') || s.includes('exceeded')) return 'partial'
  return 'unmatched'
}

const num = (v: unknown) => Number(v ?? 0) || 0

const toView = (inv: any): InvoiceView => {
  const grns: any[] = Array.isArray(inv?.goodsReceipts) ? inv.goodsReceipts : []
  const details: any[] = Array.isArray(inv?.matchingDetails) ? inv.matchingDetails : []
  const items: InvoiceLineView[] = Array.isArray(inv?.items)
    ? (inv.items ?? []).map((it: any) => {
        const d = details.find((x) => x?.itemCode && x.itemCode === it?.itemCode)
        return {
          name: it?.itemName || it?.itemCode || it?.description || 'Item',
          code: it?.itemCode || '',
          qty: num(it?.invoicedQuantity),
          poQty: d ? num(d.poQuantity) : num(it?.orderedQuantity),
          grnQty: d ? num(d.grnQuantity) : num(it?.receivedQuantity),
          price: num(it?.netUnitPrice) || num(it?.unitPrice),
          poPrice: d ? num(d.poPrice) : 0,
          lineStatus: d?.status || 'Not matched yet',
        }
      })
    : []
  const discrepancies = Array.isArray(inv?.matchingExceptions)
    ? (inv.matchingExceptions ?? []).map((e: any) => e?.description).filter(Boolean)
    : []
  return {
    uuid: inv?.id || '',
    number: inv?.internalInvoiceNumber || inv?.vendorInvoiceNumber || inv?.id || '',
    vendorInvoiceNumber: inv?.vendorInvoiceNumber || '',
    vendor: inv?.vendorName || '',
    purchaseOrderId: inv?.purchaseOrderId || '',
    poNumber: inv?.purchaseOrderNumber || '',
    grnNumber: grns.map((g) => g?.grnNumber).filter(Boolean).join(', '),
    grnDate: grns[0]?.grnDate ? String(grns[0].grnDate).slice(0, 10) : '',
    date: inv?.invoiceDate ? String(inv.invoiceDate).slice(0, 10) : '',
    dueDate: inv?.dueDate ? String(inv.dueDate).slice(0, 10) : '',
    amount: num(inv?.totalAmount),
    balance: num(inv?.balanceAmount),
    rawStatus: inv?.status || '',
    status: mapStatus(inv?.status),
    matchingStatus: mapMatching(inv?.matchingStatus, inv?.isMatched),
    rawMatching: inv?.matchingStatus || '',
    isPosted: Boolean(inv?.isPostedToAccounting),
    matched: Boolean(inv?.isMatched),
    poTotal: details.reduce((s, d) => s + num(d?.poAmount), 0),
    grnTotal: details.reduce((s, d) => s + num(d?.grnAmount), 0),
    items,
    discrepancies,
    rejectionReason: inv?.rejectionReason || '',
  }
}

const money = (v: number) => v.toLocaleString(undefined, { maximumFractionDigits: 2 })

type PoOption = { id: string; poNumber: string; vendorId: string; vendorName: string; currency: string }
type DraftLine = PurchaseInvoiceLineInput & { include: boolean; orderedQty: number; receivedQty: number }

const today = () => new Date().toISOString().slice(0, 10)

function CreateInvoiceModal({
  withUpload,
  onClose,
  onCreated,
}: {
  withUpload: boolean
  onClose: () => void
  onCreated: (message: string) => void
}) {
  const [pos, setPos] = useState<PoOption[]>([])
  const [poId, setPoId] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([])
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(today())
  const [dueDate, setDueDate] = useState(today())
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [submitAfter, setSubmitAfter] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const res: any = await purchaseOrderService.getAllPurchaseOrders()
        const rows: any[] = Array.isArray(res) ? res : res?.data ?? []
        setPos(
          rows.map((po) => ({
            id: po.id,
            poNumber: po.poNumber,
            vendorId: po.vendorId,
            vendorName: po.vendorName,
            currency: po.currency || companyCurrency(),
          })),
        )
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load purchase orders')
      }
    })()
  }, [])

  const selectPo = async (id: string) => {
    setPoId(id)
    setLines([])
    if (!id) return
    try {
      const po: any = await purchaseOrderService.getPurchaseOrderById(id)
      setLines(
        (po?.items ?? []).map((it: any) => {
          const ordered = num(it.orderedQuantity ?? it.quantity)
          const received = num(it.receivedQuantity)
          return {
            include: true,
            poItemId: it.id,
            itemId: it.itemId,
            itemCode: it.itemCode,
            itemName: it.itemName,
            uom: it.uom ?? it.unit,
            orderedQty: ordered,
            receivedQty: received,
            invoicedQuantity: received > 0 ? received : ordered,
            unitPrice: num(it.netUnitPrice) || num(it.unitPrice),
            taxRate: it.taxRate !== undefined ? num(it.taxRate) : undefined,
          }
        }),
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the purchase order lines')
    }
  }

  const setLine = (idx: number, patch: Partial<DraftLine>) =>
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)))

  const chosen = lines.filter((l) => l.include && l.invoicedQuantity > 0)
  const estimate = chosen.reduce((s, l) => {
    const net = l.invoicedQuantity * l.unitPrice
    return s + net + (net * num(l.taxRate)) / 100
  }, 0)

  const save = async () => {
    setError(null)
    const po = pos.find((p) => p.id === poId)
    if (!po) return setError('Choose the purchase order this invoice bills.')
    if (!vendorInvoiceNumber.trim()) return setError("Enter the supplier's invoice number.")
    if (chosen.length === 0) return setError('Bill at least one line with a quantity above zero.')
    setSaving(true)
    try {
      const created = await procurementPurchaseInvoiceService.create({
        vendorInvoiceNumber: vendorInvoiceNumber.trim(),
        invoiceDate,
        dueDate,
        invoiceType: 'Standard',
        purchaseOrderId: po.id,
        purchaseOrderNumber: po.poNumber,
        vendorId: po.vendorId,
        vendorName: po.vendorName,
        currency: po.currency,
        notes: notes.trim() || undefined,
        items: chosen.map(({ include: _i, orderedQty: _o, receivedQty: _r, ...line }) => line),
      })
      if (file) await AttachmentsService.upload(file, 'purchase_invoice', created.id)
      let message = `Invoice ${created.internalInvoiceNumber} saved as draft.`
      if (submitAfter) {
        const r = await procurementPurchaseInvoiceService.submit(created.id)
        message = `Invoice ${created.internalInvoiceNumber} submitted: ${r?.invoice?.matchingStatus ?? r?.invoice?.status ?? 'matched'}.`
      }
      onCreated(message)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the invoice')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-4xl mx-3 max-h-[90vh] overflow-y-auto">
        <div className="p-3 border-b flex justify-between items-center">
          <h2 className="text-base font-semibold">Record Supplier Invoice</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="p-3 space-y-3">
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Purchase order</span>
              <select value={poId} onChange={(e) => selectPo(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="">Select a purchase order</option>
                {pos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.poNumber} - {p.vendorName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Supplier invoice number</span>
              <input value={vendorInvoiceNumber} onChange={(e) => setVendorInvoiceNumber(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Invoice date</span>
              <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Due date</span>
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
          </div>
          {lines.length > 0 && (
            <table className="of-table">
              <thead>
                <tr>
                  <th></th>
                  <th>Item</th>
                  <th className="text-right">Ordered</th>
                  <th className="text-right">Received</th>
                  <th className="text-right">Billed qty</th>
                  <th className="text-right">Unit price</th>
                  <th className="text-right">Tax %</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, idx) => (
                  <tr key={l.poItemId ?? idx}>
                    <td>
                      <input type="checkbox" checked={l.include} onChange={(e) => setLine(idx, { include: e.target.checked })} />
                    </td>
                    <td>{l.itemCode} {l.itemName}</td>
                    <td className="text-right">{l.orderedQty}</td>
                    <td className="text-right">{l.receivedQty}</td>
                    <td className="text-right">
                      <input type="number" min={0} value={l.invoicedQuantity} onChange={(e) => setLine(idx, { invoicedQuantity: num(e.target.value) })} className="h-8 w-24 text-right rounded border border-gray-300 px-2 text-sm" />
                    </td>
                    <td className="text-right">
                      <input type="number" min={0} value={l.unitPrice} onChange={(e) => setLine(idx, { unitPrice: num(e.target.value) })} className="h-8 w-28 text-right rounded border border-gray-300 px-2 text-sm" />
                    </td>
                    <td className="text-right">
                      <input type="number" min={0} max={100} value={l.taxRate ?? ''} onChange={(e) => setLine(idx, { taxRate: e.target.value === '' ? undefined : num(e.target.value) })} className="h-8 w-20 text-right rounded border border-gray-300 px-2 text-sm" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <label className="block text-sm">
            <span className="block text-gray-600 mb-1">Notes</span>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" />
          </label>
          <label className="block text-sm">
            <span className="block text-gray-600 mb-1">Invoice document {withUpload ? '' : '(optional)'}</span>
            <input type="file" accept=".pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={submitAfter} onChange={(e) => setSubmitAfter(e.target.checked)} />
            Submit for matching and approval now
          </label>
        </div>
        <div className="p-3 border-t flex justify-between items-center">
          <span className="text-sm text-gray-600">Estimated total: {money(estimate)}</span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={save} disabled={saving}>
              {saving ? 'Saving...' : 'Save Invoice'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function InvoiceManagement() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'all' | UiStatus>('all')
  const [showMatchingModal, setShowMatchingModal] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [expandedInvoice, setExpandedInvoice] = useState<string | null>(null)
  const [invoices, setInvoices] = useState<InvoiceView[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  // Deep link from a purchase return: /procurement/invoices?search=DN-...
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('search')
    if (q) setSearch(q)
  }, [])
  const [showFilters, setShowFilters] = useState(false)
  const [matchFilter, setMatchFilter] = useState<'all' | InvoiceView['matchingStatus']>('all')
  const [createMode, setCreateMode] = useState<null | 'create' | 'upload'>(null)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const rows = await procurementPurchaseInvoiceService.getInvoices()
      setInvoices((rows || []).map(toView))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load invoices')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const selectedInvoice = invoices.find((i) => i.uuid === selectedId) ?? null

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true)
    setActionError(null)
    setNotice(null)
    try {
      await fn()
      setNotice(message)
      await load()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  const approve = (inv: InvoiceView) => {
    if (inv.matched) {
      return run(() => procurementPurchaseInvoiceService.approve(inv.uuid), `Invoice ${inv.number} approved.`)
    }
    const notes = window.prompt('This invoice did not match its order and receipts. Why approve it anyway?')
    if (!notes || !notes.trim()) return
    return run(() => procurementPurchaseInvoiceService.approve(inv.uuid, notes.trim()), `Invoice ${inv.number} approved with override.`)
  }

  const reject = (inv: InvoiceView, prefix: string, question: string) => {
    const reason = window.prompt(question)
    if (!reason || !reason.trim()) return
    return run(
      () => procurementPurchaseInvoiceService.reject(inv.uuid, `${prefix}${reason.trim()}`),
      `Invoice ${inv.number} sent back to the supplier desk.`,
    )
  }

  const submit = (inv: InvoiceView) =>
    run(() => procurementPurchaseInvoiceService.submit(inv.uuid), `Invoice ${inv.number} submitted and matched.`)

  const rematch = (inv: InvoiceView) =>
    run(() => procurementPurchaseInvoiceService.performThreeWayMatch(inv.uuid), `Invoice ${inv.number} matched again.`)

  const postToAccounting = (inv: InvoiceView) =>
    run(() => procurementPurchaseInvoiceService.postToAccounting(inv.uuid), `Invoice ${inv.number} posted to accounting.`)

  const removeDraft = (inv: InvoiceView) => {
    if (!window.confirm(`Delete draft invoice ${inv.number}?`)) return
    return run(() => procurementPurchaseInvoiceService.remove(inv.uuid), `Draft ${inv.number} deleted.`)
  }

  const downloadLines = (inv: InvoiceView) =>
    exportToCsv(`invoice-${inv.number}`, inv.items, [
      { key: 'code', label: 'Item code' },
      { key: 'name', label: 'Item' },
      { key: 'qty', label: 'Invoiced qty' },
      { key: 'price', label: 'Unit price' },
      { key: 'poQty', label: 'Ordered qty' },
      { key: 'grnQty', label: 'Accepted qty' },
      { key: 'poPrice', label: 'Order price' },
      { key: 'lineStatus', label: 'Match' },
    ])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter(
      (i) =>
        (activeTab === 'all' || i.status === activeTab) &&
        (matchFilter === 'all' || i.matchingStatus === matchFilter) &&
        (!q ||
          [i.number, i.vendorInvoiceNumber, i.vendor, i.poNumber, i.grnNumber].some((v) => v.toLowerCase().includes(q))),
    )
  }, [invoices, activeTab, matchFilter, search])

  const downloadList = () =>
    exportToCsv('purchase-invoices', visible, [
      { key: 'number', label: 'Invoice' },
      { key: 'vendorInvoiceNumber', label: 'Supplier invoice' },
      { key: 'vendor', label: 'Vendor' },
      { key: 'poNumber', label: 'PO' },
      { key: 'grnNumber', label: 'GRN' },
      { key: 'date', label: 'Date' },
      { key: 'dueDate', label: 'Due' },
      { key: 'amount', label: 'Amount' },
      { key: 'balance', label: 'Balance' },
      { key: 'rawStatus', label: 'Status' },
      { key: 'rawMatching', label: 'Matching' },
    ])

  const matchedCount = invoices.filter((i) => i.matchingStatus === 'matched').length
  const stats = {
    total: invoices.length,
    pending: invoices.filter((i) => i.status === 'pending').length,
    totalAmount: invoices.reduce((sum, i) => sum + (Number(i.amount) || 0), 0),
    outstanding: invoices.filter((i) => i.isPosted).reduce((sum, i) => sum + (Number(i.balance) || 0), 0),
    matchingRate: invoices.length ? percentOf(matchedCount, invoices.length) : 0,
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid': return 'bg-green-100 text-green-700'
      case 'approved': return 'bg-blue-100 text-blue-700'
      case 'pending': return 'bg-amber-100 text-amber-700'
      case 'rejected': return 'bg-red-100 text-red-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  const getMatchingStatusIcon = (status: string) => {
    switch (status) {
      case 'matched':
        return <CheckCircle className="h-4 w-4 text-green-600" />
      case 'partial':
        return <AlertCircle className="h-4 w-4 text-amber-600" />
      case 'unmatched':
        return <XCircle className="h-4 w-4 text-red-600" />
      default:
        return <Clock className="h-4 w-4 text-gray-600" />
    }
  }

  const canRematch = (inv: InvoiceView) => (inv.rawStatus ?? '').toLowerCase() === 'draft' || (inv.rawStatus ?? '').toLowerCase() === 'rejected' || AWAITING.includes((inv.rawStatus ?? '').toLowerCase())

  const renderMatchingModal = (inv: InvoiceView) => (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-5xl mx-3 max-h-[90vh] overflow-y-auto">
        <div className="p-3 border-b sticky top-0 bg-white z-10">
          <div className="flex justify-between items-center">
            <h2 className="text-base font-semibold">Three-Way Matching - {inv.number}</h2>
            <Button variant="ghost" size="icon" onClick={() => setShowMatchingModal(false)} aria-label="Close">
              <X />
            </Button>
          </div>
        </div>

        <div className="p-3">
          {actionError && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>}
          <div className="grid grid-cols-3 gap-2 mb-2">
            <div className="bg-blue-50 rounded-lg p-3">
              <div className="flex items-center gap-3 mb-2">
                <ShoppingCart className="h-4 w-4 text-blue-600" />
                <h3 className="font-semibold">Purchase Order</h3>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-600">PO Number:</span><span className="font-medium">{inv.poNumber || 'None'}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Ordered value (billed lines):</span><span className="font-medium">{money(inv.poTotal)}</span></div>
              </div>
            </div>

            <div className="bg-green-50 rounded-lg p-3">
              <div className="flex items-center gap-3 mb-2">
                <Package className="h-4 w-4 text-green-600" />
                <h3 className="font-semibold">Goods Receipt</h3>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-600">GRN:</span><span className="font-medium">{inv.grnNumber || 'Not linked'}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Received Date:</span><span className="font-medium">{inv.grnDate || '-'}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Accepted value:</span><span className="font-medium">{money(inv.grnTotal)}</span></div>
              </div>
            </div>

            <div className="bg-purple-50 rounded-lg p-3">
              <div className="flex items-center gap-3 mb-2">
                <FileText className="h-4 w-4 text-purple-600" />
                <h3 className="font-semibold">Invoice</h3>
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-gray-600">Supplier invoice:</span><span className="font-medium">{inv.vendorInvoiceNumber}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Amount:</span><span className="font-medium">{money(inv.amount)}</span></div>
                <div className="flex justify-between"><span className="text-gray-600">Date:</span><span className="font-medium">{inv.date}</span></div>
              </div>
            </div>
          </div>

          <div className="mb-2">
            <h3 className="font-semibold mb-2 flex items-center gap-2">
              <FileCheck className="h-4 w-4 text-gray-600" />
              Line Item Comparison ({inv.rawMatching || 'not matched yet'})
            </h3>
            <div className="overflow-x-auto">
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr className="bg-gray-50">
                    <th>Item</th>
                    <th className="text-center">PO Qty</th>
                    <th className="text-center">PO Price</th>
                    <th className="text-center">Accepted Qty</th>
                    <th className="text-center">Invoiced Qty</th>
                    <th className="text-center">Invoice Price</th>
                    <th className="text-center">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {(inv.items ?? []).map((item, idx) => (
                    <tr key={idx}>
                      <td className="font-medium">{item.name}</td>
                      <td className="text-center">{item.poQty}</td>
                      <td className="text-center">{money(item.poPrice)}</td>
                      <td className={`text-center py-3 px-4 ${item.grnQty < item.qty ? 'text-red-600 font-medium' : ''}`}>{item.grnQty}</td>
                      <td className="text-center">{item.qty}</td>
                      <td className={`text-center py-3 px-4 ${item.poPrice && item.price > item.poPrice ? 'text-red-600 font-medium' : ''}`}>{money(item.price)}</td>
                      <td className="text-center">
                        {item.lineStatus === 'Matched' ? (
                          <CheckCircle className="h-4 w-4 text-green-600 inline" />
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle className="h-4 w-4" />{item.lineStatus}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>

          {(inv.discrepancies ?? []).length > 0 && (
            <div className="mb-2">
              <h3 className="font-semibold mb-2 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600" />
                Discrepancies Found
              </h3>
              <div className="bg-amber-50 rounded-lg p-3">
                <ul className="space-y-2">
                  {(inv.discrepancies ?? []).map((disc, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5" />
                      <span className="text-sm">{disc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <div className="flex justify-between items-center pt-3 border-t">
            <div className="flex gap-3">
              <Button
                variant="outline"
                onClick={() => rematch(inv)}
                disabled={busy || !canRematch(inv)}
              >
                <RefreshCw />
                Re-match
              </Button>
              <Button
                variant="outline"
                onClick={() => router.push(`/procurement/purchase-orders/view/${inv.purchaseOrderId}`)}
                disabled={!inv.purchaseOrderId}
              >
                <Eye />
                View Purchase Order
              </Button>
            </div>
            {inv.status === 'pending' && (
              <div className="flex gap-3">
                {inv.matched ? (
                  <Button onClick={() => approve(inv)} disabled={busy}>
                    <Check />
                    Approve Invoice
                  </Button>
                ) : (
                  <>
                    <Button variant="outline" onClick={() => approve(inv)} disabled={busy}>
                      <Check />
                      Approve with Override
                    </Button>
                    <Button
                      onClick={() => reject(inv, 'Clarification requested: ', 'What should the supplier clarify?')}
                      disabled={busy}
                    >
                      <AlertCircle />
                      Request Clarification
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => reject(inv, 'Disputed: ', 'Why is this invoice disputed?')}
                      disabled={busy}
                    >
                      <X />
                      Dispute Invoice
                    </Button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="p-3">
      <div className="bg-white rounded-lg p-3 mb-2">
        <div className="flex justify-between items-center mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Invoice Management</h1>
            <p className="text-gray-600 mt-1">Three-way matching and invoice processing</p>
          </div>
          <div className="flex gap-3">
            <Button variant="outline" onClick={() => setCreateMode('upload')}>
              <Upload />
              Upload Invoice
            </Button>
            <Button onClick={() => setCreateMode('create')}>
              <Plus />
              Create Invoice
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="bg-gray-50 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <FileText className="h-5 w-5 text-blue-600" />
              <span className="text-xl font-semibold text-gray-900">{stats.total}</span>
            </div>
            <div className="text-sm text-gray-600">Total Invoices</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <Clock className="h-4 w-4 text-gray-400" />
              <span className="text-xl font-semibold text-gray-900">{stats.pending}</span>
            </div>
            <div className="text-sm text-gray-600">Pending Approval</div>
            <div className="text-xs text-gray-600 mt-1">Requires action</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <Banknote className="h-4 w-4 text-gray-400" />
              <span className="text-xl font-semibold text-gray-900">{money(stats.totalAmount)}</span>
            </div>
            <div className="text-sm text-gray-600">Total Amount</div>
            <div className="text-xs text-gray-500 mt-1">Outstanding on posted invoices: {money(stats.outstanding)}</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <Link className="h-4 w-4 text-gray-400" />
              <span className="text-xl font-semibold text-gray-900">{stats.matchingRate}%</span>
            </div>
            <div className="text-sm text-gray-600">Matching Rate</div>
            <div className="text-xs text-gray-500 mt-1">2/3-way matched</div>
          </div>
        </div>
      </div>

      {actionError && !showMatchingModal && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {notice && <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{notice}</div>}

      <div className="bg-white rounded-lg mb-2">
        <div className="border-b">
          <div className="flex items-center justify-between p-3">
            <div className="flex gap-2">
              {(['all', 'draft', 'pending', 'approved', 'rejected', 'paid'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-4 py-2 rounded-lg capitalize ${
                    activeTab === tab ? 'bg-blue-100 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="flex gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search invoices..."
                  className="h-8 pl-8 w-64 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <Button variant="outline" onClick={() => setShowFilters((v) => !v)}>
                <Filter />
                <span className="text-gray-700">Filter</span>
              </Button>
              <Button variant="outline" onClick={downloadList}>
                <Download />
                <span className="text-gray-700">Download</span>
              </Button>
            </div>
          </div>
          {showFilters && (
            <div className="px-3 pb-3 flex items-center gap-2 text-sm">
              <span className="text-gray-600">Matching:</span>
              <select value={matchFilter} onChange={(e) => setMatchFilter(e.target.value as typeof matchFilter)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                <option value="all">All</option>
                <option value="matched">Matched</option>
                <option value="partial">Variance</option>
                <option value="unmatched">Not matched</option>
              </select>
            </div>
          )}
        </div>

        <div className="p-3">
          {loading && <div className="text-center text-gray-500 py-6">Loading invoices...</div>}
          {error && !loading && <div className="text-center text-red-600 py-6">{error}</div>}
          {!loading && !error && visible.length === 0 && <div className="text-center text-gray-500 py-6">No invoices found.</div>}
          <div className="space-y-2">
            {visible.map((invoice) => (
              <div key={invoice.uuid} className="border rounded-lg">
                <div className="p-3 cursor-pointer" onClick={() => setExpandedInvoice(expandedInvoice === invoice.uuid ? null : invoice.uuid)}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold text-gray-900">{invoice.number}</h3>
                        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(invoice.status)}`}>{invoice.rawStatus}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-2 text-sm text-gray-600">
                        <span>{invoice.vendor}</span>
                        <span>•</span>
                        <span>Supplier ref: {invoice.vendorInvoiceNumber}</span>
                        <span>•</span>
                        <span>PO: {invoice.poNumber || 'None'}</span>
                        {invoice.grnNumber && (
                          <>
                            <span>•</span>
                            <span>GRN: {invoice.grnNumber}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="font-semibold text-gray-900">{money(invoice.amount)}</div>
                        <div className="text-sm text-gray-500">Due: {invoice.dueDate}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        {getMatchingStatusIcon(invoice.matchingStatus)}
                        <span className="text-sm capitalize">{invoice.matchingStatus}</span>
                      </div>
                      <ChevronDown className={`h-5 w-5 text-gray-400 ${expandedInvoice === invoice.uuid ? 'rotate-180' : ''}`} />
                    </div>
                  </div>
                </div>

                {expandedInvoice === invoice.uuid && (
                  <div className="border-t p-3 bg-gray-50">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                      <div>
                        <h4 className="font-medium text-gray-900 mb-2">Invoice Items</h4>
                        <div className="space-y-2">
                          {(invoice.items ?? []).map((item, idx) => (
                            <div key={idx} className="flex justify-between text-sm">
                              <span className="text-gray-600">{item.name}</span>
                              <span className="text-gray-900">
                                {item.qty} × {money(item.price)} = {money(item.qty * item.price)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div>
                        <h4 className="font-medium text-gray-900 mb-2">Matching Results</h4>
                        {invoice.rejectionReason && invoice.status === 'rejected' && (
                          <div className="mb-2 text-sm text-red-700">Rejected: {invoice.rejectionReason}</div>
                        )}
                        {(invoice.discrepancies ?? []).length > 0 ? (
                          <div className="space-y-2">
                            {(invoice.discrepancies ?? []).map((disc, idx) => (
                              <div key={idx} className="flex items-start gap-2 text-sm">
                                <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5" />
                                <span className="text-gray-600">{disc}</span>
                              </div>
                            ))}
                          </div>
                        ) : invoice.matched ? (
                          <div className="flex items-center gap-2 text-sm text-green-600">
                            <CheckCircle className="h-4 w-4" />
                            <span>All items matched</span>
                          </div>
                        ) : (
                          <div className="text-sm text-gray-500">Not matched yet. Submit the invoice to match it.</div>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-end flex-wrap gap-3 mt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation()
                          setActionError(null)
                          setSelectedId(invoice.uuid)
                          setShowMatchingModal(true)
                        }}
                      >
                        <Link />
                        View Matching
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => router.push(`/procurement/bills/${invoice.uuid}`)}>
                        <Eye />
                        View Invoice
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => downloadLines(invoice)}>
                        <Download />
                        Download
                      </Button>
                      {(invoice.status === 'draft' || invoice.status === 'rejected') && invoice.rawStatus !== 'Cancelled' && (
                        <Button size="sm" onClick={() => submit(invoice)} disabled={busy}>
                          <Send />
                          {invoice.status === 'draft' ? 'Submit for Matching' : 'Resubmit'}
                        </Button>
                      )}
                      {invoice.status === 'draft' && (
                        <Button variant="outline" size="sm" onClick={() => removeDraft(invoice)} disabled={busy} className="text-red-700">
                          <Trash2 />
                          Delete Draft
                        </Button>
                      )}
                      {invoice.status === 'pending' && (
                        <>
                          <Button size="sm" onClick={() => approve(invoice)} disabled={busy}>
                            <Check />
                            Approve
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => reject(invoice, '', 'Reason for rejecting this invoice?')}
                            disabled={busy}
                          >
                            <X />
                            Reject
                          </Button>
                        </>
                      )}
                      {invoice.rawStatus === 'Approved' && !invoice.isPosted && (
                        <Button size="sm" onClick={() => postToAccounting(invoice)} disabled={busy}>
                          <BookOpen />
                          Post to Accounting
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {showMatchingModal && selectedInvoice && renderMatchingModal(selectedInvoice)}
      {createMode && (
        <CreateInvoiceModal
          withUpload={createMode === 'upload'}
          onClose={() => setCreateMode(null)}
          onCreated={(message) => {
            setCreateMode(null)
            setNotice(message)
            load()
          }}
        />
      )}
    </div>
  )
}
