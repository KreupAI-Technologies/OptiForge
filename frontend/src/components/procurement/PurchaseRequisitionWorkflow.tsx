'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
  purchaseRequisitionService,
  apiErrorMessage,
  type PurchaseRequisition,
} from '@/services/purchase-requisition.service'
import { money } from '@/components/ui/LiveTabShell'
import {
  performance,
  requisitionKpis,
  requisitionTrend,
  spendByDepartment,
  stageTimes,
  statusDistribution,
  topRequesters,
} from './requisition-insights'
import { exportToCsv } from '@/lib/export'
import ConvertRequisitionToPoModal from './ConvertRequisitionToPoModal'
import {
  FileText,
  Plus,
  Search,
  Filter,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  User,
  Calendar,
  DollarSign,
  Package,
  Building2,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  Upload,
  Download,
  Edit,
  Trash2,
  Eye,
  Send,
  RefreshCw,
  BarChart3,
  TrendingUp,
  ShoppingCart,
  Briefcase,
  Tag,
  MapPin,
  MessageSquare,
  Paperclip,
  AlertTriangle,
  CheckSquare,
  Settings,
  Copy,
  MoreVertical,
  Activity,
  Zap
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
  AreaChart,
  Area
} from 'recharts'
import {
  ApproveRejectModal,
  TrackStatusModal
} from '@/components/procurement/PurchaseRequisitionModals'

interface Requisition {
  id: string
  prNumber: string
  title: string
  requestor: string
  department: string
  date: string
  dueDate: string
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'draft' | 'pending' | 'approved' | 'rejected' | 'ordered' | 'received' | 'cancelled'
  totalAmount: number
  items: number
  approvalLevel: number
  currentApprover: string
  category: string
  supplier?: string
  lines: { name: string; quantity: number; unit: string; total: number }[]
}

