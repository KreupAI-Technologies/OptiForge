'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useRef, useState } from 'react'
import { AttachmentsService } from '@/services/attachments.service'
import { priceChangesFromRows } from './price-change-import'
import {
  X,
  Plus,
  Trash2,
  Save,
  Tag,
  GitBranch,
  Upload,
  Download,
  CheckCircle,
  ArrowRight,
} from 'lucide-react'
import type {
  PricingVersion,
  VersionStatus,
  ChangeType,
  PriceChange
} from './PricingVersionControl'
import { currencySign } from '@/lib/currency';

interface CreateVersionModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (version: Partial<PricingVersion>) => void
}

interface ViewVersionModalProps {
  isOpen: boolean
  onClose: () => void
  version: PricingVersion | null
}

interface CompareVersionsModalProps {
  isOpen: boolean
  onClose: () => void
  version1: PricingVersion | null
  version2: PricingVersion | null
}

export const CreateVersionModal: React.FC<CreateVersionModalProps> = ({ isOpen, onClose, onSave }) => {
  const [formData, setFormData] = useState({
    version: '',
    name: '',
    description: '',
    changeType: 'price_increase' as ChangeType,
    status: 'draft' as VersionStatus,
    scheduledFor: '',
    notes: ''
  })

  const [priceChanges, setPriceChanges] = useState<PriceChange[]>([
    {
      productId: '',
      productName: '',
      oldPrice: 0,
      newPrice: 0,
      changePercent: 0,
      reason: ''
    }
  ])

  const changeTypes: { value: ChangeType; label: string }[] = [
    { value: 'price_increase', label: 'Price Increase' },
    { value: 'price_decrease', label: 'Price Decrease' },
    { value: 'new_product', label: 'New Products' },
    { value: 'discontinued', label: 'Discontinued Products' },
    { value: 'restructure', label: 'Price Restructure' }
  ]

  const handleAddPriceChange = () => {
    setPriceChanges([
      ...priceChanges,
      {
        productId: '',
        productName: '',
        oldPrice: 0,
        newPrice: 0,
        changePercent: 0,
        reason: ''
      }
    ])
  }

  const handleRemovePriceChange = (index: number) => {
    if (priceChanges.length > 1) {
      setPriceChanges(priceChanges.filter((_, i) => i !== index))
    }
  }

  const handlePriceChangeUpdate = (index: number, field: keyof PriceChange, value: any) => {
    setPriceChanges(priceChanges.map((change, i) => {
      if (i === index) {
        const updated = { ...change, [field]: value }

        // Auto-calculate change percent
        if (field === 'oldPrice' || field === 'newPrice') {
          const oldPrice = field === 'oldPrice' ? parseFloat(value) : change.oldPrice
          const newPrice = field === 'newPrice' ? parseFloat(value) : change.newPrice
          if (oldPrice > 0) {
            updated.changePercent = ((newPrice - oldPrice) / oldPrice) * 100
          }
        }

        return updated
      }
      return change
    }))
  }

  const [importNote, setImportNote] = useState<string | null>(null)
  const importInput = useRef<HTMLInputElement>(null)

  const handleImportPrices = async (file: File | undefined) => {
    if (!file) return
    setImportNote('Reading file…')
    try {
      const { rows } = await AttachmentsService.parseSpreadsheet(file)
      const { changes, skipped } = priceChangesFromRows(rows as Record<string, unknown>[])
      if (!changes.length) {
        setImportNote('No price changes found. Use columns Product Code, Product Name, Old Price, New Price, Reason.')
        return
      }
      setPriceChanges(changes)
      setImportNote(`${changes.length} price changes imported${skipped ? `, ${skipped} rows skipped (missing code, name or new price)` : ''}.`)
    } catch (e) {
      setImportNote(e instanceof Error ? e.message : 'Could not read the file')
    } finally {
      if (importInput.current) importInput.current.value = ''
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const validChanges = priceChanges.filter(c => c.productName && c.productId)
    const avgChange = validChanges.length > 0
      ? validChanges.reduce((sum, c) => sum + (Number(c.changePercent) || 0), 0) / (validChanges.length || 1)
      : 0

    const newVersion: Partial<PricingVersion> = {
      ...formData,
      changes: validChanges,
      totalItems: validChanges.length,
      avgPriceChange: avgChange,
    }

    onSave(newVersion)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Tag className="h-5 w-5" />
            <div>
              <h2 className="text-base font-semibold">Create New Pricing Version</h2>
              <p className="text-sm opacity-90">Define version details and price changes</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-2">
          {/* Basic Info */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900 border-b pb-2">Version Information</h3>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Version Number *</label>
                <input
                  type="text"
                  required
                  value={formData.version}
                  onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g., v2.5 or 2025-Q1"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Version Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g., Q1 2025 Price Adjustment"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={2}
                placeholder="Brief description of the changes..."
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Change Type *</label>
                <select
                  value={formData.changeType}
                  onChange={(e) => setFormData({ ...formData, changeType: e.target.value as ChangeType })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {changeTypes.map(type => (
                    <option key={type.value} value={type.value}>{type.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status *</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as VersionStatus })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="scheduled">Scheduled</option>
                  <option value="active">Active</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Schedule For</label>
                <input
                  type="datetime-local"
                  value={formData.scheduledFor}
                  onChange={(e) => setFormData({ ...formData, scheduledFor: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={2}
                placeholder="Additional notes or approval requirements..."
              />
            </div>
          </div>

          {/* Price Changes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between border-b pb-2">
              <h3 className="text-sm font-semibold text-gray-900">Price Changes</h3>
              <div className="flex gap-2">
                <input
                  ref={importInput}
                  type="file"
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => handleImportPrices(e.target.files?.[0])}
                />
                <Button
                  size="sm"
                  type="button"
                  onClick={() => importInput.current?.click()}
                  title="Columns: Product Code, Product Name, Old Price, New Price, Reason"
                >
                  <Upload />
                  Import .csv / .xlsx
                </Button>
                <Button
                  size="sm"
                  type="button"
                  onClick={handleAddPriceChange}
                >
                  <Plus />
                  Add Price Change
                </Button>
              </div>
            </div>
            {importNote && <p className="text-sm text-gray-600">{importNote}</p>}

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {priceChanges.map((change, index) => (
                <div key={index} className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                  <div className="grid grid-cols-12 gap-3">
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Product ID</label>
                      <input
                        type="text"
                        value={change.productId}
                        onChange={(e) => handlePriceChangeUpdate(index, 'productId', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="PROD-001"
                      />
                    </div>

                    <div className="col-span-3">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Product Name</label>
                      <input
                        type="text"
                        value={change.productName}
                        onChange={(e) => handlePriceChangeUpdate(index, 'productName', e.target.value)}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        placeholder="Product name"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Old Price ({currencySign()})</label>
                      <input
                        type="number"
                        value={change.oldPrice}
                        onChange={(e) => handlePriceChangeUpdate(index, 'oldPrice', parseFloat(e.target.value))}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        step="0.01"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-gray-600 mb-1">New Price ({currencySign()})</label>
                      <input
                        type="number"
                        value={change.newPrice}
                        onChange={(e) => handlePriceChangeUpdate(index, 'newPrice', parseFloat(e.target.value))}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        step="0.01"
                      />
                    </div>

                    <div className="col-span-1">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Change %</label>
                      <div className={`px-3 py-2 rounded-lg text-sm font-semibold text-center ${
                        change.changePercent > 0 ? 'bg-red-100 text-red-700' :
                        change.changePercent < 0 ? 'bg-green-100 text-green-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {change.changePercent > 0 ? '+' : ''}{Number(change.changePercent ?? 0).toFixed(1)}%
                      </div>
                    </div>

                    <div className="col-span-1 flex items-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        onClick={() => handleRemovePriceChange(index)}
                        disabled={priceChanges.length === 1}
                        className="text-red-700 w-full"
                      >
                        <Trash2 />
                      </Button>
                    </div>

                    {change.reason && (
                      <div className="col-span-12">
                        <label className="block text-xs font-medium text-gray-600 mb-1">Reason</label>
                        <input
                          type="text"
                          value={change.reason}
                          onChange={(e) => handlePriceChangeUpdate(index, 'reason', e.target.value)}
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Reason for price change..."
                        />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h4 className="text-sm font-semibold text-blue-900 mb-2">Version Summary</h4>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <span className="text-blue-700">Total Changes:</span>
                <span className="font-semibold text-blue-900 ml-2">
                  {priceChanges.filter(c => c.productName).length}
                </span>
              </div>
              <div>
                <span className="text-blue-700">Avg Change:</span>
                <span className="font-semibold text-blue-900 ml-2">
                  {priceChanges.length > 0
                    ? (priceChanges.reduce((sum, c) => sum + (Number(c.changePercent) || 0), 0) / (priceChanges.length || 1)).toFixed(1)
                    : '0.0'}%
                </span>
              </div>
              <div>
                <span className="text-blue-700">Status:</span>
                <span className="font-semibold text-blue-900 ml-2 capitalize">{formData.status}</span>
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
            >
              <Save />
              Create Version
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export const ViewVersionModal: React.FC<ViewVersionModalProps> = ({ isOpen, onClose, version }) => {
  if (!isOpen || !version) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div>
            <h2 className="text-base font-semibold">{version.version} - {version.name}</h2>
            <p className="text-sm opacity-90 mt-1">{version.description}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3 space-y-2">
          {/* Version Metadata */}
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs text-gray-500 mb-1">Status</p>
              <p className="text-base font-semibold text-gray-900 capitalize">{version.status}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs text-gray-500 mb-1">Change Type</p>
              <p className="text-base font-semibold text-gray-900">{(version.changeType ?? '').replace('_', ' ')}</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs text-gray-500 mb-1">Created By</p>
              <p className="text-base font-semibold text-gray-900">{version.createdBy}</p>
            </div>
          </div>

          {/* Summary Stats */}
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <h3 className="text-sm font-semibold text-gray-600 mb-2">Change Summary</h3>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-xs text-gray-600">Total Changes</p>
                <p className="text-xl font-semibold text-gray-900">{version.totalItems}</p>
              </div>
              <div>
                <p className="text-xs text-gray-600">Average Price Change</p>
                <p className={`text-xl font-semibold ${
                  version.avgPriceChange > 0 ? 'text-gray-600' :
                  version.avgPriceChange < 0 ? 'text-gray-600' :
                  'text-gray-900'
                }`}>
                  {version.avgPriceChange > 0 ? '+' : ''}{Number(version.avgPriceChange ?? 0).toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-600">Status</p>
                <p className="text-xl font-semibold text-gray-900 capitalize">{version.status}</p>
              </div>
            </div>
          </div>

          {/* Price Changes Table */}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Detailed Price Changes</h3>
            <div className="overflow-x-auto">
              <DataGrid>
                <thead>
                  <tr className="bg-gray-100">
                    <th>Product ID</th>
                    <th>Product Name</th>
                    <th className="text-right">Old Price</th>
                    <th className="text-center">→</th>
                    <th className="text-right">New Price</th>
                    <th className="text-right">Change</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {(version.changes ?? []).map((change, index) => (
                    <tr key={index}>
                      <td className="text-gray-900 font-mono">{change.productId}</td>
                      <td className="text-gray-900">{change.productName}</td>
                      <td className="text-gray-600 text-right">{currencySign()}{(change.oldPrice ?? 0).toLocaleString()}</td>
                      <td className="text-center">
                        <ArrowRight className="h-4 w-4 text-gray-400" />
                      </td>
                      <td className="text-gray-900 font-semibold text-right">
                        {currencySign()}{(change.newPrice ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right">
                        <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                          change.changePercent > 0 ? 'bg-red-100 text-red-700' :
                          change.changePercent < 0 ? 'bg-green-100 text-green-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {change.changePercent > 0 ? '+' : ''}{Number(change.changePercent ?? 0).toFixed(1)}%
                        </span>
                      </td>
                      <td className="text-gray-600">{change.reason || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>

          {/* Approval Info */}
          {version.approvedBy && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-center gap-2 text-green-800">
                <CheckCircle className="h-4 w-4" />
                <span className="font-semibold">Approved by {version.approvedBy}</span>
                {version.approvedAt && (
                  <span className="text-sm">on {dateTimeText(version.approvedAt)}</span>
                )}
              </div>
            </div>
          )}

          {/* Notes */}
          {version.notes && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
              <p className="text-sm font-semibold text-yellow-900 mb-1">Notes:</p>
              <p className="text-sm text-yellow-800">{version.notes}</p>
            </div>
          )}
        </div>

        <div className="p-3 border-t bg-gray-50 flex justify-between">
          <Button
            onClick={() => {/* Export functionality */}}
          >
            <Download />
            Export Version
          </Button>
          <Button
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

export const CompareVersionsModal: React.FC<CompareVersionsModalProps> = ({ isOpen, onClose, version1, version2 }) => {
  if (!isOpen || !version1 || !version2) return null

  // Find common products and differences
  const allProducts = new Map<string, { v1?: PriceChange; v2?: PriceChange }>()

  ;(version1.changes ?? []).forEach(change => {
    allProducts.set(change.productId, { v1: change })
  })

  ;(version2.changes ?? []).forEach(change => {
    const existing = allProducts.get(change.productId)
    if (existing) {
      existing.v2 = change
    } else {
      allProducts.set(change.productId, { v2: change })
    }
  })

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="h-5 w-5" />
            <div>
              <h2 className="text-base font-semibold">Compare Versions</h2>
              <p className="text-sm opacity-90">{version1.version} vs {version2.version}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3 space-y-2">
          {/* Version Headers */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <h3 className="text-sm font-semibold text-blue-900">{version1.version}</h3>
              <p className="text-sm text-blue-700 mb-2">{version1.name}</p>
              <div className="space-y-1 text-xs text-blue-600">
                <p>Status: <span className="font-semibold">{version1.status}</span></p>
                <p>Total Changes: <span className="font-semibold">{version1.totalItems}</span></p>
                <p>Avg Change: <span className="font-semibold">{Number(version1.avgPriceChange ?? 0).toFixed(1)}%</span></p>
              </div>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-lg p-3">
              <h3 className="text-sm font-semibold text-green-900">{version2.version}</h3>
              <p className="text-sm text-green-700 mb-2">{version2.name}</p>
              <div className="space-y-1 text-xs text-green-600">
                <p>Status: <span className="font-semibold">{version2.status}</span></p>
                <p>Total Changes: <span className="font-semibold">{version2.totalItems}</span></p>
                <p>Avg Change: <span className="font-semibold">{Number(version2.avgPriceChange ?? 0).toFixed(1)}%</span></p>
              </div>
            </div>
          </div>

          {/* Comparison Table */}
          <div>
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Price Comparison</h3>
            <div className="overflow-x-auto">
              <DataGrid>
                <thead>
                  <tr className="bg-gray-100">
                    <th>Product</th>
                    <th className="text-center text-blue-700" colSpan={2}>
                      {version1.version}
                    </th>
                    <th className="text-center text-green-700" colSpan={2}>
                      {version2.version}
                    </th>
                    <th className="text-center">Difference</th>
                  </tr>
                  <tr className="bg-gray-50">
                    <th></th>
                    <th className="text-blue-600">Old</th>
                    <th className="text-blue-600">New</th>
                    <th className="text-green-600">Old</th>
                    <th className="text-green-600">New</th>
                    <th>Δ</th>
                  </tr>
                </thead>
                <tbody>
                  {Array.from(allProducts.entries()).map(([productId, { v1, v2 }]) => {
                    const productName = v1?.productName || v2?.productName || 'Unknown'
                    const priceDiff = v2 && v1 ? v2.newPrice - v1.newPrice : 0

                    return (
                      <tr key={productId}>
                        <td>
                          <div className="font-semibold text-gray-900">{productName}</div>
                          <div className="text-xs text-gray-500 font-mono">{productId}</div>
                        </td>
                        <td className="text-right text-gray-600">
                          {v1 ? `${currencySign()}${(v1.oldPrice ?? 0).toLocaleString()}` : '-'}
                        </td>
                        <td className="text-right font-semibold text-gray-900">
                          {v1 ? `${currencySign()}${(v1.newPrice ?? 0).toLocaleString()}` : '-'}
                        </td>
                        <td className="text-right text-gray-600">
                          {v2 ? `${currencySign()}${(v2.oldPrice ?? 0).toLocaleString()}` : '-'}
                        </td>
                        <td className="text-right font-semibold text-gray-900">
                          {v2 ? `${currencySign()}${(v2.newPrice ?? 0).toLocaleString()}` : '-'}
                        </td>
                        <td className="text-center">
                          {priceDiff !== 0 && (
                            <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                              priceDiff > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                            }`}>
                              {priceDiff > 0 ? '+' : ''}{currencySign()}{Math.abs(priceDiff).toLocaleString()}
                            </span>
                          )}
                          {priceDiff === 0 && v1 && v2 && (
                            <span className="text-xs text-gray-500">Same</span>
                          )}
                          {(!v1 || !v2) && (
                            <span className="text-xs text-orange-600 font-semibold">
                              {!v1 ? 'New in v2' : 'Only in v1'}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </DataGrid>
            </div>
          </div>

          {/* Summary */}
          <div className="bg-purple-50 border border-purple-200 rounded-lg p-3">
            <h4 className="text-sm font-semibold text-purple-900 mb-2">Comparison Summary</h4>
            <div className="grid grid-cols-4 gap-2 text-sm">
              <div>
                <span className="text-purple-700">Common Products:</span>
                <span className="font-semibold text-purple-900 ml-2">
                  {Array.from(allProducts.values()).filter(p => p.v1 && p.v2).length}
                </span>
              </div>
              <div>
                <span className="text-purple-700">Only in {version1.version}:</span>
                <span className="font-semibold text-purple-900 ml-2">
                  {Array.from(allProducts.values()).filter(p => p.v1 && !p.v2).length}
                </span>
              </div>
              <div>
                <span className="text-purple-700">Only in {version2.version}:</span>
                <span className="font-semibold text-purple-900 ml-2">
                  {Array.from(allProducts.values()).filter(p => !p.v1 && p.v2).length}
                </span>
              </div>
              <div>
                <span className="text-purple-700">Total Products:</span>
                <span className="font-semibold text-purple-900 ml-2">{allProducts.size}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-3 border-t bg-gray-50">
          <Button
            variant="outline"
            onClick={onClose}
            className="w-full"
          >
            Close Comparison
          </Button>
        </div>
      </div>
    </div>
  )
}
