'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { exportToCsv } from '@/lib/export'
import { costEstimateService } from '@/services/estimation-cost-estimate.service'
import {
  CheckCircle2,
  Eye,
  FileText,
  TrendingUp,
  ExternalLink,
  ArrowLeft,
  Search,
  Filter,
  Download,
  User,
  DollarSign,
  Calendar,
  Award
} from 'lucide-react'

interface ConvertedEstimate {
  id: string
  estimateNumber: string
  orderNumber: string
  projectName: string
  customerName: string
  contactPerson: string
  category: string
  estimatedValue: number
  finalOrderValue: number
  variance: number
  variancePercent: number
  items: number
  createdBy: string
  estimateDate: string
  approvedDate: string
  convertedDate: string
  conversionTime: number
  paymentTerms: string
  deliveryTimeline: string
  status: 'order-confirmed' | 'in-production' | 'partial-delivered' | 'completed'
}

const companyId = 'default-company-id'

export default function EstimateWorkflowConvertedPage() {
  const router = useRouter()

  const [convertedEstimates, setConvertedEstimates] = useState<ConvertedEstimate[]>([])
  const [loading, setLoading] = useState(true)
  const [showFilters, setShowFilters] = useState(false)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    let mounted = true
    const load = async () => {
      try {
        setLoading(true)
        const data = await costEstimateService.findAll(companyId, { status: 'Converted to Order' })
        const list = Array.isArray(data) ? data : []
        const mapped: ConvertedEstimate[] = list.map((e) => {
          const orderValue = e.totalCost || 0
          return {
            id: e.id,
            estimateNumber: e.estimateNumber,
            orderNumber: '',
            projectName: e.title,
            customerName: e.customerName || '',
            contactPerson: e.customerName || '',
            category: e.estimateType || '',
            estimatedValue: orderValue,
            finalOrderValue: orderValue,
            variance: 0,
            variancePercent: 0,
            items: 0,
            createdBy: e.submittedBy || '',
            estimateDate: e.estimateDate ? e.estimateDate.slice(0, 10) : '',
            approvedDate: e.approvedAt ? e.approvedAt.slice(0, 10) : '',
            convertedDate: e.updatedAt ? e.updatedAt.slice(0, 10) : '',
            conversionTime: 0,
            paymentTerms: '',
            deliveryTimeline: '',
            status: 'order-confirmed',
          }
        })
        if (mounted) setConvertedEstimates(mapped)
      } catch (err) {
        console.error('Failed to load converted estimates:', err)
        if (mounted) setConvertedEstimates([])
      } finally {
        if (mounted) setLoading(false)
      }
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  const handleView = (estimateId: string) => {
    router.push(`/estimation/pricing/view/${estimateId}`)
  }

  const handleExportRow = async (estimateId: string) => {
    try {
      const { blob, filename } = await costEstimateService.downloadExport(companyId, estimateId, 'pdf')
      const url = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to export estimate.')
    }
  }

  const handleExport = () => {
    exportToCsv('converted-estimates', filteredEstimates)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'order-confirmed':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'in-production':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'partial-delivered':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'completed':
        return 'bg-green-100 text-green-700 border-green-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getVarianceColor = (variance: number) => {
    if (variance > 0) return 'text-green-600'
    if (variance < 0) return 'text-red-600'
    return 'text-gray-600'
  }

  const filteredEstimates = convertedEstimates.filter((e) => {
    if (statusFilter !== 'all' && e.status !== statusFilter) return false
    const q = searchTerm.trim().toLowerCase()
    if (!q) return true
    return (
      (e.estimateNumber ?? '').toLowerCase().includes(q) ||
      (e.orderNumber ?? '').toLowerCase().includes(q) ||
      (e.projectName ?? '').toLowerCase().includes(q) ||
      (e.customerName ?? '').toLowerCase().includes(q)
    )
  })

  const totalConverted = filteredEstimates.length
  const totalEstimatedValue = filteredEstimates.reduce((sum, e) => sum + (Number(e.estimatedValue) || 0), 0)
  const totalOrderValue = filteredEstimates.reduce((sum, e) => sum + (Number(e.finalOrderValue) || 0), 0)
  const avgConversionTime = totalConverted > 0 ? filteredEstimates.reduce((sum, e) => sum + (Number(e.conversionTime) || 0), 0) / totalConverted : 0
  const conversionRate = totalEstimatedValue > 0 ? ((totalOrderValue - totalEstimatedValue) / totalEstimatedValue) * 100 : 0

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`px-4 py-2 border rounded-lg flex items-center gap-2 ${
              showFilters
                ? 'text-blue-700 bg-blue-50 border-blue-300'
                : 'text-gray-700 bg-white border-gray-300 hover:bg-gray-50'
            }`}
          >
            <Filter className="h-4 w-4" />
            Filter
          </button>
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="mb-3 rounded-lg border border-gray-200 bg-white px-3 py-2 flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All</option>
            <option value="order-confirmed">Order Confirmed</option>
            <option value="in-production">In Production</option>
            <option value="partial-delivered">Partial Delivered</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Converted Orders</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalConverted}</p>
              <p className="text-xs text-gray-600 mt-1">This month</p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Order Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">₹{(totalOrderValue / 10000000).toFixed(2)}Cr</p>
              <p className="text-xs text-gray-600 mt-1">Total revenue</p>
            </div>
            <DollarSign className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Value Uplift</p>
              <p className={`text-xl font-semibold mt-1 ${getVarianceColor(conversionRate)}`}>
                {conversionRate > 0 ? '+' : ''}{conversionRate.toFixed(1)}%
              </p>
              <p className="text-xs text-gray-600 mt-1">vs estimates</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Conversion Time</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgConversionTime.toFixed(0)}</p>
              <p className="text-xs text-gray-600 mt-1">days</p>
            </div>
            <Calendar className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Converted Estimates Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Converted Estimates</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search orders..."
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Estimate → Order</th>
                <th>Customer</th>
                <th>Estimate Value</th>
                <th>Order Value</th>
                <th>Variance</th>
                <th>Conversion</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">
                    Loading converted estimates...
                  </td>
                </tr>
              ) : filteredEstimates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">
                    No converted estimates found.
                  </td>
                </tr>
              ) : (
                filteredEstimates.map((estimate) => (
                <tr key={estimate.id}>
                  <td>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-blue-600">{estimate.estimateNumber}</p>
                        <span className="text-gray-400">→</span>
                        <p className="font-medium text-green-600">{estimate.orderNumber}</p>
                      </div>
                      <p className="text-gray-900 mt-1">{estimate.projectName}</p>
                      <p className="text-xs text-gray-600 mt-1">{estimate.category} • {estimate.items} items</p>
                    </div>
                  </td>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{estimate.customerName}</p>
                      <p className="text-xs text-gray-600 mt-1">{estimate.contactPerson}</p>
                    </div>
                  </td>
                  <td>
                    <p className="font-medium text-gray-600">₹{((Number(estimate.estimatedValue) || 0) / 100000).toFixed(2)}L</p>
                  </td>
                  <td>
                    <p className="font-semibold text-green-600">₹{((Number(estimate.finalOrderValue) || 0) / 100000).toFixed(2)}L</p>
                  </td>
                  <td>
                    <div>
                      <p className={`font-semibold ${getVarianceColor(estimate.variance)}`}>
                        {estimate.variance > 0 ? '+' : ''}₹{(Math.abs(estimate.variance) / 1000).toFixed(0)}K
                      </p>
                      <p className={`text-xs ${getVarianceColor(estimate.variance)}`}>
                        {estimate.variancePercent > 0 ? '+' : ''}{Number(estimate.variancePercent ?? 0).toFixed(1)}%
                      </p>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-900">{estimate.conversionTime} days</span>
                    </div>
                    <p className="text-xs text-gray-600 mt-1">{estimate.convertedDate}</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(estimate.status)}`}>
                      {(estimate.status ?? '').toUpperCase().replace('-', ' ')}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleView(estimate.id)}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleView(estimate.id)}
                        className="h-7 w-7"
                        title="Open Order"
                      >
                        <ExternalLink />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleExportRow(estimate.id)}
                        className="h-7 w-7"
                        title="Export PDF"
                      >
                        <FileText />
                      </Button>
                    </div>
                  </td>
                </tr>
                ))
              )}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  )
}