export default function PurchaseRequisitionWorkflow() {
  const [activeTab, setActiveTab] = useState('requisitions')
  const [selectedRequisition, setSelectedRequisition] = useState<Requisition | null>(null)
  const [filterStatus, setFilterStatus] = useState('all')
  const [showNewRequisition, setShowNewRequisition] = useState(false)

  // Modal states
  const [isApproveRejectModalOpen, setIsApproveRejectModalOpen] = useState(false)
  const [isConvertToPOModalOpen, setIsConvertToPOModalOpen] = useState(false)
  const [isTrackStatusModalOpen, setIsTrackStatusModalOpen] = useState(false)
  const [approvalAction, setApprovalAction] = useState<'approve' | 'reject' | 'request_info'>('approve')
  const [actionMessage, setActionMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const [raw, setRaw] = useState<PurchaseRequisition[]>([])
  const [loaded, setLoaded] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [filterPriority, setFilterPriority] = useState('all')

  const [requisitions, setRequisitions] = useState<Requisition[]>([])

  const loadRequisitions = async () => {
    const statusMap: Record<string, Requisition['status']> = {
      DRAFT: 'draft', SUBMITTED: 'pending', PENDING_APPROVAL: 'pending',
      'PENDING APPROVAL': 'pending', APPROVED: 'approved',
      REJECTED: 'rejected', CONVERTED: 'ordered', 'CONVERTED TO PO': 'ordered',
      ORDERED: 'ordered', RECEIVED: 'received', CANCELLED: 'cancelled',
    }
    const priorityMap: Record<string, Requisition['priority']> = {
      LOW: 'low', MEDIUM: 'medium', HIGH: 'high', URGENT: 'urgent',
    }
    try {
      const res = await purchaseRequisitionService.getAllRequisitions()
      const list: PurchaseRequisition[] = Array.isArray(res?.data) ? res.data : []
      setRaw(list)
      setRequisitions(list.map((r: any, idx: number): Requisition => ({
        id: r.id ?? r.prNumber ?? `PR-${idx + 1}`,
        prNumber: r.prNumber ?? r.id ?? `PR-${idx + 1}`,
        title: r.title ?? '—',
        requestor: r.requestedByName ?? r.requestedBy ?? r.requestorName ?? '—',
        department: r.department ?? '—',
        date: (r.createdAt ?? r.requestDate ?? '').toString().slice(0, 10),
        dueDate: (r.requiredDate ?? '').toString().slice(0, 10),
        priority: priorityMap[String(r.priority ?? '').toUpperCase()] ?? 'medium',
        status: statusMap[String(r.status ?? '').toUpperCase()] ?? 'draft',
        totalAmount: Number(r.estimatedTotal ?? r.totalAmount ?? 0),
        items: Array.isArray(r.items) ? (r.items ?? []).length : Number(r.itemCount ?? 0),
        approvalLevel: Number(r.approvalLevel ?? 1),
        currentApprover: r.approvedByName ?? r.currentApprover ?? '—',
        category: r.projectName ?? r.department ?? '—',
        supplier: r.suggestedVendor ?? undefined,
        lines: (r.items ?? []).map((it: any) => ({
          name: it.itemName || it.description || it.itemCode || 'Item',
          quantity: Number(it.quantity) || 0,
          unit: it.unit ?? '',
          total: Number(it.estimatedTotalPrice) || 0,
        })),
      })))
    } catch (err) {
      setActionError(apiErrorMessage(err, 'Could not load requisitions.'))
    } finally {
      setLoaded(true)
    }
  }

  useEffect(() => {
    loadRequisitions()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const kpi = useMemo(() => requisitionKpis(raw), [raw])
  const trend = useMemo(() => requisitionTrend(raw), [raw])
  const statuses = useMemo(() => statusDistribution(raw), [raw])
  const stages = useMemo(() => stageTimes(raw), [raw])
  const byDepartment = useMemo(() => spendByDepartment(raw), [raw])
  const requesters = useMemo(() => topRequesters(raw), [raw])
  const perf = useMemo(() => performance(raw), [raw])

  const filteredRequisitions = requisitions.filter((r) => {
    const q = searchTerm.trim().toLowerCase()
    const matchesSearch =
      !q || [r.prNumber, r.title, r.requestor, r.department].some((v) => String(v).toLowerCase().includes(q))
    return (
      matchesSearch &&
      (filterStatus === 'all' || r.status === filterStatus) &&
      (filterPriority === 'all' || r.priority === filterPriority)
    )
  })

  const handleExport = () => {
    exportToCsv(
      'purchase-requisitions',
      filteredRequisitions.map((r) => ({
        prNumber: r.prNumber,
        title: r.title,
        requestor: r.requestor,
        department: r.department,
        date: r.date,
        dueDate: r.dueDate,
        priority: r.priority,
        status: r.status,
        totalAmount: r.totalAmount,
        items: r.items,
      })),
    )
  }

  return (
    <div className="p-3 space-y-2 bg-gray-50 min-h-screen">
      {actionError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}
      {actionMessage && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {actionMessage}
        </div>
      )}
      {/* Header */}
      <div className="bg-white rounded-lg p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
              Purchase Requisition Workflow
            </h1>
            <p className="text-gray-600 mt-2">Streamlined approval process for procurement requests</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              Export
            </Button>
            <Link
              href="/procurement/requisitions/add"
              className={buttonVariants()}
            >
              <Plus />
              New Requisition
            </Link>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Total Requisitions</span>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{kpi.total}</div>
            <div className="text-sm text-gray-600">{kpi.raisedThisMonth} raised this month</div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Pending Approval</span>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{kpi.pending}</div>
            <div className={`text-sm ${kpi.urgentPending || kpi.overduePending ? 'text-gray-600' : 'text-gray-600'}`}>
              {kpi.urgentPending} urgent · {kpi.overduePending} past required date
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Approved</span>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{kpi.approved}</div>
            <div className="text-sm text-gray-600">
              {kpi.approvalRate === null ? 'No decisions yet' : `${kpi.approvalRate}% approval rate`}
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Avg Decision Time</span>
              <Activity className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{kpi.avgDecisionDays === null ? '—' : `${kpi.avgDecisionDays}d`}</div>
            <div className="text-sm text-gray-600">Raised to approved or rejected</div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Approved Value</span>
              <DollarSign className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{money(kpi.approvedValueThisMonth)}</div>
            <div className="text-sm text-gray-600">This month · {money(kpi.pendingValue)} awaiting</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-lg">
          {['requisitions', 'workflow', 'analytics', 'approvals', 'settings'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                activeTab === tab
                  ? 'bg-white text-blue-600'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-3">
          {activeTab === 'requisitions' && (
            <div className="space-y-2">
              {/* Filters */}
              <div className="flex items-center gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search requisitions..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="draft">Draft</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="ordered">Ordered</option>
                </select>
                {showMoreFilters && (
                  <select
                    value={filterPriority}
                    onChange={(e) => setFilterPriority(e.target.value)}
                    className="h-8 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="all">All Priorities</option>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowMoreFilters((v) => !v)
                    if (showMoreFilters) setFilterPriority('all')
                  }}
                >
                  <Filter />
                  {showMoreFilters ? 'Fewer Filters' : 'More Filters'}
                </Button>
              </div>

              {/* Requisitions Table */}
              <div className="overflow-x-auto">
                <DataGrid search={false} emptyText={null}>
                  <thead>
                    <tr>
                      <th>Requisition ID</th>
                      <th>Title</th>
                      <th>Requestor</th>
                      <th>Amount</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Due Date</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRequisitions.map((req) => (
                      <tr key={req.id}>
                        <td>
                          <span className="font-medium text-blue-600">{req.prNumber}</span>
                        </td>
                        <td>
                          <div>
                            <div className="font-medium text-gray-900">{req.title}</div>
                            <div className="text-gray-500">{req.category} • {req.items} items</div>
                          </div>
                        </td>
                        <td>
                          <div>
                            <div className="font-medium text-gray-900">{req.requestor}</div>
                            <div className="text-gray-500">{req.department}</div>
                          </div>
                        </td>
                        <td>
                          <span className="font-medium text-gray-900">{money(req.totalAmount)}</span>
                        </td>
                        <td>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                            req.priority === 'urgent' ? 'bg-red-100 text-red-700' :
                            req.priority === 'high' ? 'bg-orange-100 text-orange-700' :
                            req.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {req.priority === 'urgent' && <Zap className="w-3 h-3 mr-1" />}
                            {req.priority}
                          </span>
                        </td>
                        <td>
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${
                            req.status === 'approved' ? 'bg-green-100 text-green-700' :
                            req.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                            req.status === 'rejected' ? 'bg-red-100 text-red-700' :
                            req.status === 'ordered' ? 'bg-blue-100 text-blue-700' :
                            req.status === 'received' ? 'bg-purple-100 text-purple-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {req.status === 'approved' && <CheckCircle className="w-3 h-3" />}
                            {req.status === 'pending' && <Clock className="w-3 h-3" />}
                            {req.status === 'rejected' && <XCircle className="w-3 h-3" />}
                            {req.status === 'ordered' && <ShoppingCart className="w-3 h-3" />}
                            {req.status}
                          </span>
                        </td>
                        <td>
                          <span className="text-gray-900">{req.dueDate}</span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setSelectedRequisition(req)
                                setIsTrackStatusModalOpen(true)
                              }}
                            >
                              <Eye />
                              <span className="text-gray-700">Track</span>
                            </Button>
                            {req.status === 'approved' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setSelectedRequisition(req)
                                  setIsConvertToPOModalOpen(true)
                                }}
                              >
                                <ShoppingCart />
                                <span className="text-green-700">Create PO</span>
                              </Button>
                            )}
                            <Link
                              href={`/procurement/requisitions/view/${req.id}`}
                              title="Open requisition"
                              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                            >
                              <MoreVertical />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>
          )}

          {activeTab === 'workflow' && (
            <div className="space-y-2">
              {/* Requisition lifecycle as it is enforced by the API */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Approval Workflow Process</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  {[
                    { label: 'Draft', hint: 'Raised by the requester', status: 'Draft' },
                    { label: 'Pending approval', hint: 'Any approver except the requester', status: 'Pending' },
                    { label: 'Approved', hint: 'Ready to become a PO', status: 'Approved' },
                    { label: 'Ordered', hint: 'Draft PO created', status: 'Ordered' },
                  ].map((step, index) => (
                    <div key={step.label} className="bg-white border border-gray-200 rounded-lg p-3">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-semibold">
                          {index + 1}
                        </span>
                        {step.hint}
                      </div>
                      <div className="mt-2 font-medium text-gray-900">{step.label}</div>
                      <div className="text-xl font-semibold text-gray-900">
                        {statuses.find((s) => s.name === step.status)?.value ?? 0}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  Rejected: {kpi.rejected}. A requisition sent back for information returns to the requester, who edits and resubmits it.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Average Time per Step</h3>
                  {stages.every((st) => st.days === null) ? (
                    <p className="text-sm text-gray-500 py-6 text-center">No requisition has been decided yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={stages.map((st) => ({ ...st, days: st.days ?? 0 }))} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis type="number" stroke="#6B7280" />
                        <YAxis dataKey="stage" type="category" stroke="#6B7280" width={140} />
                        <Tooltip
                          formatter={(value: number, _n, item: any) => [`${value} days (${item?.payload?.count ?? 0} requisitions)`, 'Average']}
                          contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }}
                        />
                        <Bar dataKey="days" fill="#3B82F6" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Requisition Status Distribution</h3>
                  {statuses.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6 text-center">{loaded ? 'No requisitions yet.' : 'Loading…'}</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <RePieChart>
                        <Pie
                          data={statuses}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          outerRadius={100}
                          dataKey="value"
                        >
                          {statuses.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </RePieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="space-y-2">
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Requisitions in the Last 6 Months</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" stroke="#6B7280" />
                    <YAxis stroke="#6B7280" allowDecimals={false} />
                    <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                    <Legend />
                    <Area type="monotone" dataKey="submitted" name="Raised" stroke="#3B82F6" fill="#DBEAFE" />
                    <Area type="monotone" dataKey="approved" name="Approved" stroke="#10B981" fill="#D1FAE5" />
                    <Area type="monotone" dataKey="rejected" name="Rejected" stroke="#EF4444" fill="#FEE2E2" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Requisition Value by Department</h3>
                  {byDepartment.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6 text-center">No submitted requisitions yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={byDepartment}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="department" angle={-30} textAnchor="end" height={80} stroke="#6B7280" />
                        <YAxis stroke="#6B7280" tickFormatter={(value) => money(Number(value))} width={90} />
                        <Tooltip
                          formatter={(value: number) => money(value)}
                          contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }}
                        />
                        <Bar dataKey="amount" fill="#3B82F6" />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>

                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Performance Metrics</h3>
                  <div className="space-y-2">
                    {perf.map((m, i) => (
                      <div key={m.label}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm text-gray-600">{m.label}</span>
                          <span className="font-medium">{m.value === null ? '—' : `${m.value}%`}</span>
                        </div>
                        <div className="bg-gray-200 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${['bg-green-500', 'bg-blue-500', 'bg-purple-500'][i % 3]}`}
                            style={{ width: `${m.value ?? 0}%` }}
                          />
                        </div>
                        <div className="text-xs text-gray-500 mt-1">{m.basis}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-3 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">Top Requestors</h3>
                </div>
                <div className="p-3">
                  {requesters.length === 0 ? (
                    <p className="text-sm text-gray-500">No submitted requisitions yet.</p>
                  ) : (
                    <DataGrid search={false} emptyText={null}>
                      <thead>
                        <tr>
                          <th>Requestor</th>
                          <th>Department</th>
                          <th>Requisitions</th>
                          <th>Total Value</th>
                          <th>Avg Decision Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {requesters.map((r) => (
                          <tr key={r.name}>
                            <td className="font-medium">{r.name}</td>
                            <td>{r.department}</td>
                            <td>{r.count}</td>
                            <td>{money(r.value)}</td>
                            <td>{r.avgDecisionDays === null ? '—' : `${r.avgDecisionDays} days`}</td>
                          </tr>
                        ))}
                      </tbody>
                    </DataGrid>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'approvals' && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Pending Approvals</h3>

              {/* Approval Queue */}
              <div className="space-y-2">
                {requisitions.filter(req => req.status === 'pending').map((req) => (
                  <div key={req.id} className="bg-white border border-gray-200 rounded-lg p-3 transition">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="text-sm font-medium text-gray-500">{req.prNumber}</span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                            req.priority === 'urgent' ? 'bg-red-100 text-red-700' :
                            req.priority === 'high' ? 'bg-orange-100 text-orange-700' :
                            req.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {req.priority === 'urgent' && <Zap className="w-3 h-3 mr-1" />}
                            {req.priority} priority
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-gray-900">{req.title}</h4>
                        <div className="flex items-center gap-2 text-sm text-gray-600 mt-2">
                          <span className="flex items-center gap-1">
                            <User className="w-4 h-4" />
                            {req.requestor}
                          </span>
                          <span className="flex items-center gap-1">
                            <Building2 className="w-4 h-4" />
                            {req.department}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            Due: {req.dueDate}
                          </span>
                        </div>

                        {/* Items Preview */}
                        <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-gray-700">Items ({req.items})</span>
                            <Link href={`/procurement/requisitions/view/${req.id}`} className="text-sm text-blue-600 hover:text-blue-700">
                              View all
                            </Link>
                          </div>
                          <div className="space-y-1 text-sm">
                            {(req.lines ?? []).length === 0 && <div className="text-gray-500">No item lines.</div>}
                            {req.lines.slice(0, 3).map((line, idx) => (
                              <div key={idx} className="flex items-center justify-between">
                                <span className="text-gray-600">
                                  {line.name} x{line.quantity}{line.unit ? ` ${line.unit}` : ''}
                                </span>
                                <span className="font-medium">{money(line.total)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="ml-6">
                        <div className="text-right mb-2">
                          <div className="text-xl font-semibold text-gray-900">{money(req.totalAmount)}</div>
                          <div className="text-sm text-gray-500">Total Amount</div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <Button
                            onClick={() => {
                              setSelectedRequisition(req)
                              setApprovalAction('approve')
                              setIsApproveRejectModalOpen(true)
                            }}
                          >
                            <CheckCircle />
                            Approve
                          </Button>
                          <Button
                            variant="destructive"
                            onClick={() => {
                              setSelectedRequisition(req)
                              setApprovalAction('reject')
                              setIsApproveRejectModalOpen(true)
                            }}
                          >
                            <XCircle />
                            Reject
                          </Button>
                          <Button
                            variant="outline"
                            onClick={() => {
                              setSelectedRequisition(req)
                              setApprovalAction('request_info')
                              setIsApproveRejectModalOpen(true)
                            }}
                          >
                            <MessageSquare />
                            Request Info
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">How requisitions are approved</h3>
              <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2 text-sm text-gray-700">
                <p>A requisition is raised as a draft and submitted for approval. Any user with procurement approval rights can approve it, except the person who raised it.</p>
                <p>The approver can approve, reject with a reason, or send it back for information; the requester edits and resubmits.</p>
                <p>An approved requisition becomes a draft purchase order for the vendor the buyer picks. When that PO is approved it is checked against, and committed to, its department&apos;s budget.</p>
                <p>
                  Department budgets are maintained on the{' '}
                  <Link href="/procurement/budget" className="text-blue-600 hover:underline">
                    budget page
                  </Link>
                  .
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Purchase Requisition Modals */}
      <ApproveRejectModal
        isOpen={isApproveRejectModalOpen}
        onClose={() => setIsApproveRejectModalOpen(false)}
        requisition={selectedRequisition}
        action={approvalAction}
        onSubmit={async (data) => {
          const prId = data?.requisitionId ?? selectedRequisition?.id
          if (!prId) {
            setActionError('No requisition selected.')
            return
          }
          setActionError(null)
          setActionMessage(null)
          try {
            if (data.action === 'approve') {
              await purchaseRequisitionService.approveRequisition(prId, data.comments || undefined)
              setActionMessage('Requisition approved.')
            } else if (data.action === 'reject') {
              if (!data.comments) {
                setActionError('Enter a reason for rejecting the requisition.')
                return
              }
              await purchaseRequisitionService.rejectRequisition(prId, data.comments)
              setActionMessage('Requisition rejected.')
            } else {
              const infoBits = Array.isArray(data.requestedInfo) ? data.requestedInfo : []
              const message = [data.comments, infoBits.join(', ')].filter(Boolean).join(' — ') || 'Additional information requested.'
              await purchaseRequisitionService.requestInfo(prId, message)
              setActionMessage('Information request sent to requester.')
            }
            setIsApproveRejectModalOpen(false)
            await loadRequisitions()
          } catch (err) {
            setActionError(apiErrorMessage(err, 'Action failed.'))
          }
        }}
      />

      {isConvertToPOModalOpen && selectedRequisition && (
        <ConvertRequisitionToPoModal
          requisitionId={selectedRequisition.id}
          prNumber={selectedRequisition.prNumber}
          onClose={() => setIsConvertToPOModalOpen(false)}
          onConverted={async ({ poNumber }) => {
            setIsConvertToPOModalOpen(false)
            setActionError(null)
            setActionMessage(`Draft purchase order ${poNumber} created from ${selectedRequisition.prNumber}.`)
            await loadRequisitions()
          }}
        />
      )}

      <TrackStatusModal
        isOpen={isTrackStatusModalOpen}
        onClose={() => setIsTrackStatusModalOpen(false)}
        requisition={selectedRequisition}
        source={raw.find((r) => r.id === selectedRequisition?.id) ?? null}
      />
    </div>
  )
}