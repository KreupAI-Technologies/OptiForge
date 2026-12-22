'use client'

import { dateTimeText, percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Ticket, AlertCircle, CheckCircle, Clock, Users,
  FileText, Settings, Target, BarChart3, Activity, MessageSquare,
  Zap, Shield, Inbox
} from 'lucide-react'
import { KPICard, CardSkeleton } from '@/components/ui'
import { supportDesk, humanise } from '@/services/support-desk.service'

interface RecentTicket {
  id: string
  ticketId: string
  subject: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  status: string
  assignee: string
  createdAt: string
  category: string
}

export default function SupportDashboard() {
  const [isLoading, setIsLoading] = useState(true)
  const [recentTickets, setRecentTickets] = useState<RecentTicket[]>([])
  const [dashboard, setDashboard] = useState<{
    totalOpenTickets: number
    unassignedTickets: number
    overdueTickets: number
    resolvedToday: number
    avgResponseTimeMinutes: number
    agentsWithOpenTickets: number
    csat: number | null
    createdThisMonth: number
  } | null>(null)
  const [slaMetrics, setSlaMetrics] = useState<Array<{ metric: string; value: number; target: number; status: string }>>([])
  const [categoryStats, setCategoryStats] = useState<Array<{ category: string; count: number; percentage: number }>>([])
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      try {
        const [all, sla] = await Promise.all([supportDesk.list(), supportDesk.slaDashboard()])
        if (cancelled) return
        const open = all.filter((t) => ['new', 'assigned', 'in_progress', 'pending'].includes(t.status))
        const today = new Date().toDateString()
        const rated = all.filter((t) => t.csatScore != null)
        const csat = rated.length ? rated.reduce((s, t) => s + (t.csatScore ?? 0), 0) / (rated.length || 1) : null
        const monthStart = new Date()
        monthStart.setDate(1)
        monthStart.setHours(0, 0, 0, 0)
        setDashboard({
          totalOpenTickets: open.length,
          unassignedTickets: open.filter((t) => !t.assignedAgentId).length,
          overdueTickets: open.filter((t) => t.slaStatus === 'breached').length,
          resolvedToday: all.filter((t) => t.resolvedAt && new Date(t.resolvedAt).toDateString() === today).length,
          avgResponseTimeMinutes: sla.averageFirstResponseMinutes,
          agentsWithOpenTickets: new Set(open.map((t) => t.assignedAgentId).filter(Boolean)).size,
          csat,
          createdThisMonth: all.filter((t) => new Date(t.createdAt) >= monthStart).length,
        })
        const status = (v: number, target: number, near: number) => (v >= target ? 'met' : v >= near ? 'near' : 'breach')
        const metrics: Array<{ metric: string; value: number; target: number; status: string }> = []
        if (sla.firstResponseCompliance != null)
          metrics.push({ metric: 'First Response SLA', value: sla.firstResponseCompliance, target: 95, status: status(sla.firstResponseCompliance, 95, 90) })
        if (sla.resolutionCompliance != null)
          metrics.push({ metric: 'Resolution SLA', value: sla.resolutionCompliance, target: 90, status: status(sla.resolutionCompliance, 90, 85) })
        if (csat != null) metrics.push({ metric: 'Customer Satisfaction', value: Math.round(csat * 10) / 10, target: 4.5, status: status(csat, 4.5, 4) })
        setSlaMetrics(metrics)
        const byType = new Map<string, number>()
        for (const t of all) byType.set(humanise(t.ticketType ?? 'other'), (byType.get(humanise(t.ticketType ?? 'other')) ?? 0) + 1)
        setCategoryStats(
          [...byType.entries()]
            .sort((x, y) => y[1] - x[1])
            .map(([category, count]) => ({ category, count, percentage: percentOf(count, Math.max(1, all.length)) })),
        )
        setRecentTickets(
          all.slice(0, 5).map((t) => ({
            id: t.id,
            ticketId: t.ticketNumber,
            subject: t.subject,
            priority: (t.priority === 'urgent' ? 'critical' : t.priority) as RecentTicket['priority'],
            status: t.status,
            assignee: t.assignedAgentName ?? 'Unassigned',
            createdAt: dateTimeText(t.createdAt),
            category: humanise(t.ticketType),
          })),
        )
      } catch (e: any) {
        if (!cancelled) {
          setRecentTickets([])
          setLoadError(e?.message ?? 'Could not load support data')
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

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical':
        return 'text-red-600 bg-red-50 border-red-200'
      case 'high':
        return 'text-orange-600 bg-orange-50 border-orange-200'
      case 'medium':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200'
      case 'low':
        return 'text-blue-600 bg-blue-50 border-blue-200'
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200'
    }
  }

  const getSLAStatusColor = (status: string) => {
    switch (status) {
      case 'met':
        return 'text-green-600 bg-green-50'
      case 'near':
        return 'text-yellow-600 bg-yellow-50'
      case 'breach':
        return 'text-red-600 bg-red-50'
      default:
        return 'text-gray-600 bg-gray-50'
    }
  }

  return (
    <div className="p-6 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Support Dashboard</h1>
          <p className="text-gray-600 mt-1">ITSM and customer support overview</p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/support/omnichannel"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-purple-600 to-pink-600 rounded-lg hover:from-purple-700 hover:to-pink-700 shadow-md"
          >
            <Inbox className="h-4 w-4" />
            <span>Omnichannel Inbox</span>
          </Link>
          <Link
            href="/support/sla/settings"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            <Settings className="h-4 w-4" />
            <span>Settings</span>
          </Link>
          <Link
            href="/support/tickets/create"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-cyan-600 rounded-lg hover:from-blue-700 hover:to-cyan-700"
          >
            <Ticket className="h-4 w-4" />
            <span>Create Ticket</span>
          </Link>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
        {isLoading ? (
          <>
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
            <CardSkeleton />
          </>
        ) : (
          <>
            <KPICard title="Open Tickets" value={dashboard?.totalOpenTickets ?? 0} icon={Ticket} color="blue" />
            <KPICard title="Unassigned" value={dashboard?.unassignedTickets ?? 0} icon={AlertCircle} color="red" />
            <KPICard title="Resolved Today" value={dashboard?.resolvedToday ?? 0} icon={CheckCircle} color="green" />
            <KPICard
              title="Avg First Response"
              value={dashboard?.avgResponseTimeMinutes != null ? `${Math.round(dashboard.avgResponseTimeMinutes)}m` : '—'}
              icon={Clock}
              color="purple"
            />
            <KPICard title="SLA Breached (open)" value={dashboard?.overdueTickets ?? 0} icon={AlertCircle} color="red" />
            <KPICard title="Agents With Open Tickets" value={dashboard?.agentsWithOpenTickets ?? 0} icon={Users} color="indigo" />
            <KPICard
              title="Customer Satisfaction"
              value={dashboard?.csat != null ? `${Number(dashboard.csat ?? 0).toFixed(1)} / 5` : 'No ratings yet'}
              icon={Target}
              color="green"
            />
            <KPICard title="Tickets This Month" value={dashboard?.createdThisMonth ?? 0} icon={FileText} color="yellow" />
          </>
        )}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Recent Tickets */}
        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Ticket className="h-5 w-5 text-blue-600" />
                <h2 className="text-lg font-semibold text-gray-900">Recent Tickets</h2>
              </div>
              <Link href="/support/tickets" className="text-sm text-blue-600 hover:text-blue-700">
                View All →
              </Link>
            </div>
          </div>

          <div className="divide-y divide-gray-200">
            {loadError && <p className="p-4 text-sm text-red-600">{loadError}</p>}
            {!isLoading && !loadError && recentTickets.length === 0 && (
              <p className="p-4 text-sm text-gray-500">No tickets yet.</p>
            )}
            {recentTickets.map((ticket) => (
              <div key={ticket.id} className="p-4 hover:bg-gray-50">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <Link href={`/support/tickets/view/${ticket.id}`} className="text-xs font-mono text-blue-600 hover:underline">{ticket.ticketId}</Link>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${getPriorityColor(ticket.priority)}`}>
                        {ticket.priority}
                      </span>
                    </div>
                    <h3 className="text-sm font-medium text-gray-900 mb-1">{ticket.subject}</h3>
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {ticket.assignee}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {ticket.createdAt}
                      </span>
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded">
                        {ticket.category}
                      </span>
                    </div>
                  </div>
                  <span className={`px-2 py-1 text-xs font-medium rounded ${
                    ticket.status === 'Resolved' ? 'bg-green-100 text-green-700' :
                    ticket.status === 'In Progress' ? 'bg-blue-100 text-blue-700' :
                    ticket.status === 'Assigned' ? 'bg-purple-100 text-purple-700' :
                    'bg-yellow-100 text-yellow-700'
                  }`}>
                    {ticket.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* SLA Metrics */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-green-600" />
              <h2 className="text-lg font-semibold text-gray-900">SLA Performance</h2>
            </div>
          </div>

          <div className="p-6 space-y-2">
            {slaMetrics.map((sla, index) => (
              <div key={index}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-700">{sla.metric}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-gray-900">
                      {typeof sla.value === 'number' && sla.value < 10 ? Number(sla.value ?? 0).toFixed(1) : sla.value}{typeof sla.value === 'number' && sla.value >= 10 ? '%' : ''}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getSLAStatusColor(sla.status)}`}>
                      {sla.status === 'met' ? '✓' : '!'}
                    </span>
                  </div>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      sla.status === 'met' ? 'bg-green-600' :
                      sla.status === 'near' ? 'bg-yellow-500' :
                      'bg-red-600'
                    }`}
                    style={{ width: typeof sla.value === 'number' && sla.value >= 10 ? `${sla.value}%` : `${(sla.value / 5) * 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs text-gray-500">Target: {sla.target}{typeof sla.target === 'number' && sla.target >= 10 ? '%' : ''}</span>
                  <span className={`text-xs font-medium ${
                    sla.status === 'met' ? 'text-green-600' :
                    sla.status === 'near' ? 'text-yellow-600' :
                    'text-red-600'
                  }`}>
                    {typeof sla.value === 'number' && typeof sla.target === 'number'
                      ? `${sla.value >= 10
                          ? (sla.value >= sla.target ? '+' : '') + (sla.value - sla.target).toFixed(0) + '%'
                          : (sla.value >= sla.target ? '+' : '') + (sla.value - sla.target).toFixed(1)
                        }`
                      : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ticket Categories and Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Ticket Categories */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-purple-600" />
              <h2 className="text-lg font-semibold text-gray-900">Tickets by Category</h2>
            </div>
          </div>

          <div className="p-6 space-y-3">
            {categoryStats.map((cat, index) => (
              <div key={index}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-900">{cat.category}</span>
                  <span className="text-sm text-gray-600">{cat.count} tickets</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className="bg-gradient-to-r from-purple-600 to-blue-600 h-2 rounded-full"
                    style={{ width: `${cat.percentage}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs text-gray-500">{cat.percentage}% of total</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="h-5 w-5 text-yellow-600" />
            <h2 className="text-lg font-semibold text-gray-900">Quick Actions</h2>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/support/tickets/create"
              className="bg-gradient-to-r from-blue-600 to-cyan-600 text-white rounded-lg p-3 hover:from-blue-700 hover:to-cyan-700 text-left block"
            >
              <Ticket className="h-6 w-6 mb-2" />
              <h3 className="font-semibold text-sm">Create Ticket</h3>
              <p className="text-xs opacity-90 mt-1">New support ticket</p>
            </Link>

            <Link
              href="/support/tickets/create?type=incident"
              className="bg-gradient-to-r from-red-600 to-pink-600 text-white rounded-lg p-3 hover:from-red-700 hover:to-pink-700 text-left block"
            >
              <AlertCircle className="h-6 w-6 mb-2" />
              <h3 className="font-semibold text-sm">Report Incident</h3>
              <p className="text-xs opacity-90 mt-1">Critical issue</p>
            </Link>

            <Link
              href="/support/knowledge"
              className="bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-lg p-3 hover:from-purple-700 hover:to-indigo-700 text-left block"
            >
              <MessageSquare className="h-6 w-6 mb-2" />
              <h3 className="font-semibold text-sm">Knowledge Base</h3>
              <p className="text-xs opacity-90 mt-1">Browse articles</p>
            </Link>

            <Link
              href="/it-admin/monitoring/health"
              className="bg-gradient-to-r from-green-600 to-emerald-600 text-white rounded-lg p-3 hover:from-green-700 hover:to-emerald-700 text-left block"
            >
              <Activity className="h-6 w-6 mb-2" />
              <h3 className="font-semibold text-sm">System Status</h3>
              <p className="text-xs opacity-90 mt-1">Check health</p>
            </Link>

            <Link
              href="/support/changes/create"
              className="bg-gradient-to-r from-orange-600 to-yellow-600 text-white rounded-lg p-3 hover:from-orange-700 hover:to-yellow-700 text-left block"
            >
              <Settings className="h-6 w-6 mb-2" />
              <h3 className="font-semibold text-sm">Request Change</h3>
              <p className="text-xs opacity-90 mt-1">System change</p>
            </Link>

            <Link
              href="/support/assets/hardware"
              className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg p-3 hover:from-indigo-700 hover:to-purple-700 text-left block"
            >
              <Shield className="h-6 w-6 mb-2" />
              <h3 className="font-semibold text-sm">Asset Request</h3>
              <p className="text-xs opacity-90 mt-1">Hardware/Software</p>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
