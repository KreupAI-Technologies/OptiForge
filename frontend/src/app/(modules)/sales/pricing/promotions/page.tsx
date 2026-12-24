'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { Plus, Search, Filter, Megaphone, Gift, Sparkles, Calendar, Package, Target, TrendingUp, Users } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { salesConfigService } from '@/services/sales-config.service'
import apiClient from '@/lib/api-client'
import RecordDialog, { Field } from '@/components/sales/RecordDialog'
import ViewDialog, { DetailRows } from '@/components/sales/ViewDialog'
import { compactMoney, currencySign } from '@/lib/currency';

const PROMO_FIELDS: Field[] = [
  { key: 'name', label: 'Name', required: true },
  { key: 'code', label: 'Promo code' },
  { key: 'type', label: 'Type', type: 'select', required: true, options: ['festival', 'clearance', 'combo', 'seasonal', 'launch', 'bundle'].map((v) => ({ value: v, label: v })) },
  { key: 'status', label: 'Status', type: 'select', required: true, options: ['scheduled', 'active', 'paused', 'ended'].map((v) => ({ value: v, label: v })), help: 'Pricing applies active and scheduled promotions within their dates' },
  { key: 'discountType', label: 'Discount type', type: 'select', required: true, options: [{ value: 'percentage', label: 'Percentage' }, { value: 'fixed', label: 'Fixed amount' }] },
  { key: 'discountValue', label: 'Discount value', type: 'number', required: true, min: 0 },
  { key: 'startDate', label: 'Starts', type: 'date', required: true },
  { key: 'endDate', label: 'Ends', type: 'date', required: true },
  { key: 'minPurchase', label: 'Minimum line value', type: 'number', min: 0 },
  { key: 'maxDiscount', label: 'Maximum discount amount', type: 'number', min: 0 },
  { key: 'category', label: 'Category', help: 'Applies to this price-list category when no products are listed' },
  { key: 'targetAudience', label: 'Target audience' },
  { key: 'targetCount', label: 'Target claims', type: 'number', min: 0, step: 1 },
  { key: 'applicableProducts', label: 'Product codes', type: 'list', wide: true },
  { key: 'description', label: 'Description', type: 'textarea' },
]

interface Performance {
  from: string
  to: string
  orders: number
  units: number
  revenue: number
  products: { code: string; name: string; units: number; revenue: number }[]
}

interface Promotion {
  id: string
  name: string
  code: string
  type: 'festival' | 'clearance' | 'combo' | 'seasonal' | 'launch' | 'bundle'
  description: string
  category: string
  applicableProducts: string[]
  discountType: 'percentage' | 'fixed' | 'bundle'
  discountValue: number
  startDate: string
  endDate: string
  status: 'active' | 'scheduled' | 'ended' | 'paused'
  targetAudience: string
  minPurchase: number
  maxDiscount?: number
  claimedCount: number
  targetCount: number
  revenue: number
  bannerImage?: string
}

