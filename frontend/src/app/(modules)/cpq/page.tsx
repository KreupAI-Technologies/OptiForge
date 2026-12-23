'use client'

import { DataGrid } from '@/components/data-grid';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { cpqAnalyticsLiveService, type CPQQuoteRow } from '@/services/cpq/cpq-analytics-live.service'
import {
  Settings,
  FileText,
  DollarSign,
  CheckCircle,
  Clock,
  AlertCircle,
  Target,
  Award,
  BarChart3,
  ArrowRight,
  Zap,
} from 'lucide-react'

interface DashboardMetric {
  label: string
  value: string
  note: string
  icon: any
  color: string
}

interface RecentQuote {
  id: string
  customer: string
  value: number
  products: number
  status: string
  createdDate: string
}

export default function CPQDashboardPage() {
  const router = useRouter()

  const [recentQuotes, setRecentQuotes] = useState<RecentQuote[]>([])
  const [allQuotes, setAllQuotes] = useState<CPQQuoteRow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const raw = await cpqAnalyticsLiveService.getQuotes()
        if (!cancelled) setAllQuotes(raw)
        const statusMap: Record<string, string> = {
          pending: 'pending-approval',
          'pending-approval': 'pending-approval',
          approved: 'approved',
          sent: 'sent',
          draft: 'draft',
        }
        const mapped: RecentQuote[] = raw.slice(0, 8).map((q) => ({
          id: q.quoteNumber || String(q.id),
          customer: q.customerName || 'Unknown',
          value: Number(q.totalAmount ?? 0),
          products: Array.isArray(q.items) ? (q.items ?? []).length : 0,
          status: statusMap[String(q.status ?? '').toLowerCase()] ?? String(q.status ?? 'draft'),
          createdDate: (q.quoteDate || q.createdAt || '').toString().slice(0, 10),
        }))
        if (!cancelled) setRecentQuotes(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load recent quotes')
          setRecentQuotes([])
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

  // Headline figures from the quotes themselves.
  const st = (q: CPQQuoteRow) => String(q.status ?? '')
  const CLOSED = ['Accepted', 'Declined', 'Expired', 'Converted to Order', 'Cancelled', 'Rejected']
  const active = allQuotes.filter((q) => !CLOSED.includes(st(q)))
  const won = allQuotes.filter((q) => st(q) === 'Accepted' || st(q) === 'Converted to Order').length
  const lost = allQuotes.filter((q) => st(q) === 'Declined' || st(q) === 'Expired').length
  const activeValue = active.reduce((a, q) => a + (Number(q.totalAmount) || 0), 0)
  const sendDays = allQuotes
    .filter((q) => q.sentAt && (q.createdAt || q.quoteDate))
    .map((q) => (new Date(String(q.sentAt)).getTime() - new Date(String(q.createdAt || q.quoteDate)).getTime()) / 86400000)
    .filter((d) => d >= 0)
  const metrics: DashboardMetric[] = [
    { label: 'Active Quotes', value: String(active.length), note: `${allQuotes.length} quotes in total`, icon: FileText, color: 'blue' },
    {
      label: 'Open Quote Value',
      value: activeValue >= 10000000 ? `₹${(activeValue / 10000000).toFixed(2)}Cr` : `₹${(activeValue / 100000).toFixed(1)}L`,
      note: 'Quotes not yet won or lost',
      icon: DollarSign,
      color: 'green',
    },
    {
      label: 'Win Rate',
      value: won + lost ? `${percentOf(won, won + lost)}%` : '—',
      note: `${won} won, ${lost} declined or expired`,
      icon: Target,
      color: 'purple',
    },
    {
      label: 'Avg Time to Send',
      value: sendDays.length ? `${(sendDays.reduce((a, b) => a + b, 0) / (sendDays.length || 1)).toFixed(1)} days` : '—',
      note: `${sendDays.length} quotes sent`,
      icon: Clock,
      color: 'orange',
    },
  ]

  const quickActions = [
    {
      title: 'New Quote',
      description: 'Create a new configured quote',
      icon: FileText,
      color: 'blue',
      path: '/cpq/quotes/create'
    },
    {
      title: 'Product Configurator',
      description: 'Configure products with options',
      icon: Settings,
      color: 'purple',
      path: '/cpq/products/configurator'
    },
    {
      title: 'Pricing Rules',
      description: 'Manage pricing and discounts',
      icon: DollarSign,
      color: 'green',
      path: '/cpq/pricing/rules'
    },
    {
      title: 'Approval Workflow',
      description: 'Review pending approvals',
      icon: CheckCircle,
      color: 'orange',
      path: '/cpq/workflow/approvals'
    }
  ]

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'pending-approval':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'sent':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'draft':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getMetricColor = (color: string) => {
    const colors: any = {
      blue: 'bg-primary-50 border-blue-200',
      green: 'bg-green-50 border-green-200',
      purple: 'bg-primary-50 border-purple-200',
      orange: 'bg-orange-50 border-orange-200'
    }
    return colors[color] || colors.blue
  }

  const getMetricIconColor = (color: string) => {
    const colors: any = {
      blue: 'text-blue-600',
      green: 'text-green-600',
      purple: 'text-purple-600',
      orange: 'text-orange-600'
    }
    return colors[color] || colors.blue
  }

  const getActionColor = (color: string) => {
    const colors: any = {
      blue: 'bg-blue-100 group-hover:bg-blue-200',
      purple: 'bg-purple-100 group-hover:bg-purple-200',
      green: 'bg-green-100 group-hover:bg-green-200',
      orange: 'bg-orange-100 group-hover:bg-orange-200'
    }
    return colors[color] || colors.blue
  }

  const getActionIconColor = (color: string) => {
    const colors: any = {
      blue: 'text-blue-600',
      purple: 'text-purple-600',
      green: 'text-green-600',
      orange: 'text-orange-600'
    }
    return colors[color] || colors.blue
  }

  return (
    <div className="p-3">
      {/* Welcome Section */}
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Configure, Price, Quote</h1>
        <p className="text-sm text-gray-600 mt-1">Manage your quote-to-order process</p>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        {metrics.map((metric, index) => {
          const Icon = metric.icon
          return (
            <div
              key={index}
              className="rounded-lg border border-gray-200 bg-white p-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">
                    {metric.label}
                  </p>
                  <p className="mt-1 text-xl font-semibold text-gray-900">
                    {metric.value}
                  </p>
                  <p className="text-xs text-gray-600 mt-2">{metric.note}</p>
                </div>
                <Icon className="h-4 w-4 text-gray-400" />
              </div>
            </div>
          )
        })}
      </div>

      {/* Quick Actions */}
      <div className="mb-2">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Quick Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          {quickActions.map((action, index) => {
            const Icon = action.icon
            return (
              <button
                key={index}
                onClick={() => router.push(action.path)}
                className="group bg-white border border-gray-200 rounded-lg p-5 text-left"
              >
                <div className={`w-12 h-12 ${getActionColor(action.color)} rounded-lg flex items-center justify-center mb-2 transition-colors`}>
                  <Icon className={`h-6 w-6 ${getActionIconColor(action.color)}`} />
                </div>
                <h3 className="text-sm font-semibold text-gray-900 mb-1">{action.title}</h3>
                <p className="text-xs text-gray-600">{action.description}</p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Content Grid */}
      <div>
        {/* Recent Quotes */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Recent Quotes</h2>
              <p className="text-sm text-gray-600 mt-1">Latest quote activity</p>
            </div>
            <button
              onClick={() => router.push('/cpq/quotes')}
              className="text-sm text-blue-600 hover:text-blue-700 font-medium"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <DataGrid>
              <thead>
                <tr>
                  <th>Quote ID</th>
                  <th>Customer</th>
                  <th className="text-right">Value</th>
                  <th className="text-center">Products</th>
                  <th className="text-center">Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {isLoading && (
                  <tr>
                    <td colSpan={6} className="text-center text-gray-500">
                      Loading quotes...
                    </td>
                  </tr>
                )}
                {!isLoading && loadError && (
                  <tr>
                    <td colSpan={6} className="text-center text-red-600">
                      {loadError}
                    </td>
                  </tr>
                )}
                {!isLoading && !loadError && recentQuotes.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center text-gray-500">
                      No recent quotes found
                    </td>
                  </tr>
                )}
                {!isLoading && !loadError && recentQuotes.map((quote) => (
                  <tr key={quote.id} className="cursor-pointer">
                    <td>
                      <span className="font-medium text-blue-600">{quote.id}</span>
                    </td>
                    <td>
                      <span className="text-gray-900">{quote.customer}</span>
                    </td>
                    <td className="text-right">
                      <span className="font-semibold text-gray-900">
                        ₹{((Number(quote.value) || 0) / 100000).toFixed(2)}L
                      </span>
                    </td>
                    <td className="text-center">
                      <span className="text-gray-700">{quote.products}</span>
                    </td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getStatusColor(quote.status)}`}>
                        {quote.status === 'approved' && 'Approved'}
                        {quote.status === 'pending-approval' && 'Pending Approval'}
                        {quote.status === 'sent' && 'Sent'}
                        {quote.status === 'draft' && 'Draft'}
                      </span>
                    </td>
                    <td>
                      <span className="text-gray-700">{quote.createdDate}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      </div>
    </div>
  )
}
