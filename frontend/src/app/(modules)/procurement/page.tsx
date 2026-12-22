'use client'

import { percentOf } from '@/lib/date-text';
import { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  ShoppingCart,
  TrendingUp,
  CheckCircle,
  Clock,
  AlertCircle,
  Users,
  FileText,
  ArrowUpRight,
  BarChart3,
  PieChart,
  Download,
  RefreshCw,
  Loader2,
  Package,
} from 'lucide-react'
import {
  AreaChart,
  Area,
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
} from 'recharts'
import { purchaseOrderService, PurchaseOrder as POType } from '@/services/purchase-order.service'
import {
  purchaseRequisitionService,
  PurchaseRequisition,
  apiErrorMessage,
} from '@/services/purchase-requisition.service'
import { exportToCsv } from '@/lib/export'

type Period = 'week' | 'month' | 'quarter' | 'year'

// Statuses that represent money actually committed to a vendor.
const COMMITTED_STATUSES = new Set([
  'Approved',
  'Sent to Vendor',
  'Partially Received',
  'Fully Received',
  'Closed',
])
const OPEN_STATUSES = new Set(['Approved', 'Sent to Vendor', 'Partially Received'])

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

function periodStart(period: Period): Date {
  const now = new Date()
  switch (period) {
    case 'week': {
      const d = new Date(now)
      d.setDate(d.getDate() - 7)
      return d
    }
    case 'quarter':
      return new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
    case 'year':
      return new Date(now.getFullYear(), 0, 1)
    case 'month':
    default:
      return new Date(now.getFullYear(), now.getMonth(), 1)
  }
}

const PERIOD_LABEL: Record<Period, string> = {
  week: 'Last 7 days',
  month: 'This month',
  quarter: 'This quarter',
  year: 'This year',
}

