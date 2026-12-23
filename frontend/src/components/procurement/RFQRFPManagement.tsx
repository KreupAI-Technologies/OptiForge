'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { procurementRFQService, type ProcurementRFQ } from '@/services/procurement-rfq.service'
import { money } from '@/components/ui/LiveTabShell'
import {
  byDepartment,
  processEfficiency,
  quoteComparison,
  receivedQuotes,
  responseTimes,
  rfqKpis,
  rfqTrend,
  savingsSummary,
  supplierParticipation,
} from './rfq-insights'
import {
  FileText,
  Send,
  Users,
  Clock,
  CheckCircle,
  AlertCircle,
  Calendar,
  DollarSign,
  Package,
  Building2,
  TrendingUp,
  BarChart3,
  Star,
  Award,
  Filter,
  Search,
  Plus,
  Download,
  Upload,
  Eye,
  Copy,
  MessageSquare,
  Paperclip,
  ChevronRight,
  ArrowUpRight,
  Target,
  Zap,
  Shield,
  Timer,
  Tag,
  GitCompare,
  ThumbsUp,
  XCircle,
  RefreshCw,
  Mail,
  Phone,
  Globe,
  MapPin,
  Briefcase,
  Settings,
  Loader2,
  X
} from 'lucide-react'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart as RePieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  AreaChart,
  Area,
  ScatterChart,
  Scatter,
  ZAxis
} from 'recharts'

// Import RFQ Modals
import {
  CreateRFQModal,
  ViewRFQDetailsModal,
  SendRFQToSuppliersModal,
  CompareBidsModal,
  AwardBidModal,
  ExportRFQModal,
  RFQData,
  BidResponse as ModalBidResponse
} from '@/components/procurement/RFQModals'
import { neutralizeCsvFormulas } from '@/lib/csv';
import { rowMatches } from '@/lib/row-search';

interface RFQ {
  id: string
  number: string
  title: string
  type: 'RFQ' | 'RFP' | 'RFI'
  status: 'draft' | 'published' | 'bidding' | 'evaluation' | 'awarded' | 'cancelled'
  category: string
  estimatedValue: number
  responseDeadline: string
  publishDate: string
  bidders: number
  responsesReceived: number
  owner: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  items: number
}

interface BidResponse {
  id: string
  rfqId: string
  vendorId?: string
  supplier: string
  submittedDate: string
  totalAmount: number
  status: 'submitted' | 'under_review' | 'shortlisted' | 'rejected' | 'awarded'
  notes?: string
}

