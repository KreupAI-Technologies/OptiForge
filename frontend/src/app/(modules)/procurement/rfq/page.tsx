'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Plus,
  Search,
  Filter,
  Send,
  Eye,
  Edit,
  Copy,
  Trash2,
  Download,
  Upload,
  FileText,
  Calendar,
  Clock,
  Building2,
  Package,
  DollarSign,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  XCircle,
  AlertCircle,
  MoreVertical,
  Mail,
  MessageSquare,
  Users,
  Award,
  BarChart3,
  ArrowUpDown,
  Zap,
  Target,
  RefreshCw,
  Edit2,
  GitCompare,
  ChevronLeft,
  ChevronRight,
  Loader2
} from 'lucide-react'
import { procurementRFQService, ProcurementRFQ as RFQServiceType, RFQStatus } from '@/services/procurement-rfq.service'
import { exportToCsv } from '@/lib/export'

interface RFQ {
  id: string
  rfqNumber: string
  title: string
  issueDate: string
  closingDate: string
  vendorsInvited: number
  quotesReceived: number
  category: 'raw_materials' | 'components' | 'services' | 'equipment' | 'consumables'
  estimatedValue: number
  status: 'draft' | 'issued' | 'quotes_received' | 'evaluated' | 'awarded' | 'cancelled'
  createdBy: string
  assignedTo: string
  description: string
  vendors: string[]
  responseTimeAvg?: number
}

