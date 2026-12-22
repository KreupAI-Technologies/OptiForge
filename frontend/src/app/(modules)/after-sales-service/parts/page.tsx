'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import {
  Package,
  Search,
  ShoppingCart,
  AlertCircle,
  Info,
  ArrowRight,
  Plus,
  Minus,
  Trash2,
  ClipboardList,
  Link2,
} from 'lucide-react'
import { ModalWrapper } from '@/components/ui/ModalWrapper'
import { useToast } from '@/hooks/use-toast'
import {
  AfterSalesPartsService,
  CatalogPart,
  InventoryItemOption,
  WarehouseOption,
} from '@/services/after-sales-parts.service'
import { apiErrorMessage } from '@/services/after-sales-knowledge.service'

interface SparePart {
  id: string
  name: string
  partNumber: string
  category: string
  price: number
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Not Linked'
  /** Inventory on-hand of the linked item; null when the part is not linked to an item. */
  stockLevel: number | null
  itemId: string | null
  itemCode: string | null
  itemName: string | null
  compatibility: string[]
  leadTime: string
  image: string
}

function mapPart(p: CatalogPart): SparePart {
  const linked = !!p.itemId && p.stockLevel !== null && p.stockLevel !== undefined
  const stockLevel = linked ? Number(p.stockLevel) : null
  const leadDays = Number(p.leadTimeDays ?? 0)
  return {
    id: p.id,
    name: p.name,
    partNumber: p.partNumber,
    category: p.category ?? '',
    price: Number(p.price ?? 0),
    stockStatus:
      stockLevel === null ? 'Not Linked' : stockLevel <= 0 ? 'Out of Stock' : stockLevel < 10 ? 'Low Stock' : 'In Stock',
    stockLevel,
    itemId: p.itemId ?? null,
    itemCode: p.itemCode ?? null,
    itemName: p.itemName ?? null,
    compatibility: Array.isArray(p.compatibility) ? p.compatibility : [],
    leadTime: leadDays > 0 ? `${leadDays} days` : 'N/A',
    image: p.imageUrl ?? '',
  }
}

const inr = (v: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v)

type Priority = 'low' | 'medium' | 'high' | 'urgent'

