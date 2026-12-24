'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { FinanceService } from '@/services/finance.service'
import { exportToCsv } from '@/lib/export'
import {
  Factory,
  Package,
  Banknote,
  Activity,
  BarChart3,
} from 'lucide-react'
import { companyCurrency } from '@/lib/currency';

interface WIPItem {
  id: string
  workOrderId: string
  productName: string
  quantityOrdered: number
  quantityCompleted: number
  quantityInProgress: number
  status: 'not_started' | 'in_progress' | 'completed' | 'on_hold'
  startDate: string
  targetDate: string
  costIncurred: {
    material: number
    labor: number
    overhead: number
    total: number
  }
  estimatedCost: {
    material: number
    labor: number
    overhead: number
    total: number
  }
  completionPercentage: number
}

const wnum = (v: any) => Number(v ?? 0)

const mapWipStatus = (s: any): WIPItem['status'] => {
  const v = String(s ?? '').toLowerCase().replace(/[\s-]/g, '_')
  if (v === 'completed' || v === 'complete') return 'completed'
  if (v === 'on_hold' || v === 'hold') return 'on_hold'
  if (v === 'not_started' || v === 'draft' || v === 'planned') return 'not_started'
  return 'in_progress'
}

const mapWip = (r: any): WIPItem => {
  const material = wnum(r?.materialCost)
  const labor = wnum(r?.laborCost)
  const overhead = wnum(r?.overheadCost)
  const total = wnum(r?.totalWIPValue ?? material + labor + overhead)
  const completion = wnum(r?.completionPercentage)
  const quantity = wnum(r?.quantity)
  // API does not expose a separate estimate; project total from completion %.
  const factor = completion > 0 ? 100 / completion : 1
  const estMaterial = material * factor
  const estLabor = labor * factor
  const estOverhead = overhead * factor
  const completedQty = Math.round((quantity * completion) / 100)
  return {
    id: String(r?.id ?? ''),
    workOrderId: r?.productionOrderNumber ?? r?.wipNumber ?? '',
    productName: r?.productName ?? '',
    quantityOrdered: quantity,
    quantityCompleted: completedQty,
    quantityInProgress: Math.max(quantity - completedQty, 0),
    status: mapWipStatus(r?.status),
    startDate: r?.startDate ?? r?.valuationDate ?? '',
    targetDate: r?.targetDate ?? r?.valuationDate ?? '',
    costIncurred: {
      material,
      labor,
      overhead,
      total
    },
    estimatedCost: {
      material: estMaterial,
      labor: estLabor,
      overhead: estOverhead,
      total: estMaterial + estLabor + estOverhead
    },
    completionPercentage: completion
  }
}

