'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, ChevronLeft, ChevronRight, Filter, Loader2, Plus, RotateCcw, Search, Undo2 } from 'lucide-react'
import {
  purchaseReturnService,
  PURCHASE_RETURN_STATUSES,
  type PurchaseReturn,
  type PurchaseReturnStatus,
  type PurchaseReturnVendor,
} from '@/services/purchase-return.service'
import { STATUS_STYLE, formatDay, formatMoney } from '@/components/procurement/purchase-returns/shared'

const PAGE_SIZE = 20

export default function PurchaseReturnsPage() {
  const router = useRouter()
  const [rows, setRows] = useState<PurchaseReturn[]>([])
  const [total, setTotal] = useState(0)
  const [vendors, setVendors] = useState<PurchaseReturnVendor[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [status, setStatus] = useState<PurchaseReturnStatus | ''>('')
  const [vendorId, setVendorId] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  // Debounce the text filter so each keystroke is not a request.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [searchInput])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await purchaseReturnService.list({
        status: status || undefined,
        vendorId: vendorId || undefined,
        search: search || undefined,
        page,
        limit: PAGE_SIZE,
      })
      setRows(res.results)
      setTotal(res.pagination.total ?? (res.results ?? []).length)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load purchase returns')
    } finally {
      setLoading(false)
    }
  }, [status, vendorId, search, page])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    purchaseReturnService
      .vendors()
      .then(setVendors)
      .catch(() => setVendors([]))
  }, [])

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filtered = Boolean(status || vendorId || search)

  return (
    <div className="w-full min-h-screen px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Undo2 className="w-6 h-6 text-indigo-600" />
            Purchase Returns
          </h1>
          <p className="text-sm text-gray-600">Goods going back to suppliers, their debit notes and credit notes</p>
        </div>
        <Link
          href="/procurement/returns/new"
          className="px-3 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 flex items-center gap-2 text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Return from GRN
        </Link>
      </div>

      <div className="bg-white rounded-xl shadow p-3 border border-gray-100 flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search return, vendor, GRN or debit note number..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div className="relative">
          <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as PurchaseReturnStatus | '')
              setPage(1)
            }}
            className="pl-9 pr-8 py-2 border border-gray-200 rounded-lg bg-white"
          >
            <option value="">All statuses</option>
            {PURCHASE_RETURN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <select
          aria-label="Vendor"
          value={vendorId}
          onChange={(e) => {
            setVendorId(e.target.value)
            setPage(1)
          }}
          className="px-3 py-2 border border-gray-200 rounded-lg bg-white"
        >
          <option value="">All vendors</option>
          {vendors.map((v) => (
            <option key={v.vendorId} value={v.vendorId}>
              {v.vendorName} ({v.returns})
            </option>
          ))}
        </select>
        <button
          onClick={load}
          className="px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 flex items-center gap-2 text-sm"
        >
          <RotateCcw className="w-4 h-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-red-600" />
          <span className="text-red-700 text-sm">{error}</span>
          <button onClick={load} className="ml-auto px-3 py-1 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700">
            Retry
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl shadow border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr className="text-left text-xs font-semibold text-gray-600 uppercase">
                <th className="px-3 py-2">Return</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Vendor</th>
                <th className="px-3 py-2">GRN</th>
                <th className="px-3 py-2">Reason</th>
                <th className="px-3 py-2 text-right">Value</th>
                <th className="px-3 py-2">Debit note</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-gray-500">
                    <Loader2 className="w-6 h-6 animate-spin inline-block mr-2" />
                    Loading purchase returns...
                  </td>
                </tr>
              ) : rows.length === 0 && !error ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-gray-500">
                    {filtered
                      ? 'No purchase returns match these filters.'
                      : 'No purchase returns yet. Return rejected goods from an inspected goods receipt to start one.'}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => router.push(`/procurement/returns/${r.id}`)}
                    className="hover:bg-indigo-50/40 cursor-pointer"
                  >
                    <td className="px-3 py-2 font-medium text-indigo-700">
                      <Link href={`/procurement/returns/${r.id}`} onClick={(e) => e.stopPropagation()}>
                        {r.returnNumber}
                      </Link>
                    </td>
                    <td className="px-3 py-2">{formatDay(r.returnDate)}</td>
                    <td className="px-3 py-2">{r.vendorName}</td>
                    <td className="px-3 py-2">{r.goodsReceiptNumber || '—'}</td>
                    <td className="px-3 py-2">{r.returnReason}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(r.totalAmount, r.currency)}</td>
                    <td className="px-3 py-2">{r.debitNoteNumber || '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[r.status] ?? ''}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-3 py-2 border-t border-gray-100 text-sm text-gray-600">
          <span>
            {total} return{total === 1 ? '' : 's'} · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              className="px-2 py-1 border rounded-lg disabled:opacity-40 flex items-center"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page >= pages || loading}
              className="px-2 py-1 border rounded-lg disabled:opacity-40 flex items-center"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
