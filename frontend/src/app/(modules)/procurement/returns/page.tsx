'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, ChevronLeft, ChevronRight, Filter, Loader2, Plus, RotateCcw, Search } from 'lucide-react';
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
    <div className="p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Purchase Returns
          </h1>
          <p className="text-sm text-gray-600">Goods going back to suppliers, their debit notes and credit notes</p>
        </div>
        <Link
          href="/procurement/returns/new"
          className={buttonVariants()}
        >
          <Plus />
          Return from GRN
        </Link>
      </div>

      <div className="bg-white rounded-lg p-3 border border-gray-100 flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search return, vendor, GRN or debit note number..."
            className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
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
            className="h-8 pl-9 pr-8 rounded border border-gray-300 px-2 text-sm"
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
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="">All vendors</option>
          {vendors.map((v) => (
            <option key={v.vendorId} value={v.vendorId}>
              {v.vendorName} ({v.returns})
            </option>
          ))}
        </select>
        <Button
          variant="outline"
          onClick={load}
        >
          <RotateCcw />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <span className="text-red-700 text-sm">{error}</span>
          <Button variant="destructive" size="sm" onClick={load} className="ml-auto">
            Retry
          </Button>
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr className="font-semibold text-gray-600">
                <th>Return</th>
                <th>Date</th>
                <th>Vendor</th>
                <th>GRN</th>
                <th>Reason</th>
                <th className="text-right">Value</th>
                <th>Debit note</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">
                    <Loader2 className="w-4 h-4 animate-spin inline-block mr-2" />
                    Loading purchase returns...
                  </td>
                </tr>
              ) : rows.length === 0 && !error ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">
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
                    <td className="font-medium text-indigo-700">
                      <Link href={`/procurement/returns/${r.id}`} onClick={(e) => e.stopPropagation()}>
                        {r.returnNumber}
                      </Link>
                    </td>
                    <td>{formatDay(r.returnDate)}</td>
                    <td>{r.vendorName}</td>
                    <td>{r.goodsReceiptNumber || '—'}</td>
                    <td>{r.returnReason}</td>
                    <td className="text-right">{formatMoney(r.totalAmount, r.currency)}</td>
                    <td>{r.debitNoteNumber || '—'}</td>
                    <td>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${STATUS_STYLE[r.status] ?? ''}`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </DataGrid>
        </div>
        <div className="flex items-center justify-between px-3 py-2 border-t border-gray-100 text-sm text-gray-600">
          <span>
            {total} return{total === 1 ? '' : 's'} · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              aria-label="Previous page"
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page >= pages || loading}
              aria-label="Next page"
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
