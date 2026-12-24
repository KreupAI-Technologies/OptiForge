'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { exportToCsv } from '@/lib/export'
import { estimationResourceRateService } from '@/services/estimation-resource-rate.service'
import {
  Package,
  TrendingUp,
  TrendingDown,
  Edit2,
  Save,
  History,
  ArrowLeft,
  Search,
  Download,
  Plus,
  Calendar,
} from 'lucide-react'
import { rowMatches } from '@/lib/row-search'
import { currencySign } from '@/lib/currency';

interface MaterialRate {
  id: string
  materialCode: string
  materialName: string
  category: string
  unit: string
  currentRate: number
  previousRate: number
  rateChange: number
  rateChangePercent: number
  effectiveFrom: string
  supplier: string
  leadTime: number
  minimumOrderQty: number
  lastUpdated: string
  updatedBy: string
  status: 'active' | 'inactive' | 'discontinued'; currency?: string;
}

const COMPANY_ID = ''

export default function MaterialsRatesPage() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState<number>(0)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [materialRates, setMaterialRates] = useState<MaterialRate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // Backend returns raw ResourceRate[] (rateType=Material); map to the page's MaterialRate model.
        const res = await estimationResourceRateService.findAllResourceRates('', {
          rateType: 'Material',
        })
        const raw = (Array.isArray(res) ? res : []) as any[]
        const mapped: MaterialRate[] = raw.map((r) => {
          const current = Number(r.standardRate ?? 0)
          return {
            id: r.id,
            materialCode: r.code ?? '',
            materialName: r.name ?? '',
            category: r.category ?? '',
            unit: r.unit ?? '',
            currentRate: current,
            previousRate: current,
            rateChange: 0,
            rateChangePercent: 0,
            effectiveFrom: r.effectiveFrom ?? '',
            supplier: r.supplierName ?? '',
            leadTime: Number(r.leadTime ?? 0),
            minimumOrderQty: Number(r.minimumOrderQty ?? 0),
            lastUpdated: r.updatedAt ?? '',
            updatedBy: '',
            status: r.isActive === false ? 'inactive' : 'active', currency: r.currency,
          }
        })
        if (!cancelled) setMaterialRates(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load material rates')
          setMaterialRates([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleAddRate = () => {
    router.push('/estimation/rates/materials/add')
  }

  const handleViewHistory = (materialId: string) => {
    router.push(`/estimation/rates/materials/history/${materialId}`)
  }

  const handleStartEdit = (material: MaterialRate) => {
    setEditingId(material.id)
    setEditValue(material.currentRate)
  }

  const handleSaveRate = async (materialId: string) => {
    setSavingId(materialId)
    setLoadError(null)
    try {
      await estimationResourceRateService.updateResourceRate(COMPANY_ID, materialId, {
        standardRate: editValue,
      })
      setMaterialRates((prev) =>
        prev.map((m) =>
          m.id === materialId
            ? {
                ...m,
                previousRate: m.currentRate,
                currentRate: editValue,
                rateChange: editValue - m.currentRate,
                rateChangePercent: m.currentRate ? ((editValue - m.currentRate) / m.currentRate) * 100 : 0,
              }
            : m
        )
      )
      setEditingId(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update material rate')
    } finally {
      setSavingId(null)
    }
  }

  const handleExport = () => {
    exportToCsv('material-rates', materialRates)
  }


  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'inactive':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'discontinued':
        return 'bg-red-100 text-red-700 border-red-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getRateChangeColor = (change: number) => {
    if (change > 0) return 'text-red-600'
    if (change < 0) return 'text-green-600'
    return 'text-gray-600'
  }

  const totalMaterials = materialRates.length
  const avgRate = totalMaterials > 0 ? materialRates.reduce((sum, m) => sum + (Number(m.currentRate) || 0), 0) / totalMaterials : 0
  const increasedRates = materialRates.filter(m => m.rateChange > 0).length
  const decreasedRates = materialRates.filter(m => m.rateChange < 0).length

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Material Rates</h1>
            <p className="text-sm text-gray-600 mt-1">Standard rates for estimation and costing</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
          <Button
            onClick={handleAddRate}
          >
            <Plus />
            Add Rate
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading material rates…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && materialRates.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No material rates found.
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Materials</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalMaterials}</p>
              <p className="text-xs text-gray-600 mt-1">Active rates</p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{avgRate.toFixed(0)}</p>
              <p className="text-xs text-gray-600 mt-1">Per unit</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Rate Increased</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{increasedRates}</p>
              <p className="text-xs text-gray-600 mt-1">Materials</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Rate Decreased</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{decreasedRates}</p>
              <p className="text-xs text-gray-600 mt-1">Materials</p>
            </div>
            <TrendingDown className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Material Rates Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Material Rates</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search materials..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="of-table">
            <thead>
              <tr>
                <th>Material</th>
                <th>Category</th>
                <th>Current Rate</th>
                <th>Previous Rate</th>
                <th>Change</th>
                <th>Effective From</th>
                <th>Supplier</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {materialRates.filter((r) => rowMatches(r, searchTerm)).map((material) => (
                <tr key={material.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{material.materialName}</p>
                      <p className="text-xs text-gray-600 mt-1">{material.materialCode}</p>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{material.category}</p>
                  </td>
                  <td>
                    {editingId === material.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={editValue}
                          onChange={(e) => setEditValue(Number(e.target.value))}
                          className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                        />
                        <span className="text-xs text-gray-600">/{material.unit}</span>
                      </div>
                    ) : (
                      <div>
                        <p className="font-semibold text-gray-900">{currencySign(material.currency)}{(material.currentRate ?? 0).toLocaleString()}</p>
                        <p className="text-xs text-gray-600">per {material.unit}</p>
                      </div>
                    )}
                  </td>
                  <td>
                    <p className="text-gray-600">{currencySign(material.currency)}{(material.previousRate ?? 0).toLocaleString()}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      {material.rateChange > 0 ? (
                        <TrendingUp className="h-4 w-4 text-red-600" />
                      ) : material.rateChange < 0 ? (
                        <TrendingDown className="h-4 w-4 text-green-600" />
                      ) : null}
                      <div>
                        <p className={`font-semibold ${getRateChangeColor(material.rateChange)}`}>
                          {material.rateChange > 0 ? '+' : ''}{currencySign(material.currency)}{material.rateChange}
                        </p>
                        <p className={`text-xs ${getRateChangeColor(material.rateChange)}`}>
                          {material.rateChangePercent > 0 ? '+' : ''}{Number(material.rateChangePercent ?? 0).toFixed(1)}%
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 text-gray-900">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <span>{material.effectiveFrom}</span>
                    </div>
                  </td>
                  <td>
                    <div>
                      <p className="text-gray-900">{material.supplier}</p>
                      <p className="text-xs text-gray-600 mt-1">{material.leadTime} days lead</p>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(material.status)}`}>
                      {(material.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      {editingId === material.id ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleSaveRate(material.id)}
                          disabled={savingId === material.id}
                          className="h-7 w-7"
                          title="Save Rate"
                        >
                          <Save />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleStartEdit(material)}
                          className="h-7 w-7"
                          title="Edit Rate"
                        >
                          <Edit2 />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewHistory(material.id)}
                        className="h-7 w-7"
                        title="View Rate History"
                      >
                        <History />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