export default function SparePartsCatalog() {
  const { toast } = useToast()
  const [searchQuery, setSearchQuery] = useState('')
  const [parts, setParts] = useState<SparePart[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Requisition cart: partId -> quantity
  const [cart, setCart] = useState<Record<string, number>>({})
  const [cartOpen, setCartOpen] = useState(false)
  const [jobRef, setJobRef] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [requiredDate, setRequiredDate] = useState('')
  const [justification, setJustification] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([])
  const [warehouseId, setWarehouseId] = useState('')

  // Link a part to the inventory item it is stocked as
  const [linking, setLinking] = useState<SparePart | null>(null)
  const [itemSearch, setItemSearch] = useState('')
  const [itemOptions, setItemOptions] = useState<InventoryItemOption[]>([])
  const [itemsLoading, setItemsLoading] = useState(false)
  const [itemsError, setItemsError] = useState<string | null>(null)
  const [pickedItemId, setPickedItemId] = useState('')
  const [savingLink, setSavingLink] = useState(false)

  useEffect(() => {
    if (!linking) return
    let cancelled = false
    const t = setTimeout(async () => {
      setItemsLoading(true)
      setItemsError(null)
      try {
        const rows = await AfterSalesPartsService.searchItems(itemSearch.trim())
        if (!cancelled) setItemOptions(rows)
      } catch (err) {
        if (!cancelled) setItemsError(apiErrorMessage(err, 'Could not load inventory items'))
      } finally {
        if (!cancelled) setItemsLoading(false)
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [linking, itemSearch])

  const openLink = (part: SparePart) => {
    setLinking(part)
    setItemSearch(part.itemCode ?? part.partNumber)
    setPickedItemId(part.itemId ?? '')
    setItemOptions([])
  }

  const saveLink = async (itemId: string | null) => {
    if (!linking) return
    setSavingLink(true)
    try {
      const updated = mapPart(await AfterSalesPartsService.linkItem(linking.id, itemId))
      setParts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      toast({
        title: itemId ? `${linking.name} linked to ${updated.itemCode}` : `${linking.name} unlinked from inventory`,
      })
      setLinking(null)
    } catch (err) {
      toast({ title: 'Could not link the part', description: apiErrorMessage(err), variant: 'destructive' })
    } finally {
      setSavingLink(false)
    }
  }

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      setParts((await AfterSalesPartsService.catalog()).map(mapPart))
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Failed to load spare parts'))
      setParts([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    AfterSalesPartsService.warehouses()
      .then(setWarehouses)
      .catch(() => setWarehouses([]))
  }, [])

  const addToCart = (part: SparePart) => {
    setCart((prev) => ({ ...prev, [part.id]: (prev[part.id] ?? 0) + 1 }))
    toast({ title: `${part.name} added to the requisition` })
  }

  const setQty = (id: string, qty: number) =>
    setCart((prev) => {
      const next = { ...prev }
      if (qty <= 0) delete next[id]
      else next[id] = qty
      return next
    })

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => ({ part: parts.find((p) => p.id === id), qty }))
        .filter((l): l is { part: SparePart; qty: number } => !!l.part),
    [cart, parts],
  )
  const cartCount = cartLines.reduce((a, l) => a + (Number(l.qty) || 0), 0)
  const cartTotal = cartLines.reduce((a, l) => a + l.qty * l.part.price, 0)

  const openBulk = () => {
    setSubmitError(null)
    setCartOpen(true)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!cartLines.length) {
      setSubmitError('Add at least one part.')
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const row = await AfterSalesPartsService.raise({
        items: cartLines.map((l) => ({ partId: l.part.id, quantity: l.qty })),
        priority,
        serviceRequestId: jobRef.trim() || undefined,
        customerName: customerName.trim() || undefined,
        requiredDate: requiredDate || undefined,
        justification: justification.trim() || undefined,
        warehouseId: warehouseId || undefined,
      })
      toast({ title: `Requisition ${row.requisitionNumber ?? row.reference} raised`, description: 'It is waiting for approval.' })
      setCart({})
      setJobRef('')
      setCustomerName('')
      setJustification('')
      setRequiredDate('')
      setCartOpen(false)
    } catch (err) {
      setSubmitError(apiErrorMessage(err, 'Could not raise the requisition'))
    } finally {
      setSubmitting(false)
    }
  }

  const filteredParts = parts.filter(
    (p) =>
      (p.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.partNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()),
  )

  return (
    <div className="w-full min-h-screen bg-slate-50 px-6 py-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading spare parts…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              {loadError}
            </span>
            <button onClick={load} className="font-medium underline">
              Retry
            </button>
          </div>
        )}
        {!isLoading && !loadError && parts.length === 0 && (
          <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            No spare parts in the catalog yet.
          </div>
        )}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Package className="h-8 w-8 text-rose-600" />
              Spare Parts Catalog
            </h1>
            <p className="text-gray-600 mt-2">Genuine parts with requisitioning and compatibility tracking</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="text"
                placeholder="Part name or number..."
                className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none shadow-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <button
              onClick={openBulk}
              aria-label="Open requisition"
              className="relative p-3 bg-white border border-gray-200 rounded-xl shadow-sm hover:bg-gray-50 transition-colors"
            >
              <ShoppingCart className="h-6 w-6 text-gray-600" />
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-rose-600 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full font-bold">
                  {cartCount}
                </span>
              )}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredParts.map((part) => (
            <div key={part.id} className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-xl transition-all flex flex-col group">
              <div className="relative h-48 overflow-hidden bg-gray-100 flex items-center justify-center">
                {part.image ? (
                  <img
                    src={part.image}
                    alt={part.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                ) : (
                  <Package className="h-16 w-16 text-gray-300" />
                )}
                <div className="absolute top-3 left-3">
                  <span
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase ${
                      part.stockStatus === 'In Stock'
                        ? 'bg-green-500 text-white'
                        : part.stockStatus === 'Low Stock'
                          ? 'bg-amber-500 text-white'
                          : part.stockStatus === 'Not Linked'
                            ? 'bg-slate-700 text-white'
                            : 'bg-gray-500 text-white'
                    }`}
                  >
                    {part.stockLevel === null ? 'Not linked to inventory' : `${part.stockStatus} (${part.stockLevel})`}
                  </span>
                </div>
              </div>
              <div className="p-5 flex-1 space-y-3">
                <div className="space-y-1">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{part.category}</p>
                  <h3 className="text-lg font-bold text-gray-900 group-hover:text-rose-600 transition-colors leading-tight">
                    {part.name}
                  </h3>
                  <p className="text-xs text-gray-500 font-medium">Part #: {part.partNumber}</p>
                  <button
                    type="button"
                    onClick={() => openLink(part)}
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                  >
                    <Link2 className="h-3 w-3" />
                    {part.itemCode ? `Inventory item: ${part.itemCode}` : 'Link to an inventory item'}
                  </button>
                </div>

                {(part.compatibility ?? []).length > 0 && (
                  <div className="flex items-center gap-1 text-[11px] text-gray-600 bg-gray-50 p-2 rounded-lg">
                    <Info className="h-3 w-3 text-blue-500" />
                    <span>Compatible with: {(part.compatibility ?? []).join(', ')}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-gray-50">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-2xl font-black text-gray-900">{inr(part.price)}</span>
                    <span className="text-[10px] text-gray-500 flex items-center gap-1 bg-blue-50 px-2 py-1 rounded">
                      <ArrowRight className="h-3 w-3" />
                      {part.leadTime} Lead
                    </span>
                  </div>
                  <button
                    onClick={() => addToCart(part)}
                    className="w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-all shadow-md bg-rose-600 text-white hover:bg-rose-700 active:scale-95"
                  >
                    <Plus className="h-5 w-5" />
                    {cart[part.id] ? `In requisition (${cart[part.id]})` : 'Add to Requisition'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-slate-900 rounded-3xl p-10 text-white overflow-hidden relative shadow-2xl">
          <div className="relative z-10 max-w-2xl space-y-6">
            <h2 className="text-4xl font-black leading-tight">Consolidated Parts Management</h2>
            <p className="text-slate-400 text-lg">
              Raise requisitions, approve and issue them from stock, and track what each job consumed.
            </p>
            <div className="flex gap-4">
              <Link
                href="/after-sales-service/parts/consumption"
                className="px-8 py-4 bg-rose-600 rounded-2xl font-bold hover:bg-rose-700 transition-colors shadow-lg shadow-rose-600/20"
              >
                View Consumption Analytics
              </Link>
              <button
                onClick={openBulk}
                className="px-8 py-4 bg-slate-800 rounded-2xl font-bold hover:bg-slate-700 transition-colors border border-slate-700"
              >
                Bulk Requisition
              </button>
              <Link
                href="/after-sales-service/parts/requisition"
                className="px-8 py-4 bg-slate-800 rounded-2xl font-bold hover:bg-slate-700 transition-colors border border-slate-700 flex items-center gap-2"
              >
                <ClipboardList className="h-5 w-5" />
                Requisitions
              </Link>
            </div>
          </div>
          <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1/3 h-full opacity-10 pointer-events-none">
            <Package className="w-full h-full" />
          </div>
        </div>
      </div>

      <ModalWrapper isOpen={cartOpen} onClose={() => !submitting && setCartOpen(false)} title="Parts Requisition" size="xl">
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            {cartLines.length === 0 && <p className="text-sm text-gray-500">No parts yet. Add parts below or from the catalog.</p>}
            {cartLines.map(({ part, qty }) => (
              <div key={part.id} className="flex items-center justify-between gap-3 border border-gray-200 rounded-lg px-3 py-2">
                <div className="flex-1">
                  <p className="font-medium text-gray-900">{part.name}</p>
                  <p className="text-xs text-gray-500">
                    {part.partNumber} · {inr(part.price)} each ·{' '}
                    {part.stockLevel === null ? (
                      <span className="text-amber-700">not linked to an inventory item, cannot be issued</span>
                    ) : (
                      `${part.stockLevel} in stock`
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setQty(part.id, qty - 1)} className="p-1 rounded border" aria-label="Less">
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    value={qty}
                    onChange={(e) => setQty(part.id, Math.max(0, parseInt(e.target.value, 10) || 0))}
                    className="w-16 px-2 py-1 border rounded text-center"
                  />
                  <button type="button" onClick={() => setQty(part.id, qty + 1)} className="p-1 rounded border" aria-label="More">
                    <Plus className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => setQty(part.id, 0)} className="p-1 text-red-600" aria-label="Remove">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <span className="w-24 text-right font-semibold">{inr(qty * part.price)}</span>
              </div>
            ))}
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Add a part</label>
              <select
                value=""
                onChange={(e) => {
                  const p = parts.find((x) => x.id === e.target.value)
                  if (p) setQty(p.id, (cart[p.id] ?? 0) + 1)
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
              >
                <option value="">Choose a part…</option>
                {parts
                  .filter((p) => !cart[p.id])
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.partNumber} — {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <p className="text-right font-bold text-gray-900">Estimated total: {inr(cartTotal)}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Service request / job</label>
              <input value={jobRef} onChange={(e) => setJobRef(e.target.value)} maxLength={100} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Customer</label>
              <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} maxLength={200} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Issue from warehouse</label>
              <select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white">
                <option value="">Company default (main store)</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.warehouseCode} — {w.warehouseName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Required by</label>
              <input type="date" value={requiredDate} onChange={(e) => setRequiredDate(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1 block">Justification</label>
            <textarea value={justification} onChange={(e) => setJustification(e.target.value)} rows={2} maxLength={1000} className="w-full px-3 py-2 border border-gray-300 rounded-lg" />
          </div>
          {submitError && <p className="text-sm text-red-600">{submitError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCartOpen(false)} disabled={submitting} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
              Close
            </button>
            <button type="submit" disabled={submitting || !cartLines.length} className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60">
              {submitting ? 'Raising…' : 'Raise Requisition'}
            </button>
          </div>
        </form>
      </ModalWrapper>

      <ModalWrapper isOpen={!!linking} onClose={() => !savingLink && setLinking(null)} title="Link to inventory item" size="lg">
        {linking && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              {linking.partNumber} — {linking.name} is issued from inventory as the item picked here. Its stock is the
              item&apos;s on-hand quantity.
            </p>
            <input
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Search items by code or name…"
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
            {itemsLoading && <p className="text-sm text-gray-500">Searching items…</p>}
            {itemsError && <p className="text-sm text-red-600">{itemsError}</p>}
            {!itemsLoading && !itemsError && itemOptions.length === 0 && (
              <p className="text-sm text-gray-500">No items match. Create the item in the item master first.</p>
            )}
            <div className="max-h-64 overflow-y-auto divide-y border border-gray-200 rounded-lg">
              {itemOptions.map((i) => (
                <label key={i.id} className="flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50">
                  <input type="radio" name="item" checked={pickedItemId === i.id} onChange={() => setPickedItemId(i.id)} />
                  <span className="font-medium text-gray-900">{i.itemCode}</span>
                  <span className="text-sm text-gray-600">{i.itemName}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-between gap-2">
              <button
                type="button"
                onClick={() => saveLink(null)}
                disabled={savingLink || !linking.itemId}
                className="px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50"
              >
                Unlink
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setLinking(null)} disabled={savingLink} className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => saveLink(pickedItemId)}
                  disabled={savingLink || !pickedItemId}
                  className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60"
                >
                  {savingLink ? 'Saving…' : 'Link item'}
                </button>
              </div>
            </div>
          </div>
        )}
      </ModalWrapper>
    </div>
  )
}
