'use client'

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { Plus, Search, Filter, Percent, Tag, TrendingDown, Calendar, Package } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { salesConfigService } from '@/services/sales-config.service'
import RecordDialog, { Field } from '@/components/sales/RecordDialog'
import ViewDialog, { DetailRows } from '@/components/sales/ViewDialog'
import { compactMoney, currencySign } from '@/lib/currency';

const DISCOUNT_FIELDS: Field[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'code', label: 'Code' },
  { key: 'type', label: 'Type', type: 'select', required: true, options: [{ value: 'percentage', label: 'Percentage' }, { value: 'fixed', label: 'Fixed amount per line' }] },
  { key: 'value', label: 'Value', type: 'number', required: true, min: 0 },
  { key: 'minQuantity', label: 'Minimum quantity', type: 'number', required: true, min: 1, step: 1, help: 'Volume discounts apply from this line quantity' },
  { key: 'minOrderValue', label: 'Minimum line value', type: 'number', min: 0 },
  { key: 'maxDiscount', label: 'Maximum discount amount', type: 'number', min: 0 },
  { key: 'usageLimit', label: 'Usage limit', type: 'number', min: 0, step: 1 },
  { key: 'validFrom', label: 'Valid from', type: 'date' },
  { key: 'validTo', label: 'Valid to', type: 'date' },
  { key: 'category', label: 'Category' },
  { key: 'status', label: 'Status', type: 'select', required: true, options: ['active', 'scheduled', 'inactive', 'expired'].map((v) => ({ value: v, label: v })) },
  { key: 'applicableProducts', label: 'Product codes', type: 'list', wide: true, help: 'Leave empty for every product' },
]

interface Discount {
  id: string
  code: string
  name: string
  type: 'percentage' | 'fixed' | 'buyXgetY'
  category: string
  value: number
  minQuantity: number
  minOrderValue: number
  maxDiscount?: number
  applicableProducts: string[]
  validFrom: string
  validTo: string
  status: 'active' | 'scheduled' | 'expired' | 'inactive'
  usageCount: number
  usageLimit?: number
}

