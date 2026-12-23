'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { Suspense, useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, ArrowLeft, Loader2, PackageX } from 'lucide-react';
import {
  purchaseReturnService,
  RETURN_REASONS,
  type ReturnableGoodsReceipt,
  type ReturnReason,
} from '@/services/purchase-return.service'
import { formatDay, formatMoney } from '@/components/procurement/purchase-returns/shared'

function NewPurchaseReturn() {
  const router = useRouter()
  const params = useSearchParams()
  const [receipts, setReceipts] = useState<ReturnableGoodsReceipt[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [grnId, setGrnId] = useState(params.get('grnId') ?? '')
  const [returnReason, setReturnReason] = useState<ReturnReason>('Quality Issue')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await purchaseReturnService.returnableGoodsReceipts()
      setReceipts(list)
      setGrnId((current) => (current && list.some((g) => g.id === current) ? current : list[0]?.id ?? ''))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load goods receipts')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const selected = receipts.find((g) => g.id === grnId)

  const create = async () => {
    if (!selected || !reason.trim()) return
    setSaving(true)
    setSaveError(null)
    try {
      const created = await purchaseReturnService.createFromGoodsReceipt(selected.id, reason.trim(), returnReason)
      router.push(`/procurement/returns/${created.id}`)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to create the purchase return')
      setSaving(false)
    }
  }

  return (
    <div className="w-full min-h-screen px-3 py-2 space-y-3 max-w-5xl">
      <Link href="/procurement/returns" className="text-sm text-indigo-700 flex items-center gap-1 hover:underline">
        <ArrowLeft className="w-4 h-4" /> Purchase returns
      </Link>
      <div>
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Return rejected goods
        </h1>
        <p className="text-sm text-gray-600">
          Puts everything inspection rejected on a goods receipt onto a draft return to the supplier.
        </p>
      </div>

      {loading ? (
        <div className="bg-white rounded-lg p-3 text-center text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin inline-block mr-2" />
          Loading goods receipts with rejected goods...
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
          <AlertCircle className="h-4 w-4 text-red-600" />
          <span className="text-red-700 text-sm">{error}</span>
          <Button variant="destructive" size="sm" onClick={load} className="ml-auto">
            Retry
          </Button>
        </div>
      ) : receipts.length === 0 ? (
        <div className="bg-white rounded-lg p-3 text-center text-gray-500">
          <PackageX className="w-5 h-5 mx-auto text-gray-300 mb-2" />
          No inspected goods receipt has rejected goods waiting to be returned.
          <div className="mt-3">
            <Link href="/procurement/grn" className="text-indigo-700 hover:underline text-sm">
              Go to goods receipts
            </Link>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-100 p-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm">
              <span className="block text-gray-700 font-medium mb-1">Goods receipt</span>
              <select
                value={grnId}
                onChange={(e) => setGrnId(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {receipts.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.grnNumber} · {g.vendorName} · {formatMoney(g.rejectedValue)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-gray-700 font-medium mb-1">Return reason</span>
              <select
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value as ReturnReason)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {RETURN_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {selected && (
            <div className="text-sm text-gray-600 flex flex-wrap gap-x-4 gap-y-1">
              <span>Received {formatDay(selected.grnDate)}</span>
              <span>PO {selected.purchaseOrderNumber || '—'}</span>
              <span>Warehouse {selected.warehouseName || '—'}</span>
            </div>
          )}

          {selected && (
            <DataGrid emptyText={null} className="rounded-lg overflow-hidden">
              <thead className="text-gray-600">
                <tr>
                  <th>Item</th>
                  <th className="text-right">Received</th>
                  <th className="text-right">Rejected (to return)</th>
                  <th className="text-right">Unit price</th>
                  <th>Inspection reason</th>
                </tr>
              </thead>
              <tbody>
                {(selected.lines ?? []).map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="font-medium">{l.itemCode}</div>
                      <div className="text-gray-500 text-xs">{l.itemName}</div>
                    </td>
                    <td className="text-right">
                      {l.receivedQuantity} {l.uom}
                    </td>
                    <td className="text-right font-medium text-red-700">
                      {l.rejectedQuantity} {l.uom}
                    </td>
                    <td className="text-right">{formatMoney(l.unitPrice)}</td>
                    <td>{l.rejectionReason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          )}

          <label className="text-sm block">
            <span className="block text-gray-700 font-medium mb-1">Description for the supplier *</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="What is wrong with the goods"
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </label>

          {saveError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> {saveError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Link href="/procurement/returns" className={buttonVariants({ variant: 'outline' })}>
              Cancel
            </Link>
            <Button
              onClick={create}
              disabled={saving || !selected || !reason.trim()}
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Create draft return
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function NewPurchaseReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="p-3 text-center text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin inline-block" />
        </div>
      }
    >
      <NewPurchaseReturn />
    </Suspense>
  )
}