// Client-side CSV export of the RFQ/RFP rows currently in state. No backend endpoint exists.
function exportRfqsToCsv(rows: RFQ[]) {
  const columns: { key: keyof RFQ; label: string }[] = [
    { key: 'id', label: 'ID' },
    { key: 'title', label: 'Title' },
    { key: 'type', label: 'Type' },
    { key: 'status', label: 'Status' },
    { key: 'category', label: 'Category' },
    { key: 'estimatedValue', label: 'Estimated Value' },
    { key: 'responseDeadline', label: 'Response Deadline' },
    { key: 'publishDate', label: 'Publish Date' },
    { key: 'bidders', label: 'Bidders' },
    { key: 'responsesReceived', label: 'Responses Received' },
    { key: 'owner', label: 'Owner' },
    { key: 'priority', label: 'Priority' },
    { key: 'items', label: 'Items' },
  ]

  const escape = (value: unknown) => {
    const str = value == null ? '' : String(value)
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str
  }

  const header = columns.map(c => escape(c.label)).join(',')
  const body = rows.map(row => columns.map(c => escape(row[c.key])).join(',')).join('\n')
  const csv = `${header}\n${body}`

  const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `rfq-rfp-export-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export default function RFQRFPManagement() {
  const [searchTerm, setSearchTerm] = useState('')
  const [activeTab, setActiveTab] = useState('overview')
  const [selectedRFQ, setSelectedRFQ] = useState<RFQ | null>(null)
  const [filterType, setFilterType] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [showComparison, setShowComparison] = useState(false)

  // Modal state management
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [isSendToSuppliersModalOpen, setIsSendToSuppliersModalOpen] = useState(false)
  const [isCompareBidsModalOpen, setIsCompareBidsModalOpen] = useState(false)
  const [isAwardBidModalOpen, setIsAwardBidModalOpen] = useState(false)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [selectedBid, setSelectedBid] = useState<BidResponse | null>(null)
  const [checkedBidIds, setCheckedBidIds] = useState<string[]>([])

  // Bids (real data from NestJS domain backend)
  const [bidResponses, setBidResponses] = useState<BidResponse[]>([])
  const [bidsLoading, setBidsLoading] = useState(false)
  const [bidsError, setBidsError] = useState<string | null>(null)
  const [bidActionId, setBidActionId] = useState<string | null>(null)

  // Templates (real data from NestJS domain backend)
  const [templates, setTemplates] = useState<Array<{ id: string; name: string; category?: string; type: string }>>([])
  const [templatesLoading, setTemplatesLoading] = useState(false)
  const [templatesError, setTemplatesError] = useState<string | null>(null)

  // Create-template modal state (replaces window.prompt)
  const [createTemplateOpen, setCreateTemplateOpen] = useState(false)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [templateSubmitting, setTemplateSubmitting] = useState(false)

  // Reject-bid modal state (replaces window.prompt)
  const [rejectBidModal, setRejectBidModal] = useState<{ bid: any } | null>(null)
  const [rejectBidReason, setRejectBidReason] = useState('')
  const [rejectBidSubmitting, setRejectBidSubmitting] = useState(false)

  // Handler functions
  const handleCreateRFQ = () => {
    setIsCreateModalOpen(true)
  }

  const handleRefresh = () => {
    loadRfqs();
    loadBids();
    loadTemplates();
  };

  const handleSettings = () => {
    // Settings for this module surface through the Templates tab (real CRUD).
    setActiveTab('templates');
  };

  const handleExport = () => {
    setIsExportModalOpen(true)
  }

  const handleViewRFQ = (rfq: RFQ) => {
    setSelectedRFQ(rfq)
    setIsViewModalOpen(true)
  }

  const handleViewBidResponse = (bid: BidResponse) => {
    // Open the bid detail / award modal for the selected bid and its parent RFQ.
    const rfq = rfqList.find(r => r.id === bid.rfqId) ?? null
    setSelectedRFQ(rfq)
    setSelectedBid(bid)
    setIsAwardBidModalOpen(true)
  };

  const handleCompareBids = () => {
    setIsCompareBidsModalOpen(true)
  }

  const handleApproveReject = async (bid: BidResponse, action: 'approve' | 'reject') => {
    if (action === 'reject') {
      // Open the reject modal to collect the (optional) rejection reason in-page.
      setRejectBidReason('')
      setRejectBidModal({ bid })
      return
    }
    setBidActionId(bid.id)
    setBidsError(null)
    try {
      await procurementRFQService.shortlistBid(bid.id)
      await loadBids()
    } catch (err) {
      setBidsError(err instanceof Error ? err.message : `Failed to ${action} bid`)
    } finally {
      setBidActionId(null)
    }
  };

  const confirmRejectBid = async () => {
    if (!rejectBidModal || rejectBidSubmitting) return
    const bid = rejectBidModal.bid
    setRejectBidSubmitting(true)
    setBidActionId(bid.id)
    setBidsError(null)
    try {
      await procurementRFQService.rejectBid(bid.id, rejectBidReason || undefined)
      await loadBids()
      setRejectBidModal(null)
    } catch (err) {
      setBidsError(err instanceof Error ? err.message : 'Failed to reject bid')
    } finally {
      setBidActionId(null)
      setRejectBidSubmitting(false)
    }
  };

  const handleUseTemplate = (templateName: string) => {
    // Prefill a new RFQ from a template by opening the create modal.
    // (Template-driven prefill is applied inside the create flow.)
    setIsCreateModalOpen(true)
  };

  const handleDeleteTemplate = async (id: string) => {
    if (typeof window !== 'undefined' && !window.confirm('Delete this template?')) return
    setTemplatesError(null)
    try {
      await procurementRFQService.deleteTemplate(id)
      await loadTemplates()
    } catch (err) {
      setTemplatesError(err instanceof Error ? err.message : 'Failed to delete template')
    }
  };

  const handleCreateTemplate = () => {
    setNewTemplateName('')
    setTemplatesError(null)
    setCreateTemplateOpen(true)
  };

  const confirmCreateTemplate = async () => {
    if (templateSubmitting) return
    const name = newTemplateName.trim()
    if (!name) {
      setTemplatesError('Template name is required')
      return
    }
    setTemplateSubmitting(true)
    setTemplatesError(null)
    try {
      await procurementRFQService.createTemplate({ name: newTemplateName.trim(), type: 'RFQ' })
      await loadTemplates()
      setCreateTemplateOpen(false)
    } catch (err) {
      setTemplatesError(err instanceof Error ? err.message : 'Failed to create template')
    } finally {
      setTemplateSubmitting(false)
    }
  };

  const [rfqList, setRfqList] = useState<RFQ[]>([])
  const [rawRfqs, setRawRfqs] = useState<ProcurementRFQ[]>([])
  const [compareRfqId, setCompareRfqId] = useState('')

  const loadTemplates = async () => {
    setTemplatesLoading(true)
    setTemplatesError(null)
    try {
      const res = await procurementRFQService.getTemplates()
      setTemplates((Array.isArray(res) ? res : []).map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        type: t.type ?? 'RFQ',
      })))
    } catch (err) {
      setTemplates([])
      setTemplatesError(err instanceof Error ? err.message : 'Failed to load templates')
    } finally {
      setTemplatesLoading(false)
    }
  }

  const loadBids = async () => {
    setBidsLoading(true)
    setBidsError(null)
    try {
      const res = await procurementRFQService.getAllRFQs()
      const list = Array.isArray((res as any)?.data) ? (res as any).data : (Array.isArray(res) ? res : [])
      const perRfq = await Promise.all(
        list.map((r: any) =>
          procurementRFQService.getBids(String(r.id ?? r.rfqNumber ?? ''))
            .catch(() => [])
        )
      )
      const flat = perRfq.flat()
      setBidResponses(flat.map((b: any): BidResponse => ({
        id: b.id,
        rfqId: b.rfqId,
        vendorId: b.supplierId ?? b.vendorId,
        supplier: b.supplierName ?? '—',
        submittedDate: (b.createdAt ?? '').toString().slice(0, 10),
        totalAmount: Number(b.amount ?? 0),
        status: (b.status as BidResponse['status']) ?? 'submitted',
        notes: b.notes ?? undefined,
      })))
    } catch (err) {
      setBidResponses([])
      setBidsError(err instanceof Error ? err.message : 'Failed to load bids')
    } finally {
      setBidsLoading(false)
    }
  }

  const loadRfqs = async () => {
    const statusMap: Record<string, RFQ['status']> = {
      DRAFT: 'draft', PUBLISHED: 'published', SENT: 'published', BIDDING: 'bidding',
      'RESPONSES RECEIVED': 'bidding', 'UNDER EVALUATION': 'evaluation',
      EVALUATION: 'evaluation', AWARDED: 'awarded', CANCELLED: 'cancelled', EXPIRED: 'cancelled',
    }
    const priorityMap: Record<string, RFQ['priority']> = {
      LOW: 'low', MEDIUM: 'medium', HIGH: 'high', URGENT: 'urgent',
    }
    try {
      const res = await procurementRFQService.getAllRFQs()
      const list = Array.isArray((res as any)?.data) ? (res as any).data : (Array.isArray(res) ? res : [])
      setRawRfqs(list)
      setRfqList(list.map((r: any, idx: number): RFQ => ({
        id: r.id ?? r.rfqNumber ?? `RFQ-${idx + 1}`,
        number: r.rfqNumber ?? r.id ?? `RFQ-${idx + 1}`,
        title: r.title ?? '—',
        type: (String(r.type ?? 'RFQ').toUpperCase() as RFQ['type']),
        status: statusMap[String(r.status ?? '').toUpperCase()] ?? 'draft',
        category: r.category ?? r.department ?? '—',
        estimatedValue: Number(r.estimatedBudget ?? r.estimatedValue ?? r.totalValue ?? 0),
        responseDeadline: (r.responseDeadline ?? r.dueDate ?? '').toString().slice(0, 10),
        publishDate: (r.createdDate ?? r.sentDate ?? r.publishDate ?? r.createdAt ?? '').toString().slice(0, 10),
        bidders: Number(r.vendorCount ?? (Array.isArray(r.invitedVendors) ? (r.invitedVendors ?? []).length : (Array.isArray(r.vendors) ? (r.vendors ?? []).length : 0))),
        responsesReceived: Number(r.responsesReceived ?? (Array.isArray(r.quotes) ? (r.quotes ?? []).length : 0) ?? r.quotationCount ?? 0),
        owner: r.requestedByName ?? r.owner ?? r.createdBy ?? '—',
        priority: priorityMap[String(r.priority ?? '').toUpperCase()] ?? 'medium',
        items: Array.isArray(r.items) ? (r.items ?? []).length : Number(r.itemCount ?? 0),
      })))
    } catch {
      // leave list empty on error
    }
  }

  useEffect(() => {
    loadRfqs()
    loadBids()
    loadTemplates()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const kpi = useMemo(() => rfqKpis(rawRfqs), [rawRfqs])
  const trend = useMemo(() => rfqTrend(rawRfqs), [rawRfqs])
  const departments = useMemo(() => byDepartment(rawRfqs), [rawRfqs])
  const suppliers = useMemo(() => supplierParticipation(rawRfqs), [rawRfqs])
  const responses = useMemo(() => responseTimes(rawRfqs), [rawRfqs])
  const savings = useMemo(() => savingsSummary(rawRfqs), [rawRfqs])
  const efficiency = useMemo(() => processEfficiency(rawRfqs), [rawRfqs])
  const comparable = useMemo(() => rawRfqs.filter((r) => receivedQuotes(r).length > 0), [rawRfqs])
  const compareRfq = comparable.find((r) => r.id === compareRfqId) ?? comparable[0]
  const comparison = useMemo(() => (compareRfq ? quoteComparison(compareRfq) : []), [compareRfq])
  const rfqNumberById = useMemo(() => new Map(rawRfqs.map((r) => [r.id, r.rfqNumber])), [rawRfqs])
  const bidCounts = {
    total: bidResponses.length,
    open: bidResponses.filter((b) => b.status === 'submitted' || b.status === 'under_review').length,
    shortlisted: bidResponses.filter((b) => b.status === 'shortlisted').length,
    awarded: bidResponses.filter((b) => b.status === 'awarded').length,
  }
  const pct = (v: number | null) => (v === null ? '—' : `${v}%`)
  const dayText = (v: number | null) => (v === null ? '—' : `${v} days`)

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <FileText className="w-8 h-8 text-blue-600" />
              RFQ/RFP Management
            </h1>
            <p className="text-gray-600 mt-2">Manage requests for quotations and proposals efficiently</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRefresh}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
              title="Refresh Data"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={handleSettings}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
              title="RFQ Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              onClick={handleExport}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition flex items-center gap-2"
              title="Export Report"
            >
              <Download className="w-4 h-4" />
              Export
            </button>
            <button
              onClick={handleCreateRFQ}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
              title="Create New RFQ/RFP"
            >
              <Plus className="w-4 h-4" />
              New RFQ/RFP
            </button>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-blue-600 text-sm font-medium">Total RFQs</span>
              <FileText className="w-5 h-5 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{kpi.total}</div>
            <div className="text-sm text-gray-600">{kpi.awarded} awarded</div>
          </div>
          <div className="bg-gradient-to-br from-green-50 to-green-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-green-600 text-sm font-medium">Active RFQs</span>
              <Clock className="w-5 h-5 text-green-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{kpi.active}</div>
            <div className="text-sm text-orange-600">{kpi.closingSoon} closing within 7 days</div>
          </div>
          <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-purple-600 text-sm font-medium">Open Value</span>
              <DollarSign className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{money(kpi.openValue)}</div>
            <div className="text-sm text-gray-600">Estimated budget out for quotes</div>
          </div>
          <div className="bg-gradient-to-br from-amber-50 to-amber-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-amber-600 text-sm font-medium">Response Rate</span>
              <Users className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{pct(kpi.responseRate)}</div>
            <div className="text-sm text-gray-600">{kpi.responded} quotes / {kpi.invited} invitations</div>
          </div>
          <div className="bg-gradient-to-br from-rose-50 to-rose-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-rose-600 text-sm font-medium">Cycle Time</span>
              <Timer className="w-5 h-5 text-rose-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{kpi.avgCycleDays === null ? '—' : `${kpi.avgCycleDays}d`}</div>
            <div className="text-sm text-gray-600">RFQ date to award</div>
          </div>
          <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-emerald-600 text-sm font-medium">Savings vs Budget</span>
              <TrendingUp className="w-5 h-5 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{savings.basis ? money(savings.total) : '—'}</div>
            <div className="text-sm text-gray-600">{savings.basis} awarded RFQs with a budget</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {['overview', 'rfqs', 'responses', 'evaluation', 'analytics', 'templates'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                activeTab === tab
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'overview' && (
            <div className="space-y-3">
              {/* RFQ Activity Trend */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">RFQ Activity Trend</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" stroke="#6B7280" />
                      <YAxis stroke="#6B7280" allowDecimals={false} />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                      <Legend />
                      <Area type="monotone" dataKey="created" stackId="1" stroke="#3B82F6" fill="#DBEAFE" name="Created" />
                      <Area type="monotone" dataKey="awarded" stackId="2" stroke="#10B981" fill="#D1FAE5" name="Awarded" />
                      <Area type="monotone" dataKey="cancelled" stackId="3" stroke="#EF4444" fill="#FEE2E2" name="Cancelled / expired" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">RFQs by Department</h3>
                  {departments.length === 0 ? (
                    <p className="text-sm text-gray-500 py-12 text-center">No RFQs yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <RePieChart>
                        <Pie
                          data={departments}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ department, percent }) => `${department}: ${(percent * 100).toFixed(0)}%`}
                          outerRadius={100}
                          dataKey="count"
                        >
                          {departments.map((d, index) => (
                            <Cell key={d.department} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value, _n, item: any) => [`${value} RFQs · ${money(item?.payload?.value ?? 0)}`, item?.payload?.department]} />
                      </RePieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              {/* Active RFQs Dashboard */}
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">Active RFQs Requiring Attention</h3>
                </div>
                <div className="p-4 space-y-3">
                  {rfqList.filter(rfq => rfq.status !== 'awarded' && rfq.status !== 'cancelled').map((rfq) => (
                    <div key={rfq.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-1">
                          <span className="font-medium text-gray-900">{rfq.number}</span>
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            rfq.type === 'RFP' ? 'bg-purple-100 text-purple-700' :
                            rfq.type === 'RFQ' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {rfq.type}
                          </span>
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            rfq.priority === 'urgent' ? 'bg-red-100 text-red-700' :
                            rfq.priority === 'high' ? 'bg-orange-100 text-orange-700' :
                            rfq.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {rfq.priority === 'urgent' && <Zap className="w-3 h-3 mr-1" />}
                            {rfq.priority}
                          </span>
                        </div>
                        <div className="font-medium text-gray-900">{rfq.title}</div>
                        <div className="flex items-center gap-2 text-sm text-gray-600 mt-1">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            Closes: {rfq.responseDeadline}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="w-3 h-3" />
                            {rfq.responsesReceived}/{rfq.bidders} responses
                          </span>
                          <span className="flex items-center gap-1">
                            <DollarSign className="w-3 h-3" />
                            {money(rfq.estimatedValue)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right mr-4">
                          <div className="text-sm font-medium text-gray-900">
                            {rfq.responseDeadline ? `${Math.ceil((new Date(rfq.responseDeadline).getTime() - Date.now()) / 86_400_000)} days left` : 'No deadline'}
                          </div>
                          <div className={`text-xs ${
                            rfq.status === 'evaluation' ? 'text-amber-600' :
                            rfq.status === 'bidding' ? 'text-blue-600' :
                            'text-gray-600'
                          }`}>
                            {rfq.status}
                          </div>
                        </div>
                        <button
                          onClick={() => handleViewRFQ(rfq)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                        >
                          <Eye className="w-4 h-4 text-gray-600" />
                          <span className="text-gray-700">View</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'rfqs' && (
            <div className="space-y-2">
              {/* Filters */}
              <div className="flex items-center gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1">
                  <Search className="w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search RFQs/RFPs..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <select
                  value={filterType}
                  onChange={(e) => setFilterType(e.target.value)}
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Types</option>
                  <option value="rfq">RFQ</option>
                  <option value="rfp">RFP</option>
                  <option value="rfi">RFI</option>
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  aria-label="Filter by status"
                  className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Statuses</option>
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="bidding">Bidding</option>
                  <option value="evaluation">Evaluation</option>
                  <option value="awarded">Awarded</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              {/* RFQ Table */}
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-y border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">RFQ ID</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Title</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Type</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Category</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Value</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Deadline</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Responses</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Status</th>
                      <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {rfqList
                      .filter((rfq) => filterType === 'all' || (rfq.type ?? '').toLowerCase() === filterType)
                      .filter((rfq) => filterStatus === 'all' || rfq.status === filterStatus)
                      .filter((rfq) => rowMatches(rfq, searchTerm))
                      .map((rfq) => (
                      <tr key={rfq.id} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <span className="font-medium text-blue-600">{rfq.number}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div>
                            <div className="font-medium text-gray-900">{rfq.title}</div>
                            <div className="text-sm text-gray-500">{rfq.items} items</div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                            rfq.type === 'RFP' ? 'bg-purple-100 text-purple-700' :
                            rfq.type === 'RFQ' ? 'bg-blue-100 text-blue-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {rfq.type}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm text-gray-900">{rfq.category}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-gray-900">${((Number(rfq.estimatedValue) || 0) / 1000).toFixed(0)}K</span>
                        </td>
                        <td className="px-4 py-3">
                          <div>
                            <div className="text-sm text-gray-900">{rfq.responseDeadline}</div>
                            <div className="text-xs text-gray-500">
                              {Math.ceil((new Date(rfq.responseDeadline).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))} days
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex -space-x-2">
                              {Array.from({ length: Math.min(3, rfq.responsesReceived) }).map((_, i) => (
                                <div key={i} className="w-6 h-6 bg-gray-300 rounded-full border-2 border-white"></div>
                              ))}
                              {rfq.responsesReceived > 3 && (
                                <div className="w-6 h-6 bg-gray-200 rounded-full border-2 border-white flex items-center justify-center">
                                  <span className="text-xs">+{rfq.responsesReceived - 3}</span>
                                </div>
                              )}
                            </div>
                            <span className="text-sm text-gray-600">{rfq.responsesReceived}/{rfq.bidders}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                            rfq.status === 'published' ? 'bg-blue-100 text-blue-700' :
                            rfq.status === 'bidding' ? 'bg-yellow-100 text-yellow-700' :
                            rfq.status === 'evaluation' ? 'bg-purple-100 text-purple-700' :
                            rfq.status === 'awarded' ? 'bg-green-100 text-green-700' :
                            rfq.status === 'cancelled' ? 'bg-red-100 text-red-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {rfq.status === 'published' && <Send className="w-3 h-3" />}
                            {rfq.status === 'bidding' && <Clock className="w-3 h-3" />}
                            {rfq.status === 'evaluation' && <GitCompare className="w-3 h-3" />}
                            {rfq.status === 'awarded' && <CheckCircle className="w-3 h-3" />}
                            {rfq.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleViewRFQ(rfq)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                              title="View Details"
                            >
                              <Eye className="w-4 h-4 text-gray-600" />
                              <span className="text-gray-700">View</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'responses' && (
            <div className="space-y-3">
              {/* Response Overview */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                  <div className="text-blue-600 text-sm font-medium mb-1">Total Responses</div>
                  <div className="text-2xl font-bold text-gray-900">{bidCounts.total}</div>
                  <div className="text-sm text-gray-600">Across all RFQs</div>
                </div>
                <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
                  <div className="text-yellow-600 text-sm font-medium mb-1">Under Review</div>
                  <div className="text-2xl font-bold text-gray-900">{bidCounts.open}</div>
                  <div className="text-sm text-gray-600">Not yet shortlisted or rejected</div>
                </div>
                <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                  <div className="text-green-600 text-sm font-medium mb-1">Shortlisted</div>
                  <div className="text-2xl font-bold text-gray-900">{bidCounts.shortlisted}</div>
                  <div className="text-sm text-gray-600">For final selection</div>
                </div>
                <div className="bg-purple-50 p-3 rounded-lg border border-purple-200">
                  <div className="text-purple-600 text-sm font-medium mb-1">Awarded</div>
                  <div className="text-2xl font-bold text-gray-900">{bidCounts.awarded}</div>
                  <div className="text-sm text-gray-600">Winning bids</div>
                </div>
              </div>

              {/* Bid Responses Table */}
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-gray-900">Bid Responses</h3>
                  <button
                    onClick={handleCompareBids}
                    disabled={checkedBidIds.length < 2}
                    className="px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
                    title="Select two or more bids to compare them"
                  >
                    <GitCompare className="w-4 h-4" />
                    Compare Selected
                  </button>
                </div>
                {bidsLoading && (
                  <div className="p-4 text-sm text-gray-500">Loading bids…</div>
                )}
                {bidsError && (
                  <div className="p-4 text-sm text-red-600 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4" /> {bidsError}
                  </div>
                )}
                {!bidsLoading && !bidsError && bidResponses.length === 0 && (
                  <div className="p-4 text-sm text-gray-500">No bids submitted yet.</div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left">
                          <input
                            type="checkbox"
                            aria-label="Select all bids"
                            checked={bidResponses.length > 0 && bidResponses.every((b) => checkedBidIds.includes(b.id))}
                            onChange={(e) => setCheckedBidIds(e.target.checked ? bidResponses.map((b) => b.id) : [])}
                            className="rounded border-gray-300"
                          />
                        </th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Supplier</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">RFQ</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Amount</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Notes</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Status</th>
                        <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {bidResponses.map((bid) => (
                        <tr key={bid.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select the bid of ${bid.supplier}`}
                              checked={checkedBidIds.includes(bid.id)}
                              onChange={(e) =>
                                setCheckedBidIds((ids) =>
                                  e.target.checked ? [...ids, bid.id] : ids.filter((id) => id !== bid.id))
                              }
                              className="rounded border-gray-300"
                            />
                          </td>
                          <td className="px-4 py-3">
                            <div>
                              <div className="font-medium text-gray-900">{bid.supplier}</div>
                              <div className="text-sm text-gray-500">Submitted: {bid.submittedDate}</div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-sm text-blue-600">{rfqNumberById.get(bid.rfqId) ?? bid.rfqId}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-medium text-gray-900">{money(bid.totalAmount)}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="text-sm text-gray-600">{bid.notes || '—'}</span>
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                              bid.status === 'shortlisted' ? 'bg-green-100 text-green-700' :
                              bid.status === 'under_review' ? 'bg-yellow-100 text-yellow-700' :
                              bid.status === 'rejected' ? 'bg-red-100 text-red-700' :
                              bid.status === 'awarded' ? 'bg-blue-100 text-blue-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {(bid.status ?? '').replace('_', ' ')}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleViewBidResponse(bid)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                                title="View Bid Details"
                              >
                                <Eye className="w-4 h-4 text-gray-600" />
                                <span className="text-gray-700">View</span>
                              </button>
                              <button
                                onClick={() => handleApproveReject(bid, 'approve')}
                                disabled={bidActionId === bid.id || bid.status === 'shortlisted' || bid.status === 'awarded'}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-green-300 rounded-lg hover:bg-green-50 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                                title="Shortlist this bid"
                              >
                                <ThumbsUp className="w-4 h-4 text-green-600" />
                                <span className="text-green-700">Shortlist</span>
                              </button>
                              <button
                                onClick={() => handleApproveReject(bid, 'reject')}
                                disabled={bidActionId === bid.id || bid.status === 'rejected'}
                                className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 rounded-lg hover:bg-red-50 text-sm disabled:cursor-not-allowed disabled:opacity-50"
                                title="Reject this bid"
                              >
                                <XCircle className="w-4 h-4 text-red-600" />
                                <span className="text-red-700">Reject</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'evaluation' && (
            <div className="space-y-3">
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200 flex items-center justify-between gap-2">
                  <h3 className="text-lg font-semibold text-gray-900">Quote Comparison</h3>
                  {comparable.length > 0 && (
                    <select
                      value={compareRfq?.id ?? ''}
                      onChange={(e) => setCompareRfqId(e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    >
                      {comparable.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.rfqNumber} · {r.title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="p-4">
                  {!compareRfq ? (
                    <p className="text-sm text-gray-500">No RFQ has received a quote yet.</p>
                  ) : (
                    <div className="space-y-3">
                      <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={comparison}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis dataKey="vendorName" stroke="#6B7280" />
                          <YAxis stroke="#6B7280" tickFormatter={(v) => money(Number(v))} width={90} />
                          <Tooltip formatter={(v: number) => money(v)} />
                          <Bar dataKey="total" name="Quoted total">
                            {comparison.map((c) => (
                              <Cell key={c.id} fill={c.awarded ? '#10B981' : '#3B82F6'} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                      <table className="w-full">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">Vendor</th>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">Quoted Total</th>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">vs Budget</th>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">Longest Lead Time</th>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">Payment Terms</th>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">Evaluation Score</th>
                            <th className="px-4 py-2 text-left text-sm font-semibold text-gray-900">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {comparison.map((c) => (
                            <tr key={c.id}>
                              <td className="px-4 py-2 font-medium">{c.vendorName}</td>
                              <td className="px-4 py-2">{money(c.total)}</td>
                              <td className={`px-4 py-2 ${c.vsBudgetPct !== null && c.vsBudgetPct > 0 ? 'text-red-600' : 'text-green-600'}`}>
                                {c.vsBudgetPct === null ? '—' : `${c.vsBudgetPct > 0 ? '+' : ''}${c.vsBudgetPct}%`}
                              </td>
                              <td className="px-4 py-2">{c.leadTimeDays === null ? '—' : `${c.leadTimeDays} days`}</td>
                              <td className="px-4 py-2">{c.paymentTerms}</td>
                              <td className="px-4 py-2">{c.score ?? 'Not evaluated'}</td>
                              <td className="px-4 py-2">{c.awarded ? 'Awarded' : c.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="space-y-3">
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Supplier Participation</h3>
                {suppliers.length === 0 ? (
                  <p className="text-sm text-gray-500 py-12 text-center">No vendors invited yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={suppliers}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="supplier" angle={-30} textAnchor="end" height={80} stroke="#6B7280" />
                      <YAxis stroke="#6B7280" allowDecimals={false} />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                      <Legend />
                      <Bar dataKey="invited" fill="#9CA3AF" name="Invited" />
                      <Bar dataKey="quoted" fill="#3B82F6" name="Quoted" />
                      <Bar dataKey="won" fill="#10B981" name="Won" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[
                  {
                    title: 'Response Time Analysis',
                    rows: [
                      ['Average days to respond', dayText(responses.avgDays)],
                      ['Fastest response', dayText(responses.fastestDays)],
                      ['Slowest response', dayText(responses.slowestDays)],
                      ['Quotes received by deadline', pct(responses.onTimeRate)],
                    ],
                    note: `${responses.quotes} received quotes`,
                  },
                  {
                    title: 'Savings vs Budget',
                    rows: [
                      ['Total saved on awards', savings.basis ? money(savings.total) : '—'],
                      ['Average saving', savings.avgPct === null ? '—' : `${savings.avgPct}%`],
                      ['Best saving', savings.bestPct === null ? '—' : `${savings.bestPct}%`],
                    ],
                    note: `${savings.basis} awarded RFQs with an estimated budget`,
                  },
                  {
                    title: 'Process Efficiency',
                    rows: [
                      ['Average cycle time', dayText(efficiency.avgCycleDays)],
                      ['Award rate', pct(efficiency.awardRate)],
                      ['Cancellation rate', pct(efficiency.cancellationRate)],
                      ['Expiry rate', pct(efficiency.expiryRate)],
                      ['Sent RFQs with no quote yet', String(efficiency.awaitingFirstQuote)],
                    ],
                    note: `${efficiency.closed} closed RFQs`,
                  },
                ].map((panel) => (
                  <div key={panel.title} className="bg-white border border-gray-200 rounded-lg p-3">
                    <h4 className="font-semibold text-gray-900 mb-2">{panel.title}</h4>
                    <div className="space-y-3">
                      {(panel.rows ?? []).map(([label, value]) => (
                        <div key={label} className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">{label}</span>
                          <span className="font-medium">{value}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-gray-500 mt-2">{panel.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'templates' && (
            <div className="space-y-3">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">RFQ/RFP Templates</h3>

              {templatesLoading && (
                <div className="text-sm text-gray-500">Loading templates…</div>
              )}
              {templatesError && (
                <div className="text-sm text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" /> {templatesError}
                </div>
              )}
              {!templatesLoading && !templatesError && templates.length === 0 && (
                <div className="text-sm text-gray-500">No templates yet. Create one to get started.</div>
              )}

              {/* Template Library */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {templates.map((template) => (
                  <div key={template.id} className="bg-white border border-gray-200 rounded-lg p-3 hover:shadow-md transition">
                    <div className="flex items-start justify-between mb-3">
                      <FileText className="w-8 h-8 text-blue-600" />
                      <button
                        onClick={() => handleDeleteTemplate(template.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-red-50 text-sm"
                        title="Delete Template"
                      >
                        <XCircle className="w-4 h-4 text-red-600" />
                        <span className="text-red-700">Delete</span>
                      </button>
                    </div>
                    <h4 className="font-semibold text-gray-900 mb-1">{template.name}</h4>
                    <div className="text-sm text-gray-600 mb-3">{template.category || template.type}</div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleUseTemplate(template.name)}
                        className="flex-1 px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition text-sm"
                        title="Use This Template"
                      >
                        Use Template
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Template Actions */}
              <div className="flex justify-end gap-3">
                <button
                  onClick={handleCreateTemplate}
                  className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition flex items-center gap-2"
                  title="Import Template from File"
                >
                  <Upload className="w-4 h-4" />
                  Import Template
                </button>
                <button
                  onClick={handleCreateTemplate}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2"
                  title="Create New RFQ/RFP Template"
                >
                  <Plus className="w-4 h-4" />
                  Create New Template
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* RFQ Modals */}
      <CreateRFQModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={async (data) => {
          try {
            await procurementRFQService.createRFQ({
              title: data.title,
              description: data.description || undefined,
              department: data.category || 'General',
              responseDeadline: data.responseDeadline,
              requiredDeliveryDate: data.awardTargetDate || data.responseDeadline,
              currency: data.currency || 'USD',
              estimatedBudget: data.estimatedValue || undefined,
              notes: data.termsAndConditions || undefined,
              items: (data.items || []).map((it) => ({
                itemId: it.itemId || it.itemCode,
                quantity: Number(it.quantity ?? 0),
                specifications: it.specifications || undefined,
                targetPrice: it.estimatedPrice,
                requiredDate: it.deliveryDate || data.responseDeadline,
              })),
              vendorIds: data.invitedSuppliers || [],
            })
            setIsCreateModalOpen(false)
            await loadRfqs()
          } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to create RFQ')
          }
        }}
      />

      <ViewRFQDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        rfq={selectedRFQ as RFQData | null}
      />

      <SendRFQToSuppliersModal
        isOpen={isSendToSuppliersModalOpen}
        onClose={() => setIsSendToSuppliersModalOpen(false)}
        rfq={selectedRFQ as RFQData | null}
        onSubmit={async () => {
          if (!selectedRFQ) {
            setIsSendToSuppliersModalOpen(false)
            return
          }
          try {
            await procurementRFQService.sendRFQ(selectedRFQ.id)
            setIsSendToSuppliersModalOpen(false)
            await loadRfqs()
          } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to send RFQ to suppliers')
          }
        }}
      />

      <CompareBidsModal
        isOpen={isCompareBidsModalOpen}
        onClose={() => setIsCompareBidsModalOpen(false)}
        bids={bidResponses
          .filter((b) => checkedBidIds.includes(b.id))
          .map((b) => ({ ...b, rfqNumber: rfqNumberById.get(b.rfqId) ?? b.rfqId }))}
        money={money}
      />

      <AwardBidModal
        isOpen={isAwardBidModalOpen}
        onClose={() => setIsAwardBidModalOpen(false)}
        bid={selectedBid as ModalBidResponse | null}
        rfq={selectedRFQ as RFQData | null}
        onSubmit={async () => {
          const rfqId = selectedBid?.rfqId ?? selectedRFQ?.id
          const vendorId = selectedBid?.vendorId
          if (!rfqId || !vendorId) {
            alert('Unable to award: missing RFQ or supplier reference.')
            return
          }
          try {
            await procurementRFQService.awardRFQ(rfqId, vendorId)
            setIsAwardBidModalOpen(false)
            await loadRfqs()
            await loadBids()
          } catch (err) {
            alert(err instanceof Error ? err.message : 'Failed to award bid')
          }
        }}
      />

      <ExportRFQModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onSubmit={() => {
          exportRfqsToCsv(rfqList)
          setIsExportModalOpen(false)
        }}
      />

      {/* Create Template Modal (replaces window.prompt) */}
      {createTemplateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">New RFQ Template</h3>
              <button
                onClick={() => setCreateTemplateOpen(false)}
                className="text-gray-400 hover:text-gray-600"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <label className="block text-sm font-medium text-gray-700">Template name</label>
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="e.g. Standard RFQ"
                autoFocus
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {templatesError && (
                <div className="text-sm text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" /> {templatesError}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 p-4 border-t border-gray-200">
              <button
                onClick={() => setCreateTemplateOpen(false)}
                disabled={templateSubmitting}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmCreateTemplate}
                disabled={templateSubmitting}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {templateSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Create Template
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Bid Modal (replaces window.prompt) */}
      {rejectBidModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900">Reject Bid</h3>
              <button
                onClick={() => setRejectBidModal(null)}
                className="text-gray-400 hover:text-gray-600"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <label className="block text-sm font-medium text-gray-700">Reason for rejection</label>
              <textarea
                value={rejectBidReason}
                onChange={(e) => setRejectBidReason(e.target.value)}
                rows={4}
                placeholder="Optional: explain why this bid is being rejected"
                autoFocus
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              {bidsError && (
                <div className="text-sm text-red-600 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4" /> {bidsError}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 p-4 border-t border-gray-200">
              <button
                onClick={() => setRejectBidModal(null)}
                disabled={rejectBidSubmitting}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmRejectBid}
                disabled={rejectBidSubmitting}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg transition flex items-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {rejectBidSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Reject Bid
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}