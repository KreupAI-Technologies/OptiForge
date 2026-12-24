'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { FinanceService } from '@/services/finance.service'
import { MasterDataService, MDProduct } from '@/services/master-data.service'
import { printCurrentView } from '@/lib/export'
import {
  Calculator,
  Package,
  TrendingUp,
  AlertCircle,
  Edit,
  Eye,
  CheckCircle,
  Clock,
  Layers,
} from 'lucide-react'
import { companyCurrency } from '@/lib/currency';

interface BreakdownItem {
  description: string
  quantity: number
  rate: number
  amount: number
  uom: string
}

interface StandardCost {
  id: string
  productCode: string
  productName: string
  category: string
  version: string
  effectiveDate: string
  expiryDate: string | null
  status: 'active' | 'draft' | 'expired' | 'superseded'
  materialCost: number
  laborCost: number
  overheadCost: number
  totalCost: number
  uom: string
  lastUpdated: string
  updatedBy: string
  materialItems: BreakdownItem[]
  laborItems: BreakdownItem[]
  overheadItems: BreakdownItem[]
}

interface CostBreakdown {
  category: string
  items: BreakdownItem[]
}

const mapBreakdown = (arr: any[]): BreakdownItem[] =>
  (Array.isArray(arr) ? arr : []).map((c: any) => ({
    description: c?.description ?? c?.name ?? c?.componentName ?? '',
    quantity: Number(c?.quantity ?? c?.qty ?? 0),
    rate: Number(c?.rate ?? c?.unitRate ?? c?.unitCost ?? 0),
    amount: Number(c?.amount ?? c?.cost ?? c?.totalCost ?? 0),
    uom: c?.uom ?? c?.unit ?? ''
  }))

const mapStandardCost = (r: any): StandardCost => {
  const materialCost = Number(r?.materialCost ?? 0)
  const laborCost = Number(r?.laborCost ?? 0)
  const overheadCost = Number(r?.overheadCost ?? 0)
  const otherCost = Number(r?.otherCost ?? 0)
  const totalCost = Number(r?.totalStandardCost ?? materialCost + laborCost + overheadCost + otherCost)
  return {
    id: String(r?.id ?? ''),
    productCode: r?.productCode ?? '',
    productName: r?.productName ?? '',
    category: r?.category ?? 'Finished Goods',
    version: r?.version ?? '',
    effectiveDate: r?.effectiveFromDate ?? r?.effectiveDate ?? '',
    expiryDate: r?.expiryDate ?? null,
    status: r?.isActive === false ? 'expired' : (r?.status ?? 'active'),
    materialCost,
    laborCost,
    overheadCost,
    totalCost,
    uom: r?.uom ?? 'Each',
    lastUpdated: r?.updatedAt ?? r?.effectiveFromDate ?? '',
    updatedBy: r?.updatedBy ?? '',
    materialItems: mapBreakdown(r?.materialComponents),
    laborItems: mapBreakdown(r?.laborComponents),
    overheadItems: mapBreakdown(r?.overheadComponents)
  }
}

