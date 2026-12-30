'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { exportToCsv } from '@/lib/export'
import { estimationResourceRateService } from '@/services/estimation-resource-rate.service'
import {
  Wrench,
  TrendingUp,
  Edit2,
  Save,
  History,
  ArrowLeft,
  Search,
  Filter,
  Download,
  Plus,
  AlertCircle
} from 'lucide-react'
import { rowMatches } from '@/lib/row-search'
import { currencySign, sharedCurrency } from '@/lib/currency';

interface EquipmentRate {
  id: string
  equipmentCode: string
  equipmentName: string
  category: string
  hourlyRate: number
  dailyRate: number
  weeklyRate: number
  monthlyRate: number
  operatorIncluded: boolean
  fuelIncluded: boolean
  minimumHours: number
  effectiveFrom: string
  lastUpdated: string
  status: 'active' | 'maintenance' | 'inactive'; currency?: string;
}

export default function EquipmentRatesPage() {
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState<number>(0)
  const [activeOnly, setActiveOnly] = useState(false)
  const [equipmentRates, setEquipmentRates] = useState<EquipmentRate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // Backend returns raw equipment rate cards; map to the page's EquipmentRate model.
        const res = await estimationResourceRateService.findAllEquipmentRates('')
        const raw = (Array.isArray(res) ? res : []) as any[]
        const mapped: EquipmentRate[] = raw.map((e) => ({
          id: e.id,
          equipmentCode: e.code ?? '',
          equipmentName: e.name ?? '',
          category: e.category ?? '',
          hourlyRate: Number(e.hourlyRate ?? 0),
          dailyRate: Number(e.dailyRate ?? 0),
          weeklyRate: Number(e.weeklyRate ?? 0),
          monthlyRate: Number(e.monthlyRate ?? 0),
          operatorIncluded: e.details?.operatorIncluded ?? Number(e.operatorCostPerHour ?? 0) > 0,
          fuelIncluded: e.details?.fuelIncluded ?? Number(e.fuelCostPerHour ?? 0) > 0,
          minimumHours: Number(e.details?.minimumHours ?? 0),
          effectiveFrom: e.details?.effectiveFrom ?? '',
          lastUpdated: e.updatedAt ?? e.createdAt ?? '',
          status: e.isActive === false ? 'inactive' : 'active', currency: e.currency,
        }))
        if (!cancelled) setEquipmentRates(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load equipment rates')
          setEquipmentRates([])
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
    router.push('/estimation/rates/equipment/add')
  }

  const handleExport = () => {
    exportToCsv('equipment-rates', equipmentRates)
  }

  const handleViewHistory = (equipmentId: string) => {
    router.push(`/estimation/rates/equipment/history/${equipmentId}`)
  }

  const handleStartEdit = (equipment: EquipmentRate) => {
    setEditingId(equipment.id)
    setEditValue(equipment.hourlyRate)
  }

  const handleSaveRate = async (equipmentId: string) => {
    try {
      await estimationResourceRateService.updateEquipmentRate('', equipmentId, {
        hourlyRate: editValue,
      })
      setEquipmentRates((prev) =>
        prev.map((e) =>
          e.id === equipmentId
            ? { ...e, hourlyRate: editValue, lastUpdated: new Date().toISOString() }
            : e,
        ),
      )
      setEditingId(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to update equipment rate')
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'maintenance':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'inactive':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const visibleEquipmentRates = activeOnly
    ? equipmentRates.filter((e) => e.status === 'active')
    : equipmentRates

  const totalEquipment = equipmentRates.length
  const avgHourlyRate = totalEquipment > 0 ? equipmentRates.reduce((sum, e) => sum + (Number(e.hourlyRate) || 0), 0) / totalEquipment : 0
  const activeCount = equipmentRates.filter(e => e.status === 'active').length
  const withOperator = equipmentRates.filter(e => e.operatorIncluded).length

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
            <h1 className="text-xl font-semibold text-gray-900">Equipment Rates</h1>
            <p className="text-sm text-gray-600 mt-1">Hourly and rental rates for machinery and equipment</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setActiveOnly((v) => !v)}
            className={`px-4 py-2 border rounded-lg flex items-center gap-2 ${
              activeOnly
                ? 'text-blue-700 bg-blue-50 border-blue-300'
                : 'text-gray-700 bg-white border-gray-300 hover:bg-gray-50'
            }`}>
            <Filter className="h-4 w-4" />
            {activeOnly ? 'Active Only' : 'Filter'}
          </button>
          <Button
            variant="outline"
            onClick={handleExport}>
            <Download />
            Export
          </Button>
          <Button
            onClick={handleAddRate}>
            <Plus />
            Add Rate
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading equipment rates…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && equipmentRates.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No equipment rates found.
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Equipment</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalEquipment}</p>
              <p className="text-xs text-gray-600 mt-1">Units</p>
            </div>
            <Wrench className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Hourly Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign(sharedCurrency(equipmentRates))}{avgHourlyRate.toFixed(0)}</p>
              <p className="text-xs text-gray-600 mt-1">Per hour</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Equipment</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{activeCount}</p>
              <p className="text-xs text-gray-600 mt-1">Ready to use</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">With Operator</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{withOperator}</p>
              <p className="text-xs text-gray-600 mt-1">Operator included</p>
            </div>
            <Wrench className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Equipment Rates Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Equipment Rental Rates</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search equipment..."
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
                <th>Equipment</th>
                <th>Category</th>
                <th>Hourly Rate</th>
                <th>Daily Rate</th>
                <th>Weekly Rate</th>
                <th>Monthly Rate</th>
                <th>Inclusions</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleEquipmentRates.filter((r) => rowMatches(r, searchTerm)).map((equipment) => (
                <tr key={equipment.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{equipment.equipmentName}</p>
                      <p className="text-xs text-gray-600 mt-1">{equipment.equipmentCode}</p>
                      <p className="text-xs text-gray-600">Min {equipment.minimumHours}hrs</p>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{equipment.category}</p>
                  </td>
                  <td>
                    {editingId === equipment.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          value={editValue}
                          onChange={(e) => setEditValue(Number(e.target.value))}
                          className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                        />
                        <span className="text-xs text-gray-600">/hr</span>
                      </div>
                    ) : (
                      <p className="font-semibold text-blue-600">{currencySign(equipment.currency)}{equipment.hourlyRate}/hr</p>
                    )}
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{currencySign(equipment.currency)}{(equipment.dailyRate ?? 0).toLocaleString()}</p>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{currencySign(equipment.currency)}{(equipment.weeklyRate ?? 0).toLocaleString()}</p>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{currencySign(equipment.currency)}{(equipment.monthlyRate ?? 0).toLocaleString()}</p>
                  </td>
                  <td>
                    <div className="space-y-1">
                      {equipment.operatorIncluded && (
                        <span className="block px-2 py-1 bg-green-100 text-green-700 rounded text-xs">Operator</span>
                      )}
                      {equipment.fuelIncluded && (
                        <span className="block px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">Fuel</span>
                      )}
                      {!equipment.operatorIncluded && !equipment.fuelIncluded && (
                        <span className="text-xs text-gray-600">None</span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(equipment.status)}`}>
                      {(equipment.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      {editingId === equipment.id ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleSaveRate(equipment.id)}
                          className="h-7 w-7"
                        >
                          <Save />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleStartEdit(equipment)}
                          className="h-7 w-7"
                        >
                          <Edit2 />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewHistory(equipment.id)}
                        className="h-7 w-7">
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