export default function WIPAccountingPage() {
  const [wipItems, setWipItems] = useState<WIPItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadWip = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await FinanceService.getWipAccounting()
      setWipItems((Array.isArray(res) ? res : []).map(mapWip))
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load WIP accounting')
      setWipItems([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWip()
  }, [])

  const handleDelete = async (id: string) => {
    try {
      await FinanceService.deleteWip(id)
      await loadWip()
    } catch (e: any) {
      setError(e?.message ?? 'Failed to delete WIP record')
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0
    }).format(amount)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'not_started':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'in_progress':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'completed':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'on_hold':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  // Calculate totals
  const totalWIPValue = wipItems.reduce((sum, item) => sum + (Number(item.costIncurred.total) || 0), 0)
  const totalEstimatedCost = wipItems.reduce((sum, item) => sum + (Number(item.estimatedCost.total) || 0), 0)
  const totalQuantityInProgress = wipItems.reduce((sum, item) => sum + (Number(item.quantityInProgress) || 0), 0)
  const avgCompletion = wipItems.length > 0
    ? wipItems.reduce((sum, item) => sum + (Number(item.completionPercentage) || 0), 0) / (wipItems.length || 1)
    : 0

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Work-in-Progress (WIP) Accounting</h1>
            <p className="text-gray-600 mt-1">Track costs and progress of ongoing production</p>
          </div>
          <Button
            onClick={() => exportToCsv('wip-report', wipItems.map((w) => ({
              workOrder: w.workOrderId,
              product: w.productName,
              status: w.status,
              ordered: w.quantityOrdered,
              completed: w.quantityCompleted,
              inProgress: w.quantityInProgress,
              completion: w.completionPercentage,
              material: w.costIncurred.material,
              labour: w.costIncurred.labor,
              overhead: w.costIncurred.overhead,
              incurred: w.costIncurred.total,
              estimated: w.estimatedCost.total,
            })), [
              { key: 'workOrder', label: 'Work Order' },
              { key: 'product', label: 'Product' },
              { key: 'status', label: 'Status' },
              { key: 'ordered', label: 'Qty Ordered' },
              { key: 'completed', label: 'Qty Completed' },
              { key: 'inProgress', label: 'Qty In Progress' },
              { key: 'completion', label: 'Completion %' },
              { key: 'material', label: 'Material Incurred' },
              { key: 'labour', label: 'Labour Incurred' },
              { key: 'overhead', label: 'Overhead Incurred' },
              { key: 'incurred', label: 'Total Incurred' },
              { key: 'estimated', label: 'Estimated Total' },
            ])}
            disabled={wipItems.length === 0}
          >
            <Activity />
            WIP Report
          </Button>
        </div>

        {loading && (
          <div className="text-sm text-gray-500">Loading WIP records...</div>
        )}
        {error && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total WIP Value</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatCurrency(totalWIPValue)}</p>
                <p className="text-xs text-gray-600 mt-1">Cost incurred</p>
              </div>
              <Banknote className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Work Orders</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{wipItems.length}</p>
                <p className="text-xs text-gray-600 mt-1">In progress</p>
              </div>
              <Factory className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Units in Progress</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{totalQuantityInProgress}</p>
                <p className="text-xs text-gray-600 mt-1">Total units</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Completion</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{avgCompletion.toFixed(1)}%</p>
                <p className="text-xs text-gray-600 mt-1">Overall progress</p>
              </div>
              <BarChart3 className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        {/* WIP Items List */}
        <div className="space-y-2">
          {wipItems.map((item) => (
            <div key={item.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              {/* Header */}
              <div className="p-3 bg-white border-b border-gray-200 text-gray-900">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold">{item.productName}</h3>
                    <p className="text-gray-600 mt-1">{item.workOrderId}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="text-gray-600 text-sm">Completion</p>
                      <p className="text-xl font-semibold">{item.completionPercentage}%</p>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-xs font-medium border border-gray-200 bg-gray-100">
                      {(item.status ?? '').replace('_', ' ').toUpperCase()}
                    </span>
                    <button onClick={() => handleDelete(item.id)} className="px-1.5 py-0.5 rounded text-xs font-medium border border-gray-200 bg-gray-100 hover:bg-gray-100 transition-colors">
                      Delete
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3">
                  <div className="w-full bg-indigo-400/30 rounded-full h-3">
                    <div
                      className="bg-white rounded-full h-3"
                      style={{ width: `${item.completionPercentage}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-3">
                  <div>
                    <p className="text-gray-600 text-sm">Ordered</p>
                    <p className="text-base font-semibold">{item.quantityOrdered} units</p>
                  </div>
                  <div>
                    <p className="text-gray-600 text-sm">Completed</p>
                    <p className="text-base font-semibold">{item.quantityCompleted} units</p>
                  </div>
                  <div>
                    <p className="text-gray-600 text-sm">In Progress</p>
                    <p className="text-base font-semibold">{item.quantityInProgress} units</p>
                  </div>
                </div>
              </div>

              {/* Cost Details */}
              <div className="p-3">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                  {/* Cost Incurred */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-blue-600" />
                      Cost Incurred
                    </h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                        <span className="text-gray-700">Material Cost</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(item.costIncurred.material)}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                        <span className="text-gray-700">Labor Cost</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(item.costIncurred.labor)}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                        <span className="text-gray-700">Overhead Cost</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(item.costIncurred.overhead)}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 rounded-lg border border-gray-200 bg-white">
                        <span className="font-semibold">Total Cost Incurred</span>
                        <span className="text-xl font-semibold">{formatCurrency(item.costIncurred.total)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Estimated Total Cost */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-purple-600" />
                      Estimated Total Cost
                    </h4>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <span className="text-gray-700">Material Cost</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(item.estimatedCost.material)}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <span className="text-gray-700">Labor Cost</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(item.estimatedCost.labor)}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <span className="text-gray-700">Overhead Cost</span>
                        <span className="font-semibold text-gray-900">{formatCurrency(item.estimatedCost.overhead)}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 rounded-lg border border-gray-200 bg-white">
                        <span className="font-semibold">Estimated Total</span>
                        <span className="text-xl font-semibold">{formatCurrency(item.estimatedCost.total)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Cost vs Estimate */}
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">Cost to Complete</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {formatCurrency(item.estimatedCost.total - item.costIncurred.total)}
                      </p>
                    </div>
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">Timeline</p>
                      <p className="text-base font-semibold text-gray-900">
                        {item.startDate} to {item.targetDate}
                      </p>
                    </div>
                    <div className="text-center p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-1">Cost per Unit (Incurred)</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {formatCurrency(item.quantityOrdered > 0 ? item.costIncurred.total / item.quantityOrdered : 0)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">WIP Summary</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Total WIP Value (Cost Incurred):</span>
                <span className="text-xl font-semibold text-gray-900">{formatCurrency(totalWIPValue)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Total Estimated Cost:</span>
                <span className="text-xl font-semibold text-gray-900">{formatCurrency(totalEstimatedCost)}</span>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Cost to Complete:</span>
                <span className="text-xl font-semibold text-orange-600">
                  {formatCurrency(totalEstimatedCost - totalWIPValue)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-600">Average Completion:</span>
                <span className="text-xl font-semibold text-green-600">{avgCompletion.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