export default function StandardCostingPage() {
  const [standardCosts, setStandardCosts] = useState<StandardCost[]>([])
  const [selectedCost, setSelectedCost] = useState<StandardCost | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadStandardCosts = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await FinanceService.getStandardCosts()
      const mapped = (Array.isArray(res) ? res : []).map(mapStandardCost)
      setStandardCosts(mapped)
      setSelectedCost((prev) =>
        prev ? mapped.find((c) => c.id === prev.id) ?? mapped[0] ?? null : mapped[0] ?? null
      )
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load standard costs')
      setStandardCosts([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadStandardCosts()
  }, [])

  const materialBreakdown: CostBreakdown = {
    category: 'Materials',
    items: selectedCost?.materialItems ?? []
  }

  const laborBreakdown: CostBreakdown = {
    category: 'Labor',
    items: selectedCost?.laborItems ?? []
  }

  const overheadBreakdown: CostBreakdown = {
    category: 'Overheads',
    items: selectedCost?.overheadItems ?? []
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0
    }).format(amount)
  }

  const emptyForm = { productId: '', effectiveFromDate: new Date().toISOString().slice(0, 10), effectiveToDate: '', materialCost: '', laborCost: '', overheadCost: '', otherCost: '', notes: '' }
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [products, setProducts] = useState<MDProduct[]>([])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const loadProducts = async () => {
    if (products.length) return
    try {
      setProducts(await MasterDataService.getProducts())
    } catch (e: any) {
      setFormError(e?.message ?? 'Failed to load products')
    }
  }

  const handleCreate = () => {
    setForm(emptyForm)
    setFormError(null)
    setFormMode('create')
    loadProducts()
  }

  const handleEdit = async (cost: StandardCost) => {
    setFormError(null)
    setFormMode('edit')
    loadProducts()
    try {
      const r = await FinanceService.getStandardCost(cost.id)
      setForm({
        productId: String(r.productId ?? ''),
        effectiveFromDate: String(r.effectiveFromDate ?? '').slice(0, 10),
        effectiveToDate: r.effectiveToDate ? String(r.effectiveToDate).slice(0, 10) : '',
        materialCost: String(Number(r.materialCost ?? 0)),
        laborCost: String(Number(r.laborCost ?? 0)),
        overheadCost: String(Number(r.overheadCost ?? 0)),
        otherCost: String(Number(r.otherCost ?? 0)),
        notes: r.notes ?? '',
      })
    } catch (e: any) {
      setFormError(e?.message ?? 'Failed to load standard cost')
    }
  }

  const handleSave = async () => {
    const product = products.find((p) => p.id === form.productId)
    if (!form.productId || !form.effectiveFromDate) {
      setFormError('Product and effective date are required')
      return
    }
    const payload: any = {
      productId: form.productId,
      effectiveFromDate: form.effectiveFromDate,
      effectiveToDate: form.effectiveToDate || null,
      materialCost: Number(form.materialCost) || 0,
      laborCost: Number(form.laborCost) || 0,
      overheadCost: Number(form.overheadCost) || 0,
      otherCost: Number(form.otherCost) || 0,
      notes: form.notes || null,
    }
    if (product) {
      payload.productName = product.name ?? product.productName ?? product.sku ?? product.id
      payload.productCode = product.sku ?? product.id.slice(0, 50)
    }
    setSaving(true)
    setFormError(null)
    try {
      if (formMode === 'edit' && selectedCost) await FinanceService.updateStandardCost(selectedCost.id, payload)
      else await FinanceService.createStandardCost(payload)
      setFormMode(null)
      await loadStandardCosts()
    } catch (e: any) {
      setFormError(e?.message ?? 'Failed to save standard cost')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await FinanceService.deleteStandardCost(id)
      await loadStandardCosts()
    } catch (e: any) {
      setError(e?.message ?? 'Failed to delete standard cost')
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'draft':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'expired':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'superseded':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const totalMaterial =
    (materialBreakdown.items ?? []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0) ||
    (selectedCost?.materialCost ?? 0)
  const totalLabor =
    (laborBreakdown.items ?? []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0) ||
    (selectedCost?.laborCost ?? 0)
  const totalOverhead =
    (overheadBreakdown.items ?? []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0) ||
    (selectedCost?.overheadCost ?? 0)
  const grandTotal = selectedCost?.totalCost ?? totalMaterial + totalLabor + totalOverhead

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Standard Costing</h1>
            <p className="text-gray-600 mt-1">Define and manage standard costs for products</p>
          </div>
          <Button onClick={handleCreate}>
            <Calculator />
            New Standard Cost
          </Button>
        </div>

        {loading && (
          <div className="text-sm text-gray-500">Loading standard costs...</div>
        )}
        {error && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Standards</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{standardCosts.filter(c => c.status === 'active').length}</p>
                <p className="text-xs text-gray-600 mt-1">Products</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Material Cost</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  {formatCurrency(
                    standardCosts.filter(c => c.status === 'active').length > 0
                      ? standardCosts.filter(c => c.status === 'active').reduce((sum, c) => sum + (Number(c.materialCost) || 0), 0) / standardCosts.filter(c => c.status === 'active').length
                      : 0
                  )}
                </p>
                <p className="text-xs text-gray-600 mt-1">Per unit</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Draft Standards</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{standardCosts.filter(c => c.status === 'draft').length}</p>
                <p className="text-xs text-gray-600 mt-1">Pending approval</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Expired</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{standardCosts.filter(c => c.status === 'expired').length}</p>
                <p className="text-xs text-gray-600 mt-1">Need update</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
          {/* Standard Costs List */}
          <div className="lg:col-span-1 bg-white rounded-lg border border-gray-200">
            <div className="p-3 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">Standard Costs</h2>
            </div>
            <div className="p-3 max-h-[600px] overflow-y-auto">
              <div className="space-y-2">
                {standardCosts.map((cost) => (
                  <div
                    key={cost.id}
                    onClick={() => setSelectedCost(cost)}
                    className={`p-3 rounded-lg border-2 cursor-pointer ${
                      selectedCost?.id === cost.id
                        ? 'border-purple-500 bg-purple-50'
                        : 'border-gray-200 hover:border-purple-300'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-semibold text-gray-900">{cost.productName}</p>
                        <p className="text-sm text-gray-600 mt-1">{cost.productCode}</p>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(cost.status)}`}>
                        {(cost.status ?? '').toUpperCase()}
                      </span>
                    </div>
                    <div className="text-sm space-y-1">
                      <div className="flex justify-between">
                        <span className="text-gray-600">Total Cost:</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(cost.totalCost)}</span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500">Version: {cost.version}</span>
                        <span className="text-gray-500">{cost.effectiveDate}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Cost Breakdown Details */}
          <div className="lg:col-span-2 space-y-2">
            {selectedCost && (
              <>
                {/* Header Card */}
                <div className="rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h2 className="text-base font-semibold">{selectedCost.productName}</h2>
                      <p className="text-gray-600 mt-1">{selectedCost.productCode} • Version {selectedCost.version}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" onClick={printCurrentView}>
                        <Eye />
                        <span>Print</span>
                      </Button>
                      <Button variant="ghost" onClick={() => handleEdit(selectedCost)}>
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button variant="ghost" onClick={() => { if (window.confirm(`Delete the standard cost for ${selectedCost.productName}?`)) handleDelete(selectedCost.id) }}>
                        <span>Delete</span>
                      </Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <p className="text-gray-600 text-sm">Material Cost</p>
                      <p className="text-xl font-semibold mt-1">{formatCurrency(selectedCost.materialCost)}</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-sm">Labor Cost</p>
                      <p className="text-xl font-semibold mt-1">{formatCurrency(selectedCost.laborCost)}</p>
                    </div>
                    <div>
                      <p className="text-gray-600 text-sm">Overhead Cost</p>
                      <p className="text-xl font-semibold mt-1">{formatCurrency(selectedCost.overheadCost)}</p>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-600">Total Standard Cost</span>
                      <span className="text-xl font-semibold">{formatCurrency(selectedCost.totalCost)}</span>
                    </div>
                  </div>
                </div>

                {/* Detailed Breakdown */}
                <div className="bg-white rounded-lg border border-gray-200">
                  <div className="p-3 border-b border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-900">Cost Breakdown</h3>
                  </div>
                  <div className="p-3 space-y-2">
                    {/* Material Breakdown */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-gray-900 flex items-center gap-2">
                          <Package className="h-4 w-4 text-green-600" />
                          Materials
                        </h4>
                        <span className="font-semibold text-green-600">{formatCurrency(totalMaterial)}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <DataGrid>
                          <thead>
                            <tr>
                              <th>Description</th>
                              <th className="text-right">Qty</th>
                              <th className="text-right">Rate</th>
                              <th className="text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(materialBreakdown.items ?? []).map((item, index) => (
                              <tr key={index}>
                                <td className="text-gray-900">{item.description}</td>
                                <td className="text-right text-gray-600">{item.quantity} {item.uom}</td>
                                <td className="text-right text-gray-600">{formatCurrency(item.rate)}</td>
                                <td className="text-right font-medium text-gray-900">{formatCurrency(item.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </DataGrid>
                      </div>
                    </div>

                    {/* Labor Breakdown */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-gray-900 flex items-center gap-2">
                          <Layers className="h-4 w-4 text-blue-600" />
                          Labor
                        </h4>
                        <span className="font-semibold text-blue-600">{formatCurrency(totalLabor)}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <DataGrid>
                          <thead>
                            <tr>
                              <th>Description</th>
                              <th className="text-right">Hours</th>
                              <th className="text-right">Rate</th>
                              <th className="text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(laborBreakdown.items ?? []).map((item, index) => (
                              <tr key={index}>
                                <td className="text-gray-900">{item.description}</td>
                                <td className="text-right text-gray-600">{item.quantity} {item.uom}</td>
                                <td className="text-right text-gray-600">{formatCurrency(item.rate)}</td>
                                <td className="text-right font-medium text-gray-900">{formatCurrency(item.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </DataGrid>
                      </div>
                    </div>

                    {/* Overhead Breakdown */}
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-gray-900 flex items-center gap-2">
                          <TrendingUp className="h-4 w-4 text-purple-600" />
                          Overheads
                        </h4>
                        <span className="font-semibold text-purple-600">{formatCurrency(totalOverhead)}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <DataGrid>
                          <thead>
                            <tr>
                              <th>Description</th>
                              <th className="text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(overheadBreakdown.items ?? []).map((item, index) => (
                              <tr key={index}>
                                <td className="text-gray-900">{item.description}</td>
                                <td className="text-right font-medium text-gray-900">{formatCurrency(item.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </DataGrid>
                      </div>
                    </div>

                    {/* Grand Total */}
                    <div className="pt-3 border-t-2 border-gray-300">
                      <div className="flex items-center justify-between">
                        <span className="text-base font-semibold text-gray-900">Total Standard Cost</span>
                        <span className="text-xl font-semibold text-gray-900">{formatCurrency(grandTotal)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {formMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setFormMode(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">{formMode === 'edit' ? 'Edit standard cost' : 'New standard cost'}</h2>
            {formError && <div className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
            <label className="block text-sm text-gray-700 mb-2">Product
              <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} className="h-8 mt-1 block w-full rounded border border-gray-300 px-2 text-sm">
                <option value="">Select a product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.sku ? `${p.sku} – ` : ''}{p.name ?? p.productName ?? p.id}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm text-gray-700 mb-2">Effective from
                <input type="date" value={form.effectiveFromDate} onChange={(e) => setForm({ ...form, effectiveFromDate: e.target.value })} className="h-8 mt-1 block w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm text-gray-700 mb-2">Effective to (optional)
                <input type="date" value={form.effectiveToDate} onChange={(e) => setForm({ ...form, effectiveToDate: e.target.value })} className="h-8 mt-1 block w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              {([
                ['materialCost', 'Material per unit'],
                ['laborCost', 'Labour per unit'],
                ['overheadCost', 'Overhead per unit'],
                ['otherCost', 'Other per unit'],
              ] as const).map(([key, label]) => (
                <label key={key} className="block text-sm text-gray-700 mb-2">{label}
                  <input type="number" min="0" step="0.01" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="h-8 mt-1 block w-full rounded border border-gray-300 px-2 text-sm" />
                </label>
              ))}
            </div>
            <p className="text-sm text-gray-600">Total standard cost: <span className="font-semibold">{formatCurrency(['materialCost', 'laborCost', 'overheadCost', 'otherCost'].reduce((sum, k) => sum + (Number((form as any)[k]) || 0), 0))}</span></p>
            <label className="block text-sm text-gray-700 mt-2">Notes
              <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} className="py-1.5 mt-1 block w-full rounded border border-gray-300 px-2 text-sm" />
            </label>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFormMode(null)}>Cancel</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