export default function PromotionsPage() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedType, setSelectedType] = useState('all')

  const [promotions, setPromotions] = useState<Promotion[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dialog, setDialog] = useState<{ row?: Promotion } | null>(null)
  const [analytics, setAnalytics] = useState<{ promo: Promotion; data?: Performance; error?: string } | null>(null)

  const openAnalytics = async (promo: Promotion) => {
    setAnalytics({ promo })
    try {
      const res = await apiClient.get<Performance>(`/sales/pricing/promotions/${promo.id}/performance`)
      setAnalytics({ promo, data: res.data })
    } catch (err: any) {
      const m = err?.response?.data?.message
      setAnalytics({ promo, error: (Array.isArray(m) ? m.join('; ') : m) || err?.message || 'Could not load the analytics' })
    }
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const rows = await salesConfigService.getPromotions()
        const mapped: Promotion[] = (rows || []).map((r) => ({
          id: r.id,
          name: r.name,
          code: r.code || '',
          type: (r.type as Promotion['type']) || 'seasonal',
          description: r.description || '',
          category: r.category || '',
          applicableProducts: r.applicableProducts || [],
          discountType: (r.discountType as Promotion['discountType']) || 'percentage',
          discountValue: Number(r.discountValue) || 0,
          startDate: r.startDate || '',
          endDate: r.endDate || '',
          status: (r.status as Promotion['status']) || 'active',
          targetAudience: r.targetAudience || '',
          minPurchase: Number(r.minPurchase) || 0,
          maxDiscount: r.maxDiscount != null ? Number(r.maxDiscount) : undefined,
          claimedCount: Number(r.claimedCount) || 0,
          targetCount: Number(r.targetCount) || 0,
          revenue: Number(r.revenue) || 0,
          bannerImage: r.bannerImage,
        }))
        if (!cancelled) setPromotions(mapped)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load promotions')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [reloadKey])

  const promotionTypes = ['all', 'festival', 'clearance', 'combo', 'seasonal', 'launch']

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'scheduled':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'ended':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'paused':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'festival':
        return 'bg-pink-100 text-pink-700 border-pink-200'
      case 'clearance':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'combo':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'seasonal':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'launch':
        return 'bg-green-100 text-green-700 border-green-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'festival':
        return <Sparkles className="h-4 w-4" />
      case 'clearance':
        return <TrendingUp className="h-4 w-4" />
      case 'combo':
        return <Package className="h-4 w-4" />
      case 'seasonal':
        return <Calendar className="h-4 w-4" />
      case 'launch':
        return <Gift className="h-4 w-4" />
      default:
        return <Megaphone className="h-4 w-4" />
    }
  }

  const filteredPromotions = promotions.filter(promo => {
    const matchesSearch = (promo.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (promo.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (promo.description ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesType = selectedType === 'all' || promo.type === selectedType
    return matchesSearch && matchesType
  })

  const stats = {
    activePromotions: promotions.filter(p => p.status === 'active').length,
    totalRevenue: promotions.reduce((sum, p) => sum + (Number(p.revenue) || 0), 0),
    totalClaims: promotions.reduce((sum, p) => sum + (Number(p.claimedCount) || 0), 0),
    scheduledPromotions: promotions.filter(p => p.status === 'scheduled').length
  }

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="flex items-center justify-end mb-2">
        <Button onClick={() => setDialog({})}>
          <Plus />
          Create Promotion
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Promotions</p>
              <p className="text-xl font-semibold mt-1">{stats.activePromotions}</p>
              <p className="text-xs text-gray-600 mt-1">Currently running</p>
            </div>
            <Megaphone className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Revenue</p>
              <p className="text-xl font-semibold mt-1">{compactMoney(Number(stats.totalRevenue) || 0)}</p>
              <p className="text-xs text-gray-600 mt-1">From promotions</p>
            </div>
            <TrendingUp className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Claims</p>
              <p className="text-xl font-semibold mt-1">{stats.totalClaims}</p>
              <p className="text-xs text-gray-600 mt-1">Customers reached</p>
            </div>
            <Users className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Scheduled</p>
              <p className="text-xl font-semibold mt-1">{stats.scheduledPromotions}</p>
              <p className="text-xs text-gray-600 mt-1">Upcoming campaigns</p>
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
              placeholder="Search by promotion name, code, or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
            >
              {promotionTypes.map(type => (
                <option key={type} value={type}>
                  {type === 'all' ? 'All Promotion Types' : type.charAt(0).toUpperCase() + type.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Promotions Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredPromotions.map((promo) => (
          <div key={promo.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            {/* Promotional Banner */}
            <div className="p-3 bg-white border-b border-gray-200 text-gray-900">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-gray-100 rounded-lg">
                    {getTypeIcon(promo.type)}
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">{promo.name}</h3>
                    <p className="text-sm text-gray-600 mt-1">Code: {promo.code}</p>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(promo.status)}`}>
                  {(promo.status ?? '').toUpperCase()}
                </span>
              </div>
              <p className="text-sm text-gray-600">{promo.description}</p>
            </div>

            <div className="p-3">
              {/* Type and Category */}
              <div className="flex gap-2 mb-2">
                <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getTypeColor(promo.type)}`}>
                  {(promo.type ?? '').toUpperCase()}
                </span>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-gray-100 text-gray-700 rounded text-xs border border-gray-200">
                  <Package className="h-3 w-3" />
                  {promo.category}
                </span>
              </div>

              {/* Discount Info */}
              <div className="rounded-lg mb-2 px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-600 font-medium">Discount Offer</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">
                      {promo.discountType === 'percentage' ? `${promo.discountValue}% OFF` :
                       promo.discountType === 'fixed' ? `${currencySign()}${promo.discountValue} OFF` :
                       'Bundle Offer'}
                    </p>
                  </div>
                  <Gift className="h-4 w-4 text-gray-400" />
                </div>
                {promo.maxDiscount && (
                  <p className="text-xs text-gray-600 mt-2">Max discount: {currencySign()}{(promo.maxDiscount ?? 0).toLocaleString('en-IN')}</p>
                )}
              </div>

              {/* Details Grid */}
              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Min Purchase</p>
                  <p className="font-semibold text-gray-900">{compactMoney(Number(promo.minPurchase) || 0)}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-3">
                  <p className="text-xs text-gray-600 mb-1">Target Audience</p>
                  <p className="font-semibold text-gray-900 text-sm">{promo.targetAudience}</p>
                </div>
              </div>

              {/* Validity Period */}
              <div className="mb-2 p-3 bg-blue-50 rounded-lg border border-blue-200">
                <div className="flex items-center gap-2 text-sm mb-2">
                  <Calendar className="h-4 w-4 text-blue-600" />
                  <span className="font-medium text-blue-900">Campaign Period</span>
                </div>
                <p className="text-sm text-gray-700">
                  {dateText(promo.startDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} - {dateText(promo.endDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              </div>

              {/* Performance Metrics */}
              <div className="mb-2">
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600 flex items-center gap-2">
                    <Target className="h-4 w-4" />
                    Campaign Progress
                  </span>
                  <span className="font-medium text-gray-900">
                    {promo.claimedCount} / {promo.targetCount}
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5 mb-2">
                  <div
                    className={`h-2.5 rounded-full ${
                      (promo.claimedCount / promo.targetCount) * 100 >= 100
                        ? 'bg-green-500'
                        : (promo.claimedCount / promo.targetCount) * 100 >= 75
                        ? 'bg-blue-500'
                        : 'bg-yellow-500'
                    }`}
                    style={{
                      width: `${Math.min((promo.claimedCount / (promo.targetCount || 1)) * 100, 100)}%`
                    }}
                  />
                </div>
                <p className="text-xs text-gray-600">
                  {percentText(promo.claimedCount, promo.targetCount, 1)}% of target achieved
                </p>
              </div>

              {/* Revenue */}
              {promo.revenue > 0 && (
                <div className="bg-purple-50 rounded-lg p-3 mb-2 border border-purple-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-purple-700 mb-1">Revenue Generated</p>
                      <p className="font-semibold text-purple-900">{compactMoney(Number(promo.revenue) || 0)}</p>
                    </div>
                    <TrendingUp className="h-4 w-4 text-purple-600" />
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => openAnalytics(promo)} className="flex-1">
                  View Analytics
                </Button>
                <Button onClick={() => setDialog({ row: promo })} className="flex-1">
                  Edit Campaign
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {filteredPromotions.length === 0 && (
        <div className="text-center py-6">
          <Megaphone className="h-5 w-5 text-gray-400 mb-2" />
          <p className="text-gray-600">No promotions found matching your criteria</p>
        </div>
      )}
      {dialog && (
        <RecordDialog
          title={dialog.row ? `Edit ${dialog.row.name}` : 'New promotion'}
          fields={PROMO_FIELDS}
          initial={dialog.row ?? { type: 'seasonal', status: 'scheduled', discountType: 'percentage' }}
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            if (values.startDate && values.endDate && values.endDate < values.startDate) throw new Error('The promotion must end on or after it starts')
            if (values.discountType === 'percentage' && Number(values.discountValue) > 100) throw new Error('A percentage discount cannot exceed 100%')
            if (dialog.row) await salesConfigService.updatePromotion(dialog.row.id, values)
            else await salesConfigService.createPromotion(values)
            setDialog(null)
            setReloadKey((k) => k + 1)
          }}
        />
      )}
      {analytics && (
        <ViewDialog title={`${analytics.promo.name}: performance`} subtitle="Booked orders for the promoted products during the promotion" onClose={() => setAnalytics(null)} wide>
          {analytics.error ? (
            <p className="text-red-600">{analytics.error}</p>
          ) : !analytics.data ? (
            <p className="text-gray-500">Loading…</p>
          ) : (
            <>
              <DetailRows
                rows={[
                  ['Period', `${analytics.data.from} to ${analytics.data.to}`],
                  ['Orders', analytics.data.orders],
                  ['Units', (analytics.data.units ?? 0).toLocaleString('en-IN')],
                  ['Net sales', `${currencySign()}${(analytics.data.revenue ?? 0).toLocaleString('en-IN')}`],
                ]}
              />
              {(analytics.data.products ?? []).length > 0 && (
                <DataGrid search={false} emptyText={null} className="mt-3">
                  <thead>
                    <tr className="text-gray-500">
                      <th>Product</th>
                      <th className="text-right">Units</th>
                      <th className="text-right">Net sales</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(analytics.data.products ?? []).map((p) => (
                      <tr key={p.code} className="border-t">
                        <td>{p.code} {p.name}</td>
                        <td className="text-right">{(p.units ?? 0).toLocaleString('en-IN')}</td>
                        <td className="text-right">{currencySign()}{(p.revenue ?? 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              )}
            </>
          )}
        </ViewDialog>
      )}
    </div>
  )
}
