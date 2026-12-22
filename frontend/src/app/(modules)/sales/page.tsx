'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Users,
  FileText,
  CheckCircle,
  Target,
  ArrowUpRight,
  Award
} from 'lucide-react'
import { KPICard, CardSkeleton } from '@/components/ui'
import { salesOrderService, SalesOrder as ServiceSalesOrder, SalesOrderStatistics } from '@/services/sales-order.service'
import { quotationService, type Quotation } from '@/services/quotation.service'
import { salesConfigService, type SalesTargetDto } from '@/services/sales-config.service'

interface SalesStats {
  totalRevenue: number
  revenueGrowth: number | null
  activeOrders: number
  pendingQuotations: number
  customersActive: number
  avgOrderValue: number
  conversionRate: number | null
  targetAchievement: number | null
  ordersThisMonth: number
  quotationsThisMonth: number
}

interface SalesOrder {
  id: string
  customer: string
  product: string
  quantity: number
  value: number
  status: 'draft' | 'confirmed' | 'in_production' | 'ready_to_ship' | 'shipped' | 'delivered'
  orderDate: string
  deliveryDate: string
  priority: 'high' | 'medium' | 'low'
}

interface TopCustomer {
  id: string
  name: string
  industry: string
  totalOrders: number
  totalRevenue: number
  activeOrders: number
  creditLimit: number
  outstandingAmount: number
}

