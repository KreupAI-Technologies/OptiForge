'use client'

import { useEffect, useState } from 'react'
import { Loader2, ShoppingBag, X } from 'lucide-react'
import apiClient from '@/lib/api-client'
import {
  apiErrorMessage,
  purchaseRequisitionService,
} from '@/services/purchase-requisition.service'

interface VendorOption {
  id: string
  name: string
  code?: string
}

/** Vendors from the procurement vendor master, whatever list shape it returns. */
async function loadVendors(): Promise<VendorOption[]> {
  const { data } = await apiClient.get('/procurement/vendors')
  const rows: Record<string, unknown>[] = Array.isArray(data) ? data : (data?.data ?? [])
  return rows
    .map((v) => ({
      id: String(v.id ?? ''),
      name: String(v.vendorName ?? v.name ?? v.companyName ?? v.vendorCode ?? v.id ?? ''),
      code: (v.vendorCode ?? v.code) as string | undefined,
    }))
    .filter((v) => v.id)
}

interface Props {
  requisitionId: string
  prNumber?: string
  onClose: () => void
  /** Called with the new draft PO once it is created. */
  onConverted: (po: { poId: string; poNumber: string }) => void
}

/**
 * Raise a draft purchase order from an approved requisition: the buyer picks
 * the vendor and delivery details; the PO lines are the requisition lines.
 */
export default function ConvertRequisitionToPoModal({ requisitionId, prNumber, onClose, onConverted }: Props) {
  const [vendors, setVendors] = useState<VendorOption[]>([])
  const [loadingVendors, setLoadingVendors] = useState(true)
  const [vendorId, setVendorId] = useState('')
  const [deliveryAddress, setDeliveryAddress] = useState('')
  const [deliveryDate, setDeliveryDate] = useState('')
  const [taxRate, setTaxRate] = useState('18')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    loadVendors()
      .then((v) => !cancelled && setVendors(v))
      .catch((err) => !cancelled && setError(apiErrorMessage(err, 'Could not load vendors')))
      .finally(() => !cancelled && setLoadingVendors(false))
    return () => {
      cancelled = true
    }
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const vendor = vendors.find((v) => v.id === vendorId)
    if (!vendor) {
      setError('Choose a vendor')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await purchaseRequisitionService.convertToPO(requisitionId, {
        vendorId: vendor.id,
        vendorName: vendor.name,
        deliveryAddress: deliveryAddress || undefined,
        deliveryDate: deliveryDate || undefined,
        taxRate: taxRate === '' ? undefined : Number(taxRate),
        notes: notes || undefined,
      })
      onConverted({ poId: res.poId, poNumber: res.poNumber })
    } catch (err) {
      setError(apiErrorMessage(err, 'Could not create the purchase order'))
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="w-full max-w-lg rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-900">
            <ShoppingBag className="h-5 w-5 text-blue-600" />
            Create PO{prNumber ? ` from ${prNumber}` : ''}
          </h2>
          <button type="button" onClick={onClose} className="text-gray-500 hover:text-gray-700" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 px-4 py-3">
          {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">Vendor *</span>
            {loadingVendors ? (
              <span className="flex items-center gap-2 text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading vendors...
              </span>
            ) : (
              <select
                value={vendorId}
                onChange={(e) => setVendorId(e.target.value)}
                required
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              >
                <option value="">Select a vendor</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.code ? ` (${v.code})` : ''}
                  </option>
                ))}
              </select>
            )}
            {!loadingVendors && vendors.length === 0 && (
              <span className="mt-1 block text-xs text-gray-500">No vendors yet. Add one under Procurement, Vendors.</span>
            )}
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">Delivery address</span>
            <input
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              placeholder="Main warehouse"
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Delivery date</span>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Tax rate %</span>
              <input
                type="number"
                min={0}
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">Notes</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <p className="text-xs text-gray-500">
            The PO is created as a draft with the requisition&apos;s lines and estimated prices. Review it, then submit it for approval.
          </p>
        </div>
        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || loadingVendors}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Create draft PO
          </button>
        </div>
      </form>
    </div>
  )
}