export default function ProcurementRFQPage() {
  const router = useRouter()
  const [rfqs, setRfqs] = useState<RFQ[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')

  // Map service status to local status
  const mapStatus = (status: RFQStatus): RFQ['status'] => {
    const statusMap: Record<RFQStatus, RFQ['status']> = {
      'Draft': 'draft',
      'Sent': 'issued',
      'Responses Received': 'quotes_received',
      'Under Evaluation': 'evaluated',
      'Awarded': 'awarded',
      'Cancelled': 'cancelled',
      'Expired': 'cancelled'
    }
    return statusMap[status] || 'draft'
  }

  // Load RFQs from service
  const loadRFQs = async () => {
    try {
      setIsLoading(true)
      setError(null)

      const response = await procurementRFQService.getAllRFQs()

      const mappedRFQs: RFQ[] = (response.data ?? []).map(rfq => ({
        id: rfq.id,
        rfqNumber: rfq.rfqNumber,
        title: rfq.title,
        issueDate: rfq.createdDate,
        closingDate: rfq.responseDeadline,
        vendorsInvited: (rfq.invitedVendors ?? []).length,
        quotesReceived: (rfq.quotes ?? []).length,
        category: 'raw_materials' as const,
        estimatedValue: rfq.estimatedBudget || 0,
        status: mapStatus(rfq.status),
        createdBy: rfq.requestedByName,
        assignedTo: rfq.requestedByName,
        description: rfq.description || rfq.title,
        vendors: (rfq.invitedVendors ?? []).map(v => v.vendorName),
        responseTimeAvg: (rfq.quotes ?? []).length > 0 ? 5 : undefined
      }))

      setRfqs(mappedRFQs)
    } catch (err) {
      console.error('Error loading RFQs:', err)
      setError('Failed to load RFQs. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadRFQs()
  }, [])

  const filteredRFQs = rfqs.filter(rfq => {
    const matchesSearch = (rfq.rfqNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (rfq.title ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (rfq.createdBy ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || rfq.status === statusFilter
    const matchesCategory = categoryFilter === 'all' || rfq.category === categoryFilter
    return matchesSearch && matchesStatus && matchesCategory
  })


  const stats = {
    openRFQs: rfqs.filter(r => r.status === 'issued').length,
    quotesReceived: rfqs.reduce((sum, r) => sum + (Number(r.quotesReceived) || 0), 0),
    awarded: rfqs.filter(r => r.status === 'awarded').length,
    avgResponseTime: rfqs.filter(r => r.responseTimeAvg).length > 0
      ? Math.round(rfqs.filter(r => r.responseTimeAvg).reduce((sum, r) => sum + (r.responseTimeAvg || 0), 0) / rfqs.filter(r => r.responseTimeAvg).length)
      : 0
  }

  const getStatusBadge = (status: string) => {
    const badges = {
      draft: 'bg-gray-100 text-gray-800 border-gray-300',
      issued: 'bg-blue-100 text-blue-800 border-blue-300',
      quotes_received: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      evaluated: 'bg-purple-100 text-purple-800 border-purple-300',
      awarded: 'bg-green-100 text-green-800 border-green-300',
      cancelled: 'bg-red-100 text-red-800 border-red-300'
    }
    return badges[status as keyof typeof badges] || badges.draft
  }

  const formatStatus = (status: string) => {
    return status.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
  }

  const formatCategory = (category: string) => {
    return category.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(value)
  }

  const handleExport = () => {
    exportToCsv('procurement-rfqs', filteredRFQs as unknown as Record<string, unknown>[])
  }

  const handleView = (id: string) => {
    router.push(`/rfq/view/${id}`)
  }

  const handleEdit = (id: string) => {
    router.push(`/rfq/edit/${id}`)
  }

  const handleCompareQuotes = (id: string) => {
    router.push(`/procurement/rfq/${id}/compare`)
  }

  if (isLoading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-5 w-5 animate-spin text-purple-600" />
          <p className="mt-3 text-gray-600">Loading RFQs...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <span className="text-red-700">{error}</span>
            <Button
              variant="destructive"
              size="sm"
              onClick={loadRFQs}
              className="ml-auto"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Open RFQs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.openRFQs}</p>
              </div>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Quotes Received</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.quotesReceived}</p>
              </div>
              <Users className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Awarded</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.awarded}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Avg Response Time</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgResponseTime} days</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        {/* Filters and Actions */}
        <div className="bg-white rounded-lg p-3 border border-gray-100">
          <div className="flex flex-col lg:flex-row gap-2 items-center justify-between">
            <div className="flex-1 w-full lg:w-auto">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by RFQ number, title, or creator..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 w-full lg:w-auto">
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 pl-8 pr-8 appearance-none cursor-pointer rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="draft">Draft</option>
                  <option value="issued">Issued</option>
                  <option value="quotes_received">Quotes Received</option>
                  <option value="evaluated">Evaluated</option>
                  <option value="awarded">Awarded</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="h-8 pl-8 pr-8 appearance-none cursor-pointer rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Categories</option>
                  <option value="raw_materials">Raw Materials</option>
                  <option value="components">Components</option>
                  <option value="services">Services</option>
                  <option value="equipment">Equipment</option>
                  <option value="consumables">Consumables</option>
                </select>
              </div>

              <Button
                onClick={handleExport}
              >
                <Download />
                Export Report
              </Button>
            </div>
          </div>
        </div>

        {/* RFQ Table */}
        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  <th>
                    RFQ Number
                  </th>
                  <th>
                    Title
                  </th>
                  <th>
                    Issue Date
                  </th>
                  <th>
                    Closing Date
                  </th>
                  <th>
                    Vendors Invited
                  </th>
                  <th>
                    Quotes Received
                  </th>
                  <th>
                    Category
                  </th>
                  <th>
                    Estimated Value
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRFQs.map((rfq) => (
                  <tr key={rfq.id}>
                    <td>
                      <div className="flex items-center">
                        <div className="font-semibold text-gray-900">{rfq.rfqNumber}</div>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900 max-w-xs truncate">{rfq.title}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{rfq.issueDate}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{rfq.closingDate}</div>
                    </td>
                    <td>
                      <div className="text-gray-900 text-center">{rfq.vendorsInvited}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-blue-600 text-center">{rfq.quotesReceived}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{formatCategory(rfq.category)}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-gray-900">{formatCurrency(rfq.estimatedValue)}</div>
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getStatusBadge(rfq.status)}`}>
                        {formatStatus(rfq.status)}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleView(rfq.id)}
                          className="h-7 w-7"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(rfq.id)}
                          className="h-7 w-7"
                        >
                          <Edit2 />
                        </Button>
                        {rfq.quotesReceived > 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleCompareQuotes(rfq.id)}
                            className="h-7 w-7"
                          >
                            <GitCompare />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {/* Pagination */}
        </div>
      </div>
    </div>
  )
}