function formatINR(value: number): string {
  if (Math.abs(value) >= 10000000) return `₹${(value / 10000000).toFixed(2)}Cr`
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`
  return `₹${Math.round(value).toLocaleString('en-IN')}`
}

function daysBetween(a: string, b: string): number | null {
  const ta = new Date(a).getTime()
  const tb = new Date(b).getTime()
  if (Number.isNaN(ta) || Number.isNaN(tb)) return null
  return Math.round((tb - ta) / 86400000)
}

const statusColor = (status: string) => {
  switch (status) {
    case 'Pending Approval':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200'
    case 'Approved':
      return 'bg-blue-100 text-blue-700 border-blue-200'
    case 'Sent to Vendor':
      return 'bg-purple-100 text-purple-700 border-purple-200'
    case 'Partially Received':
      return 'bg-orange-100 text-orange-700 border-orange-200'
    case 'Fully Received':
    case 'Closed':
      return 'bg-green-100 text-green-700 border-green-200'
    case 'Rejected':
    case 'Cancelled':
      return 'bg-red-100 text-red-700 border-red-200'
    default:
      return 'bg-gray-100 text-gray-700 border-gray-200'
  }
}

export default function ProcurementDashboard() {
  const [orders, setOrders] = useState<POType[]>([])
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedPeriod, setSelectedPeriod] = useState<Period>('month')
  const [departmentFilter, setDepartmentFilter] = useState('all')

  const loadDashboardData = useCallback(async () => {
    setError(null)
    const [poRes, prRes] = await Promise.allSettled([
      purchaseOrderService.getAllPurchaseOrders(),
      purchaseRequisitionService.getAllRequisitions(),
    ])
    if (poRes.status === 'fulfilled') setOrders(poRes.value.data)
    if (prRes.status === 'fulfilled') setRequisitions(prRes.value.data)
    const failed = [poRes, prRes].find(r => r.status === 'rejected') as PromiseRejectedResult | undefined
    if (failed) setError(apiErrorMessage(failed.reason, 'Some procurement data could not be loaded.'))
  }, [])

  useEffect(() => {
    ;(async () => {
      setIsLoading(true)
      await loadDashboardData()
      setIsLoading(false)
    })()
  }, [loadDashboardData])

  const handleRefresh = async () => {
    setIsRefreshing(true)
    await loadDashboardData()
    setIsRefreshing(false)
  }

  const departments = useMemo(
    () => Array.from(new Set(orders.map(o => o.department).filter((d): d is string => !!d))).sort(),
    [orders],
  )

  const stats = useMemo(() => {
    const start = periodStart(selectedPeriod).getTime()
    const inPeriod = (d?: string) => !!d && new Date(d).getTime() >= start
    const committed = orders.filter(o => COMMITTED_STATUSES.has(o.status))
    const leadTimes = committed
      .map(o => daysBetween(o.orderDate, o.deliveryDate))
      .filter((d): d is number => d !== null && d >= 0)
    return {
      activePOs: orders.filter(o => OPEN_STATUSES.has(o.status)).length,
      pendingApprovals: orders.filter(o => o.status === 'Pending Approval').length,
      totalPOs: orders.length,
      periodSpend: committed.filter(o => inPeriod(o.orderDate)).reduce((s, o) => s + (Number(o.totalAmount) || 0), 0),
      activeVendors: new Set(orders.filter(o => OPEN_STATUSES.has(o.status)).map(o => o.vendorId || o.vendorName)).size,
      avgLeadTime: leadTimes.length ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / (leadTimes.length || 1)) : null,
      awaitingReceipt: orders.filter(o => OPEN_STATUSES.has(o.status) && (o.receivedPercentage ?? 0) < 100).length,
      completedInPeriod: orders.filter(
        o => ['Fully Received', 'Closed'].includes(o.status) && inPeriod(o.closedAt || o.updatedAt),
      ).length,
      requisitionsOpen: requisitions.filter(r => ['Draft', 'Pending Approval'].includes(r.status)).length,
      requisitionsPending: requisitions.filter(r => r.status === 'Pending Approval').length,
      requisitionsApproved: requisitions.filter(r => r.status === 'Approved').length,
    }
  }, [orders, requisitions, selectedPeriod])

  // Last six months of committed PO value, by order date.
  const spendTrend = useMemo(() => {
    const now = new Date()
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)
      return {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        month: d.toLocaleString('en', { month: 'short', year: '2-digit' }),
        ordered: 0,
        received: 0,
      }
    })
    orders
      .filter(o => COMMITTED_STATUSES.has(o.status))
      .filter(o => departmentFilter === 'all' || o.department === departmentFilter)
      .forEach(o => {
        const bucket = months.find(m => (o.orderDate || '').startsWith(m.key))
        if (bucket) {
          bucket.ordered += o.totalAmount
          bucket.received += o.receivedAmount || 0
        }
      })
    return months
  }, [orders, departmentFilter])

  const departmentSpend = useMemo(() => {
    const totals: Record<string, number> = {}
    orders
      .filter(o => COMMITTED_STATUSES.has(o.status))
      .forEach(o => {
        const key = o.department || 'Unassigned'
        totals[key] = (totals[key] || 0) + o.totalAmount
      })
    const sum = Object.values(totals).reduce((a, b) => a + b, 0)
    return Object.entries(totals)
      .map(([category, value]) => ({
        category,
        value,
        percentage: sum ? percentOf(value, sum) : 0,
      }))
      .sort((a, b) => b.value - a.value)
  }, [orders])

  const poStatusData = useMemo(() => {
    const counts: Record<string, number> = {}
    orders.forEach(o => {
      counts[o.status] = (counts[o.status] || 0) + 1
    })
    return Object.entries(counts).map(([status, count]) => ({ status, count }))
  }, [orders])

  const topVendors = useMemo(() => {
    const byVendor: Record<string, { id: string; name: string; spend: number; orders: number; active: number }> = {}
    orders
      .filter(o => COMMITTED_STATUSES.has(o.status))
      .forEach(o => {
        const key = o.vendorId || o.vendorName
        if (!byVendor[key]) byVendor[key] = { id: o.vendorId, name: o.vendorName || o.vendorCode || 'Vendor', spend: 0, orders: 0, active: 0 }
        byVendor[key].spend += o.totalAmount
        byVendor[key].orders += 1
        if (OPEN_STATUSES.has(o.status)) byVendor[key].active += 1
      })
    return Object.values(byVendor).sort((a, b) => b.spend - a.spend).slice(0, 5)
  }, [orders])

  const recentPOs = useMemo(
    () =>
      [...orders]
        .sort((a, b) => (b.createdAt || b.orderDate || '').localeCompare(a.createdAt || a.orderDate || ''))
        .slice(0, 5),
    [orders],
  )

  const downloadTrend = () => {
    exportToCsv(
      `procurement-spend-trend${departmentFilter === 'all' ? '' : `-${departmentFilter}`}`,
      spendTrend.map(m => ({ month: m.month, ordered: m.ordered, received: m.received })),
    )
  }

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white p-3 rounded-lg shadow-lg border border-gray-200">
          <p className="text-sm font-semibold text-gray-900">{label}</p>
          {payload.map((entry: any, index: number) => (
            <p key={index} className="text-sm" style={{ color: entry.color }}>
              {entry.name}: {formatINR(entry.value)}
            </p>
          ))}
        </div>
      )
    }
    return null
  }

  if (isLoading) {
    return (
      <div className="w-full min-h-screen bg-gradient-to-br from-slate-50 via-green-50 to-emerald-50 px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-12 w-12 animate-spin text-green-600" />
          <p className="mt-4 text-gray-600">Loading procurement data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full min-h-screen bg-gradient-to-br from-slate-50 via-green-50 to-emerald-50 px-3 py-2">
      <div className="w-full space-y-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Procurement Dashboard</h1>
            <p className="text-gray-600 mt-1">Purchase orders and requisitions at a glance</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Refreshing...' : 'Refresh'}
            </button>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value as Period)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="week">Last 7 Days</option>
              <option value="month">This Month</option>
              <option value="quarter">This Quarter</option>
              <option value="year">This Year</option>
            </select>
            <Link
              href="/procurement/purchase-orders/create"
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg hover:from-green-700 hover:to-emerald-700 transition-all shadow-md"
            >
              <ShoppingCart className="h-5 w-5" />
              New Purchase Order
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <Link href="/procurement/purchase-orders" className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-5 border border-blue-200 shadow-sm hover:shadow-md">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-600">Open POs</p>
                <p className="text-2xl font-bold text-blue-900 mt-1">{stats.activePOs}</p>
                <p className="text-xs text-blue-700 mt-1">{stats.pendingApprovals} pending approval</p>
              </div>
              <FileText className="h-10 w-10 text-blue-600" />
            </div>
          </Link>

          <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-5 border border-green-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-600">Committed Spend</p>
                <p className="text-2xl font-bold text-green-900 mt-1">{formatINR(stats.periodSpend)}</p>
                <p className="text-xs text-green-700 mt-1">{PERIOD_LABEL[selectedPeriod]}</p>
              </div>
              <TrendingUp className="h-10 w-10 text-green-600" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-5 border border-purple-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-purple-600">Vendors With Open POs</p>
                <p className="text-2xl font-bold text-purple-900 mt-1">{stats.activeVendors}</p>
                <p className="text-xs text-purple-700 mt-1">{stats.totalPOs} total POs</p>
              </div>
              <Users className="h-10 w-10 text-purple-600" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-5 border border-orange-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-orange-600">Avg Planned Lead Time</p>
                <p className="text-2xl font-bold text-orange-900 mt-1">
                  {stats.avgLeadTime === null ? '—' : `${stats.avgLeadTime} days`}
                </p>
                <p className="text-xs text-orange-700 mt-1">{stats.awaitingReceipt} POs awaiting receipt</p>
              </div>
              <Clock className="h-10 w-10 text-orange-600" />
            </div>
          </div>
        </div>

        {/* Charts Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
          <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Spending Trend</h3>
                <p className="text-sm text-gray-500 mt-1">Approved PO value vs received value, last six months</p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                  aria-label="Filter by department"
                >
                  <option value="all">All departments</option>
                  {departments.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <button
                  onClick={downloadTrend}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                >
                  <Download className="h-4 w-4 text-gray-600" />
                  <span className="text-gray-700">Download</span>
                </button>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={spendTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="month" stroke="#888" fontSize={12} />
                <YAxis stroke="#888" fontSize={12} tickFormatter={(value) => formatINR(value)} />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Area type="monotone" dataKey="ordered" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.25} strokeWidth={2} name="Ordered" />
                <Area type="monotone" dataKey="received" stroke="#10B981" fill="#10B981" fillOpacity={0.25} strokeWidth={2} name="Received" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold text-gray-900">Spend by Department</h3>
              <PieChart className="h-5 w-5 text-gray-500" />
            </div>
            {departmentSpend.length === 0 ? (
              <p className="text-sm text-gray-500 py-16 text-center">No approved purchase orders yet.</p>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={250}>
                  <RePieChart>
                    <Pie
                      data={departmentSpend}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={(entry) => `${entry.percentage}%`}
                      outerRadius={80}
                      dataKey="value"
                      nameKey="category"
                    >
                      {departmentSpend.map((entry, index) => (
                        <Cell key={entry.category} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatINR(value)} />
                  </RePieChart>
                </ResponsiveContainer>
                <div className="mt-4 space-y-2">
                  {departmentSpend.slice(0, 4).map((cat, index) => (
                    <div key={cat.category} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                        <span className="text-gray-600">{cat.category}</span>
                      </div>
                      <span className="font-semibold text-gray-900">{formatINR(cat.value)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Second Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold text-gray-900">PO Status Distribution</h3>
              <BarChart3 className="h-5 w-5 text-gray-500" />
            </div>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={poStatusData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis type="number" stroke="#888" fontSize={12} allowDecimals={false} />
                <YAxis dataKey="status" type="category" stroke="#888" fontSize={11} width={120} />
                <Tooltip />
                <Bar dataKey="count" fill="#3B82F6" radius={[0, 4, 4, 0]} name="POs" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2">
            <Link href="/procurement/purchase-orders/approval" className="block bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl p-3 text-white hover:shadow-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-blue-100 text-sm">POs Awaiting Approval</p>
                  <p className="text-2xl font-bold mt-1">{stats.pendingApprovals}</p>
                  <p className="text-xs text-blue-100 mt-1">Open the approval queue</p>
                </div>
                <Clock className="h-10 w-10 text-blue-200" />
              </div>
            </Link>

            <Link href="/procurement/requisitions" className="block bg-gradient-to-r from-green-500 to-emerald-600 rounded-xl p-3 text-white hover:shadow-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-green-100 text-sm">Requisitions Ready for PO</p>
                  <p className="text-2xl font-bold mt-1">{stats.requisitionsApproved}</p>
                  <p className="text-xs text-green-100 mt-1">{stats.requisitionsPending} awaiting approval</p>
                </div>
                <CheckCircle className="h-10 w-10 text-green-200" />
              </div>
            </Link>

            <Link href="/procurement/grn" className="block bg-gradient-to-r from-purple-500 to-purple-600 rounded-xl p-3 text-white hover:shadow-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-purple-100 text-sm">Awaiting Receipt</p>
                  <p className="text-2xl font-bold mt-1">{stats.awaitingReceipt}</p>
                  <p className="text-xs text-purple-100 mt-1">Approved or sent POs not fully received</p>
                </div>
                <Package className="h-10 w-10 text-purple-200" />
              </div>
            </Link>
          </div>
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">Recent Purchase Orders</h2>
                <Link href="/procurement/purchase-orders" className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1">
                  View All
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="p-6">
              <div className="space-y-2">
                {recentPOs.length === 0 && <p className="text-sm text-gray-500">No purchase orders yet.</p>}
                {recentPOs.map((po) => (
                  <Link
                    key={po.id}
                    href={`/procurement/purchase-orders/view/${po.id}`}
                    className="block p-4 rounded-lg border border-gray-200 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <p className="font-semibold text-gray-900">{po.poNumber}</p>
                        <p className="text-sm text-gray-600 mt-1">{po.vendorName}</p>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${statusColor(po.status)}`}>
                        {po.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <p className="text-gray-600">{(po.items ?? []).length} items</p>
                        <p className="font-semibold text-gray-900 mt-1">{formatINR(po.totalAmount)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-gray-600 mt-1 text-xs">Due: {po.deliveryDate || '—'}</p>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">Top Vendors by Spend</h2>
                <Link href="/procurement/vendors" className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1">
                  View All
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="p-6">
              <div className="space-y-2">
                {topVendors.length === 0 && <p className="text-sm text-gray-500">No approved purchase orders yet.</p>}
                {topVendors.map((vendor) => (
                  <div key={vendor.id || vendor.name} className="p-4 rounded-lg border border-gray-200">
                    <div className="flex items-start justify-between mb-3">
                      <p className="font-semibold text-gray-900">{vendor.name}</p>
                      <span className="font-semibold text-gray-900">{formatINR(vendor.spend)}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-gray-600 text-xs">Purchase orders</p>
                        <p className="font-semibold text-gray-900">{vendor.orders}</p>
                      </div>
                      <div>
                        <p className="text-gray-600 text-xs">Open</p>
                        <p className="font-semibold text-gray-900">{vendor.active}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Additional Stats */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="bg-white rounded-lg p-5 border border-gray-200 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Completed POs</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{stats.completedInPeriod}</p>
                <p className="text-xs text-gray-500 mt-1">{PERIOD_LABEL[selectedPeriod]}</p>
              </div>
              <div className="p-3 bg-green-100 rounded-full">
                <CheckCircle className="h-6 w-6 text-green-600" />
              </div>
            </div>
          </div>

          <Link href="/procurement/requisitions" className="bg-white rounded-lg p-5 border border-gray-200 shadow-sm hover:shadow-md">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Open Requisitions</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{stats.requisitionsOpen}</p>
                <p className="text-xs text-orange-600 mt-1">Draft or awaiting approval</p>
              </div>
              <div className="p-3 bg-orange-100 rounded-full">
                <AlertCircle className="h-6 w-6 text-orange-600" />
              </div>
            </div>
          </Link>
        </div>
      </div>
    </div>
  )
}