export default function DiscountsPage() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')

  const [discounts, setDiscounts] = useState<Discount[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialog, setDialog] = useState<{ row?: Discount } | null>(null)
  const [viewing, setViewing] = useState<Discount | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const rows = await salesConfigService.getDiscounts()
        const mapped: Discount[] = (rows || []).map((r) => ({
          id: r.id,
          code: r.code || '',
          name: r.name,
          type: (r.type as Discount['type']) || 'percentage',
          category: r.category || '',
          value: Number(r.value) || 0,
          minQuantity: Number(r.minQuantity) || 0,
          minOrderValue: Number(r.minOrderValue) || 0,
          maxDiscount: r.maxDiscount != null ? Number(r.maxDiscount) : undefined,
          applicableProducts: r.applicableProducts || [],
          validFrom: r.validFrom || '',
          validTo: r.validTo || '',
          status: (r.status as Discount['status']) || 'active',
          usageCount: Number(r.usageCount) || 0,
          usageLimit: r.usageLimit != null ? Number(r.usageLimit) : undefined,
        }))
        if (!cancelled) setDiscounts(mapped)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load discounts')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [reloadKey])

  const categories = ['all', 'Kitchen Sinks', 'Kitchen Faucets', 'Cookware', 'Kitchen Appliances', 'Kitchen Storage', 'Kitchen Ventilation', 'Countertops', 'Kitchen Accessories', 'All Kitchen Products']

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'scheduled':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'expired':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'inactive':
        return 'bg-red-100 text-red-700 border-red-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'percentage':
        return <Percent className="h-4 w-4" />
      case 'fixed':
        return <Tag className="h-4 w-4" />
      case 'buyXgetY':
        return <Package className="h-4 w-4" />
      default:
        return <TrendingDown className="h-4 w-4" />
    }
  }

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'percentage':
        return 'Percentage'
      case 'fixed':
        return 'Fixed Amount'
      case 'buyXgetY':
        return 'Buy X Get Y'
      default:
        return type
    }
  }

  const filteredDiscounts = discounts.filter(discount => {
    const matchesSearch = (discount.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (discount.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (discount.category ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesCategory = selectedCategory === 'all' || discount.category === selectedCategory
    return matchesSearch && matchesCategory
  })

  const stats = {
    activeDiscounts: discounts.filter(d => d.status === 'active').length,
    totalSavings: discounts.reduce((sum, d) => sum + (d.usageCount * (d.value * 1000)), 0),
    avgDiscountRate: discounts.filter(d => d.type === 'percentage').reduce((sum, d) => sum + (Number(d.value) || 0), 0) / (discounts.filter(d => d.type === 'percentage').length || 1),
    scheduledDiscounts: discounts.filter(d => d.status === 'scheduled').length
  }

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="flex items-center justify-end mb-2">
        <Button onClick={() => setDialog({})}>
          <Plus />
          Create Discount
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Discounts</p>
              <p className="text-xl font-semibold mt-1">{stats.activeDiscounts}</p>
              <p className="text-xs text-gray-600 mt-1">Currently running</p>
            </div>
            <TrendingDown className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Savings</p>
              <p className="text-xl font-semibold mt-1">{compactMoney(Number(stats.totalSavings) || 0)}</p>
              <p className="text-xs text-gray-600 mt-1">Customer savings</p>
            </div>
            <Tag className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Discount Rate</p>
              <p className="text-xl font-semibold mt-1">{Number(stats.avgDiscountRate ?? 0).toFixed(1)}%</p>
              <p className="text-xs text-gray-600 mt-1">Across all products</p>
            </div>
            <Percent className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Scheduled</p>
              <p className="text-xl font-semibold mt-1">{stats.scheduledDiscounts}</p>
              <p className="text-xs text-gray-600 mt-1">Upcoming discounts</p>
            </div>
            <Calendar className="h-5 w-5 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by discount code, name, or category..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
            >
              {categories.map(category => (
                <option key={category} value={category}>
                  {category === 'all' ? 'All Categories' : category}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Discounts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredDiscounts.map((discount) => (
          <div key={discount.id} className="bg-white rounded-lg border border-gray-200">
            <div className="p-3">
              {/* Header */}
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      {getTypeIcon(discount.type)}
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">{discount.name}</h3>
                      <p className="text-sm text-gray-600">Code: {discount.code}</p>
                    </div>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(discount.status)}`}>
                  {(discount.status ?? '').toUpperCase()}
                </span>
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Discount Type</p>
                  <p className="font-semibold text-gray-900">{getTypeLabel(discount.type)}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Value</p>
                  <p className="font-semibold text-gray-900">
                    {discount.type === 'percentage' ? `${discount.value}%` :
                     discount.type === 'fixed' ? `${currencySign()}${(discount.value ?? 0).toLocaleString('en-IN')}` :
                     'See Details'}
                  </p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Min Quantity</p>
                  <p className="font-semibold text-gray-900">{discount.minQuantity} units</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Min Order Value</p>
                  <p className="font-semibold text-gray-900">{compactMoney(Number(discount.minOrderValue) || 0)}</p>
                </div>
              </div>

              {/* Category */}
              <div className="mb-2">
                <p className="text-xs text-gray-600 mb-2">Category</p>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-xs">
                  <Package className="h-3 w-3" />
                  {discount.category}
                </span>
              </div>

              {/* Validity */}
              <div className="mb-2 p-3 bg-blue-50 rounded-lg">
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-blue-600" />
                  <span className="text-gray-700">
                    Valid: {dateText(discount.validFrom, 'en-IN')} - {dateText(discount.validTo, 'en-IN')}
                  </span>
                </div>
              </div>

              {/* Usage Stats */}
              <div className="mb-2">
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600">Usage</span>
                  <span className="font-medium text-gray-900">
                    {discount.usageCount} / {discount.usageLimit || '∞'}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${
                      discount.usageLimit && (discount.usageCount / discount.usageLimit) * 100 > 75
                        ? 'bg-red-500'
                        : discount.usageLimit && (discount.usageCount / discount.usageLimit) * 100 > 50
                        ? 'bg-yellow-500'
                        : 'bg-green-500'
                    }`}
                    style={{
                      width: discount.usageLimit
                        ? `${Math.min((discount.usageCount / discount.usageLimit) * 100, 100)}%`
                        : '0%'
                    }}
                  />
                </div>
              </div>

              {/* Max Discount */}
              {discount.maxDiscount && (
                <div className="mb-2 p-3 bg-orange-50 rounded-lg">
                  <p className="text-xs text-orange-700 mb-1">Maximum Discount Cap</p>
                  <p className="font-semibold text-orange-900">{currencySign()}{(discount.maxDiscount ?? 0).toLocaleString('en-IN')}</p>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setViewing(discount)} className="flex-1">
                  View Details
                </Button>
                <Button onClick={() => setDialog({ row: discount })} className="flex-1">
                  Edit
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredDiscounts.length === 0 && (
        <div className="text-center py-6">
          <TrendingDown className="h-5 w-5 text-gray-400 mb-2" />
          <p className="text-gray-600">No discounts found matching your criteria</p>
        </div>
      )}
      {dialog && (
        <RecordDialog
          title={dialog.row ? `Edit ${dialog.row.name}` : 'New discount'}
          subtitle="Quotation and order pricing applies the best active volume discount a line qualifies for"
          fields={DISCOUNT_FIELDS}
          initial={dialog.row ?? { type: 'percentage', status: 'active', minQuantity: 1 }}
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            if (values.validFrom && values.validTo && values.validTo < values.validFrom) throw new Error('The discount must end on or after it starts')
            if (values.type === 'percentage' && Number(values.value) > 100) throw new Error('A percentage discount cannot exceed 100%')
            if (dialog.row) await salesConfigService.updateDiscount(dialog.row.id, values)
            else await salesConfigService.createDiscount(values)
            setDialog(null)
            setReloadKey((k) => k + 1)
          }}
        />
      )}
      {viewing && (
        <ViewDialog title={viewing.name} subtitle={viewing.code} onClose={() => setViewing(null)}>
          <DetailRows
            rows={[
              ['Type', viewing.type],
              ['Value', viewing.type === 'percentage' ? `${viewing.value}%` : `${currencySign()}${(viewing.value ?? 0).toLocaleString('en-IN')}`],
              ['Minimum quantity', viewing.minQuantity],
              ['Minimum line value', viewing.minOrderValue ? `${currencySign()}${(viewing.minOrderValue ?? 0).toLocaleString('en-IN')}` : ''],
              ['Maximum discount', viewing.maxDiscount ? `${currencySign()}${(viewing.maxDiscount ?? 0).toLocaleString('en-IN')}` : ''],
              ['Products', (viewing.applicableProducts ?? []).length ? (viewing.applicableProducts ?? []).join(', ') : 'All products'],
              ['Category', viewing.category],
              ['Valid', `${viewing.validFrom ? String(viewing.validFrom).slice(0, 10) : 'open'} to ${viewing.validTo ? String(viewing.validTo).slice(0, 10) : 'open'}`],
              ['Usage', `${viewing.usageCount}${viewing.usageLimit ? ` of ${viewing.usageLimit}` : ''}`],
              ['Status', viewing.status],
            ]}
          />
        </ViewDialog>
      )}
    </div>
  )
}