export default function SalesDashboard() {
  const [isLoading, setIsLoading] = useState(true)
  const [stats, setStats] = useState<SalesStats>({
    totalRevenue: 0,
    revenueGrowth: null,
    activeOrders: 0,
    pendingQuotations: 0,
    customersActive: 0,
    avgOrderValue: 0,
    conversionRate: null,
    targetAchievement: null,
    ordersThisMonth: 0,
    quotationsThisMonth: 0
  })

  const [recentOrders, setRecentOrders] = useState<SalesOrder[]>([])

  const [topCustomers, setTopCustomers] = useState<TopCustomer[]>([])

  useEffect(() => {
    const loadDashboardData = async () => {
      try {
        setIsLoading(true)

        // Fetch statistics and orders in parallel
        const [statisticsData, ordersData, quotations, targets] = await Promise.all([
          salesOrderService.getOrderStatistics(),
          salesOrderService.getAllOrders({ limit: 4 }),
          quotationService.getAllQuotations().then((r) => r.data).catch(() => [] as Quotation[]),
          salesConfigService.getSalesTargets().catch(() => [] as SalesTargetDto[]),
        ])
        // Month-on-month revenue from booked orders (last two months reported).
        const months = statisticsData.ordersByMonth ?? []
        const last = months[months.length - 1]?.revenue ?? 0
        const prev = months[months.length - 2]?.revenue ?? 0
        const revenueGrowth = prev > 0 ? Math.round(((last - prev) / prev) * 1000) / 10 : null
        // Quotation conversion: converted (or accepted) out of those decided.
        const decided = quotations.filter((q) => ['Accepted', 'Rejected', 'Expired', 'Converted'].includes(q.status))
        const won = decided.filter((q) => q.status === 'Accepted' || q.status === 'Converted')
        const conversionRate = decided.length ? Math.round((won.length / decided.length) * 1000) / 10 : null
        // Target achievement: average progress of the targets running now.
        const today = new Date().toISOString().slice(0, 10)
        const running = targets.filter((t) => (!t.startDate || t.startDate <= today) && (!t.endDate || t.endDate >= today))
        const targetAchievement = running.length
          ? Math.round((running.reduce((a, t) => a + (Number(t.progress) || 0), 0) / (running.length || 1)) * 10) / 10
          : null
        const monthStart = today.slice(0, 8) + '01'
        const quotationsThisMonth = quotations.filter((q) => q.status !== 'Draft' && (q.quotationDate ?? '').slice(0, 10) >= monthStart).length
        const pendingQuotations = quotations.filter((q) => q.status === 'Sent' || q.status === 'Under Review').length

        // Map statistics to dashboard stats format
        setStats({
          totalRevenue: statisticsData.totalRevenue,
          revenueGrowth,
          activeOrders: statisticsData.confirmedOrders + statisticsData.inProductionOrders + statisticsData.shippedOrders,
          pendingQuotations,
          customersActive: statisticsData.topCustomers?.length || 0,
          avgOrderValue: statisticsData.averageOrderValue,
          conversionRate,
          targetAchievement,
          ordersThisMonth: last ? months[months.length - 1]?.count || 0 : 0,
          quotationsThisMonth,
        })

        // Map orders to dashboard format
        const mappedOrders: SalesOrder[] = ordersData.data.slice(0, 4).map((order: ServiceSalesOrder) => {
          // Map status from service format to dashboard format
          let dashboardStatus: SalesOrder['status'] = 'draft'
          const statusLower = (order.status ?? '').toLowerCase()
          if (statusLower === 'draft') dashboardStatus = 'draft'
          else if (statusLower === 'confirmed' || statusLower === 'approved') dashboardStatus = 'confirmed'
          else if (statusLower === 'pending' || statusLower === 'in production') dashboardStatus = 'in_production'
          else if (statusLower === 'shipped') dashboardStatus = 'shipped'
          else if (statusLower === 'delivered') dashboardStatus = 'delivered'

          return {
            id: order.orderNumber,
            customer: order.customerName,
            product: order.items[0]?.productName || 'Multiple Items',
            quantity: (order.items ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
            value: order.totalAmount,
            status: dashboardStatus,
            orderDate: order.orderDate,
            deliveryDate: order.expectedDeliveryDate,
            priority: 'medium' as const // Default priority
          }
        })
        setRecentOrders(mappedOrders)

        // Map top customers from statistics
        const mappedCustomers: TopCustomer[] = (statisticsData.topCustomers || []).slice(0, 4).map((customer, index) => ({
          id: customer.customerId,
          name: customer.customerName,
          industry: '',
          totalOrders: customer.orderCount,
          totalRevenue: customer.totalValue,
          activeOrders: Math.ceil(customer.orderCount * 0.2), // Estimate
          creditLimit: customer.totalValue * 1.5, // Estimate
          outstandingAmount: customer.totalValue * 0.1 // Estimate
        }))
        setTopCustomers(mappedCustomers)

      } catch (error) {
        console.error('Error loading dashboard data:', error)
      } finally {
        setIsLoading(false)
      }
    }

    loadDashboardData()
  }, [])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'confirmed':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'in_production':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'ready_to_ship':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      case 'shipped':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'delivered':
        return 'bg-emerald-100 text-emerald-700 border-emerald-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-600'
      case 'medium':
        return 'text-orange-600'
      case 'low':
        return 'text-green-600'
      default:
        return 'text-gray-600'
    }
  }

  return (
    <div className="w-full min-h-screen bg-gradient-to-br from-slate-50 via-orange-50 to-amber-50 px-3 py-2">
      <div className="w-full space-y-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Sales Management</h1>
            <p className="text-gray-600 mt-1">Sales orders, quotations, and customer management</p>
          </div>
          <Link
            href="/sales/orders/create"
            className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-lg hover:from-orange-700 hover:to-amber-700 transition-all shadow-md"
          >
            <ShoppingBag className="h-5 w-5" />
            <span>New Sales Order</span>
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          {isLoading ? (
            <>
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </>
          ) : (
            <>
              <KPICard
                title="Total Revenue"

                value={`₹${((Number(stats.totalRevenue) || 0) / 10000000).toFixed(1)}Cr`}
                icon={DollarSign}
                color="green"
                description={stats.revenueGrowth == null ? 'No previous month to compare' : `${stats.revenueGrowth >= 0 ? '+' : ''}${stats.revenueGrowth}% vs previous month`}
              />
              <KPICard
                title="Active Orders"

                value={stats.activeOrders}
                icon={ShoppingBag}
                color="blue"
                description={`${stats.ordersThisMonth} this month`}
              />
              <KPICard
                title="Active Customers"

                value={stats.customersActive}
                icon={Users}
                color="purple"
                description="Customers with orders"
              />
              <KPICard
                title="Target Achievement"

                value={stats.targetAchievement == null ? '—' : `${stats.targetAchievement}%`}
                icon={Target}
                color="yellow"
                description={stats.targetAchievement == null ? 'No running sales targets' : 'Average of running targets'}
              />
            </>
          )}
        </div>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Recent Sales Orders */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">Recent Sales Orders</h2>
                <Link
                  href="/sales/orders"
                  className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                >
                  View All
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="p-6">
              <div className="space-y-2">
                {recentOrders.map((order) => (
                  <div key={order.id} className="p-4 rounded-lg border border-gray-200 hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <p className="font-semibold text-gray-900">{order.id}</p>
                        <p className="text-sm text-gray-600 mt-1">{order.customer}</p>
                      </div>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getStatusColor(order.status)}`}>
                        {(order.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </div>
                    <div className="mb-2">
                      <p className="text-sm text-gray-700">{order.product}</p>
                      <p className="text-xs text-gray-500 mt-1">Qty: {order.quantity} units</p>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <p className="font-semibold text-gray-900">₹{((Number(order.value) || 0) / 10000000).toFixed(2)}Cr</p>
                      </div>
                      <div className="text-right">
                        <p className={`font-medium ${getPriorityColor(order.priority)}`}>
                          {(order.priority ?? '').toUpperCase()}
                        </p>
                        <p className="text-gray-600 text-xs mt-1">Delivery: {order.deliveryDate}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Customers */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-gray-900">Top Customers</h2>
                <Link
                  href="/crm/customers"
                  className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1"
                >
                  View All
                  <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="p-6">
              <div className="space-y-2">
                {topCustomers.map((customer) => (
                  <div key={customer.id} className="p-4 rounded-lg border border-gray-200 hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <p className="font-semibold text-gray-900">{customer.name}</p>
                        <p className="text-sm text-gray-600 mt-1">{customer.industry}</p>
                      </div>
                      <Award className="h-5 w-5 text-yellow-500" />
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-gray-600 text-xs">Total Revenue</p>
                        <p className="font-semibold text-gray-900">₹{((Number(customer.totalRevenue) || 0) / 10000000).toFixed(1)}Cr</p>
                      </div>
                      <div>
                        <p className="text-gray-600 text-xs">Active Orders</p>
                        <p className="font-semibold text-gray-900">{customer.activeOrders}</p>
                      </div>
                      <div>
                        <p className="text-gray-600 text-xs">Total Orders</p>
                        <p className="font-semibold text-gray-900">{customer.totalOrders}</p>
                      </div>
                      <div>
                        <p className="text-gray-600 text-xs">Outstanding</p>
                        <p className="font-semibold text-orange-600">₹{((Number(customer.outstandingAmount) || 0) / 10000000).toFixed(1)}Cr</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Additional Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {isLoading ? (
            <>
              <CardSkeleton />
              <CardSkeleton />
              <CardSkeleton />
            </>
          ) : (
            <>
              <KPICard
                title="Avg Order Value"

                value={`₹${((Number(stats.avgOrderValue) || 0) / 100000).toFixed(1)}L`}
                icon={TrendingUp}
                color="green"
              />
              <KPICard
                title="Pending Quotations"

                value={stats.pendingQuotations}
                icon={FileText}
                color="yellow"
                description={`${stats.quotationsThisMonth} sent this month`}
              />
              <KPICard
                title="Conversion Rate"

                value={stats.conversionRate == null ? '—' : `${stats.conversionRate}%`}
                description="Quotations won of those decided"
                icon={CheckCircle}
                color="blue"
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
