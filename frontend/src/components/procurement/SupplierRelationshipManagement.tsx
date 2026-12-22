'use client';

import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import {
  ENGAGEMENT_TYPE_LABEL,
  EngagementType,
  SCORED_ENGAGEMENTS,
  SupplierEngagement,
  engagementError,
  supplierEngagementService,
} from '@/services/supplier-engagement.service'
import { procurementPagesService } from '@/services/procurement-pages.service'
import { money, useLoader } from '@/components/ui/LiveTabShell'
import {
  Users,
  Building2,
  Award,
  TrendingUp,
  Shield,
  Star,
  MessageSquare,
  Calendar,
  FileText,
  BarChart3,
  Activity,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Clock,
  MapPin,
  Heart,
  ThumbsUp,
  Eye,
  XCircle,
  ClipboardCheck,
  BookOpen,
  HelpCircle,
} from 'lucide-react'
import {
  LineChart,
  Line,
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
  ScatterChart,
  Scatter,
  ZAxis,
} from 'recharts'

type Tier = 'strategic' | 'preferred' | 'approved' | 'probation'
type Health = 'excellent' | 'good' | 'attention' | 'critical' | 'unassessed'

/** One supplier as GET /procurement/insights/relationships returns it. */
interface Supplier {
  id: string
  name: string
  code: string | null
  category: string
  status: string
  approved: boolean
  location: string
  contact: { name: string; email: string; phone: string }
  certifications: string[]
  tier: Tier
  spend: number
  spendShare: number
  activeContracts: number
  performanceScore: number | null
  health: Health
  riskLevel: 'critical' | 'high' | 'medium' | 'low' | 'unassessed'
  openRisks: number
  lastReview: string | null
  lastEngagement: string | null
  nextEngagement: string | null
  engagementScore: number | null
  openActionItems: number
  overdueActionItems: number
  scores: { quality: number; delivery: number; price: number; responsiveness: number; compliance: number } | null
}

interface RelationshipInsights {
  tierRule: string
  summary: {
    totalSuppliers: number
    activeSuppliers: number
    newThisQuarter: number
    strategic: number
    evaluated: number
    avgPerformance: number | null
    vendorsAtRisk: number
    spendAtRiskShare: number
    engagementScore: number | null
    scoredEngagements: number
    upcomingEngagements: number
    openActionItems: number
    totalSpend: number
  }
  health: Record<Exclude<Health, 'unassessed'>, number> & { unassessed: number; evaluated: number }
  alerts: Array<{ kind: 'risk' | 'action' | 'review' | 'excellence'; supplierId: string; supplierName: string; message: string }>
  performanceTrend: Array<{ month: string; strategic: number | null; preferred: number | null; approved: number | null; probation: number | null }>
  categoryDistribution: Array<{ name: string; value: number; suppliers: number }>
  riskMatrix: Array<{ supplier: string; impact: number; probability: number; spend: number }>
  relationshipHealth: Array<{ aspect: string; score: number | null }>
  suppliers: Supplier[]
}

const TIER_CLASS: Record<Tier, string> = {
  strategic: 'bg-purple-100 text-purple-700',
  preferred: 'bg-blue-100 text-blue-700',
  approved: 'bg-green-100 text-green-700',
  probation: 'bg-yellow-100 text-yellow-700',
}
const RISK_CLASS: Record<Supplier['riskLevel'], string> = {
  critical: 'text-red-700',
  high: 'text-red-600',
  medium: 'text-amber-600',
  low: 'text-green-600',
  unassessed: 'text-gray-500',
}
const ALERT_STYLE = {
  risk: { icon: AlertTriangle, iconClass: 'text-red-500', title: 'Performance risk', href: '/procurement/risk-management', link: 'Review risk', linkClass: 'text-red-600 hover:text-red-700' },
  action: { icon: Clock, iconClass: 'text-amber-500', title: 'Overdue action items', href: '', link: 'Open action items', linkClass: 'text-amber-600 hover:text-amber-700' },
  review: { icon: HelpCircle, iconClass: 'text-blue-500', title: 'Key supplier not evaluated', href: '/procurement/supplier-scorecard', link: 'Evaluate', linkClass: 'text-blue-600 hover:text-blue-700' },
  excellence: { icon: Star, iconClass: 'text-green-500', title: 'Excellent performance', href: '/procurement/supplier-scorecard', link: 'View scorecard', linkClass: 'text-green-600 hover:text-green-700' },
} as const

const pct = (n: number, d: number) => (d ? percentOf(n, d) : 0)
const scoreText = (n: number | null) => (n === null ? '—' : String(n))

export default function SupplierRelationshipManagement() {
  const [activeTab, setActiveTab] = useState('overview')
  const [selectedSupplier] = useState<Supplier | null>(null)
  const [filterTier, setFilterTier] = useState<'all' | Tier>('all')
  const [searchTerm, setSearchTerm] = useState('')
  const [showScorecards, setShowScorecards] = useState(false)
  const [showHealthDashboard, setShowHealthDashboard] = useState(true)

  const insights = useLoader<RelationshipInsights>(() => procurementPagesService.getRelationshipInsights())
  const data = insights.data
  const suppliers = useMemo(() => data?.suppliers ?? [], [data])
  const visibleSuppliers = suppliers.filter(
    (s) =>
      (filterTier === 'all' || s.tier === filterTier) &&
      (!searchTerm.trim() || `${s.name} ${s.code ?? ''} ${s.category}`.toLowerCase().includes(searchTerm.trim().toLowerCase())),
  )
  const scorecardSuppliers = suppliers.filter((s) => s.scores).slice(0, 4)

  const [engagements, setEngagements] = useState<SupplierEngagement[]>([])
  const loadEngagements = React.useCallback(async () => {
    try {
      setEngagements(await supplierEngagementService.list())
    } catch {
      setEngagements([])
    }
  }, [])
  useEffect(() => {
    void loadEngagements()
  }, [loadEngagements])
  const engagementActivities = [...engagements]
    .filter((e) => e.status === 'scheduled')
    .sort((x, y) => (x.scheduledDate ?? '').localeCompare(y.scheduledDate ?? ''))
    .concat(engagements.filter((e) => e.status !== 'scheduled').slice(0, 5))

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

  // ---- engagements: schedule / log / complete / action items ----
  const [scheduleForm, setScheduleForm] = useState<{
    open: boolean; type: EngagementType; supplierId: string; subject: string; scheduledDate: string; attendees: string; agenda: string;
  }>({ open: false, type: 'qbr', supplierId: '', subject: '', scheduledDate: '', attendees: '', agenda: '' })
  const [openEng, setOpenEng] = useState<SupplierEngagement | null>(null)
  const [showActionItems, setShowActionItems] = useState(false)
  const [engBusy, setEngBusy] = useState(false)
  const [engError, setEngError] = useState<string | null>(null)
  const [completeForm, setCompleteForm] = useState({ outcome: '', score: '', cancelReason: '', itemText: '', itemOwner: '', itemDue: '' })

  const openSchedule = (type: EngagementType, supplier?: Supplier | null) => {
    setEngError(null)
    setScheduleForm({
      open: true,
      type,
      supplierId: supplier?.id ?? selectedSupplier?.id ?? '',
      subject: ENGAGEMENT_TYPE_LABEL[type],
      scheduledDate: new Date().toISOString().slice(0, 10),
      attendees: '',
      agenda: '',
    })
  }

  const openEngagement = (e: SupplierEngagement) => {
    setEngError(null)
    setCompleteForm({ outcome: e.outcome ?? '', score: e.score != null ? String(e.score) : '', cancelReason: '', itemText: '', itemOwner: '', itemDue: '' })
    setOpenEng(e)
  }

  const saveSchedule = async () => {
    const supplier = suppliers.find((x) => x.id === scheduleForm.supplierId)
    if (!scheduleForm.subject.trim() || !scheduleForm.scheduledDate) {
      setEngError('Subject and date are required.')
      return
    }
    setEngBusy(true)
    setEngError(null)
    try {
      const created = await supplierEngagementService.create({
        type: scheduleForm.type,
        subject: (scheduleForm.subject ?? '').trim(),
        scheduledDate: scheduleForm.scheduledDate,
        supplierId: supplier?.id,
        supplierName: supplier?.name,
        attendees: (scheduleForm.attendees ?? '').split(',').map((a) => a.trim()).filter(Boolean),
        agenda: (scheduleForm.agenda ?? '').trim() || undefined,
      })
      setScheduleForm((f) => ({ ...f, open: false }))
      await loadEngagements()
      insights.retry()
      openEngagement(created)
    } catch (err) {
      setEngError(engagementError(err, 'Failed to schedule'))
    } finally {
      setEngBusy(false)
    }
  }

  const engAction = async (fn: () => Promise<SupplierEngagement>) => {
    setEngBusy(true)
    setEngError(null)
    try {
      const updated = await fn()
      setEngagements((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
      insights.retry()
      openEngagement(updated)
    } catch (err) {
      setEngError(engagementError(err, 'The update failed'))
    } finally {
      setEngBusy(false)
    }
  }

  const toggleItem = async (e: SupplierEngagement, itemId: string, done: boolean) => {
    try {
      const updated = await supplierEngagementService.setActionItem(e.id, itemId, done)
      setEngagements((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))
      if (openEng?.id === updated.id) setOpenEng(updated)
      insights.retry()
    } catch (err) {
      setEngError(engagementError(err, 'Failed to update the action item'))
    }
  }

  // Header actions
  const handleScheduleQBR = () => openSchedule('qbr')
  const handleLogMeetings = () => openSchedule('meeting')
  const handleTrackActionItems = () => {
    setEngError(null)
    setShowActionItems(true)
  }
  const handleMeasureSatisfaction = () => openSchedule('survey')
  const handlePerformanceReview = () => openSchedule('review')
  const handleSupplierDevelopment = () => openSchedule('development')

  const s = data?.summary
  const h = data?.health
  const healthCards = [
    { key: 'excellent' as const, label: 'Excellent', range: 'Score 90–100', icon: CheckCircle, border: 'border-green-500', iconClass: 'text-green-600', bar: 'bg-green-500' },
    { key: 'good' as const, label: 'Good', range: 'Score 75–89', icon: ThumbsUp, border: 'border-blue-500', iconClass: 'text-blue-600', bar: 'bg-blue-500' },
    { key: 'attention' as const, label: 'Needs attention', range: 'Score 60–74', icon: AlertCircle, border: 'border-amber-500', iconClass: 'text-amber-600', bar: 'bg-amber-500' },
    { key: 'critical' as const, label: 'Critical', range: 'Score below 60', icon: AlertTriangle, border: 'border-red-500', iconClass: 'text-red-600', bar: 'bg-red-500' },
  ]

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Users className="w-8 h-8 text-blue-600" />
              Supplier Relationship Management
            </h1>
            <p className="text-gray-600 mt-2">Tiers, health and engagement from purchase orders, contracts, evaluations and supplier meetings</p>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={handleScheduleQBR} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              Schedule QBR
            </button>
            <button onClick={handleLogMeetings} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition flex items-center gap-2">
              <FileText className="w-4 h-4" />
              Log Meeting
            </button>
            <button onClick={handleTrackActionItems} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4" />
              Action Items
            </button>
            <button onClick={handleMeasureSatisfaction} className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition flex items-center gap-2">
              <Heart className="w-4 h-4" />
              Satisfaction
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button onClick={handlePerformanceReview} className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition flex items-center justify-center gap-2">
            <BarChart3 className="w-4 h-4" />
            <span>Performance Review</span>
          </button>
          <button onClick={handleSupplierDevelopment} className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition flex items-center justify-center gap-2">
            <BookOpen className="w-4 h-4" />
            <span>Supplier Development</span>
          </button>
        </div>

        {insights.error && (
          <div className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2 flex items-center justify-between">
            <span>Could not load supplier relationships: {insights.error}</span>
            <button onClick={insights.retry} className="underline">Retry</button>
          </div>
        )}

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mt-6">
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-blue-600 text-sm font-medium">Total Suppliers</span>
              <Building2 className="w-5 h-5 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{insights.loading && !s ? '…' : s?.totalSuppliers ?? 0}</div>
            <div className="text-sm text-gray-600 mt-2">{s?.activeSuppliers ?? 0} active · {s?.newThisQuarter ?? 0} added this quarter</div>
          </div>

          <div className="bg-gradient-to-br from-purple-50 to-purple-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-purple-600 text-sm font-medium">Strategic Partners</span>
              <Award className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{s?.strategic ?? 0}</div>
            <div className="text-sm text-gray-600">{pct(s?.strategic ?? 0, s?.totalSuppliers ?? 0)}% of suppliers</div>
          </div>

          <div className="bg-gradient-to-br from-green-50 to-green-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-green-600 text-sm font-medium">Avg Performance</span>
              <TrendingUp className="w-5 h-5 text-green-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{scoreText(s?.avgPerformance ?? null)}</div>
            <div className="text-sm text-gray-600 mt-2">latest evaluation of {s?.evaluated ?? 0} supplier(s)</div>
          </div>

          <div className="bg-gradient-to-br from-amber-50 to-amber-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-amber-600 text-sm font-medium">At Risk</span>
              <Shield className="w-5 h-5 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{s?.vendorsAtRisk ?? 0}</div>
            <div className="text-sm text-gray-600">{s?.spendAtRiskShare ?? 0}% of committed spend</div>
          </div>

          <div className="bg-gradient-to-br from-rose-50 to-rose-100 p-3 rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-rose-600 text-sm font-medium">Engagement Score</span>
              <Heart className="w-5 h-5 text-rose-600" />
            </div>
            <div className="text-2xl font-bold text-gray-900">{scoreText(s?.engagementScore ?? null)}</div>
            <div className="text-sm text-gray-600">{s?.scoredEngagements ?? 0} scored review(s)/survey(s), last 12 months</div>
          </div>
        </div>
      </div>

      {/* Supplier Health Dashboard */}
      {showHealthDashboard && (
        <div className="bg-gradient-to-r from-teal-50 to-cyan-50 rounded-xl shadow-sm p-3 border border-teal-200">
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-teal-600 rounded-lg">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-gray-900">Supplier Health</h2>
                <p className="text-sm text-gray-600">
                  Bands from each supplier&apos;s latest evaluation · {h?.unassessed ?? 0} supplier(s) not evaluated yet
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowScorecards(!showScorecards)}
                className="px-4 py-2 bg-teal-600 text-white rounded-lg hover:bg-teal-700 transition flex items-center gap-2"
              >
                <BarChart3 className="w-4 h-4" />
                {showScorecards ? 'Hide' : 'View'} Scorecards
              </button>
              <button onClick={() => setShowHealthDashboard(false)} className="text-gray-400 hover:text-gray-600">
                ×
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            {healthCards.map((c) => {
              const count = h?.[c.key] ?? 0
              const share = pct(count, h?.evaluated ?? 0)
              const Icon = c.icon
              return (
                <div key={c.key} className={`bg-white rounded-lg p-3 border-l-4 ${c.border}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-600">{c.label}</span>
                    <Icon className={`w-5 h-5 ${c.iconClass}`} />
                  </div>
                  <div className="text-3xl font-bold text-gray-900">{count}</div>
                  <div className="text-xs text-gray-600 mt-1">{c.range}</div>
                  <div className="mt-2 flex items-center gap-1">
                    <div className="flex-1 bg-gray-200 rounded-full h-2">
                      <div className={`${c.bar} h-2 rounded-full`} style={{ width: `${share}%` }} />
                    </div>
                    <span className="text-xs text-gray-600">{share}%</span>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Alerts derived from evaluations, engagements and spend */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(data?.alerts ?? []).length === 0 && (
              <div className="bg-white rounded-lg p-3 text-sm text-gray-500 md:col-span-3">No supplier alerts.</div>
            )}
            {(data?.alerts ?? []).map((a) => {
              const st = ALERT_STYLE[a.kind]
              const Icon = st.icon
              return (
                <div key={`${a.kind}-${a.supplierId}`} className="bg-white rounded-lg p-3 flex items-start gap-3">
                  <Icon className={`w-5 h-5 mt-0.5 ${st.iconClass}`} />
                  <div className="flex-1">
                    <h4 className="text-sm font-semibold text-gray-900">{st.title}</h4>
                    <p className="text-xs text-gray-600 mt-1">{a.supplierName}: {a.message}</p>
                    {st.href ? (
                      <Link href={st.href} className={`text-xs font-medium mt-1 inline-block ${st.linkClass}`}>{st.link} →</Link>
                    ) : (
                      <button onClick={handleTrackActionItems} className={`text-xs font-medium mt-1 ${st.linkClass}`}>{st.link} →</button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Supplier Scorecards */}
      {showScorecards && (
        <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-blue-600" />
              Supplier Scorecards (top spend, evaluated)
            </h2>
            <button onClick={() => setShowScorecards(false)} className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition">
              Close Scorecards
            </button>
          </div>
          {scorecardSuppliers.length === 0 && (
            <p className="text-sm text-gray-500">
              No supplier has been evaluated yet. <Link href="/procurement/supplier-scorecard" className="text-blue-600 underline">Evaluate a supplier</Link>.
            </p>
          )}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {scorecardSuppliers.map((supplier) => (
              <div key={supplier.id} className="border border-gray-200 rounded-lg p-5 bg-gray-50">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{supplier.name}</h3>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${TIER_CLASS[supplier.tier]}`}>{(supplier.tier ?? '').toUpperCase()}</span>
                      <span className="text-xs text-gray-600">{supplier.category}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-bold text-blue-600">{scoreText(supplier.performanceScore)}</div>
                    <div className="text-xs text-gray-600">Evaluated {supplier.lastReview ?? '—'}</div>
                  </div>
                </div>
                <div className="space-y-3">
                  {([
                    ['Quality', supplier.scores!.quality, 'bg-green-500'],
                    ['Delivery', supplier.scores!.delivery, 'bg-blue-500'],
                    ['Price', supplier.scores!.price, 'bg-amber-500'],
                    ['Responsiveness', supplier.scores!.responsiveness, 'bg-purple-500'],
                    ['Compliance', supplier.scores!.compliance, 'bg-teal-500'],
                  ] as const).map(([label, value, bar]) => (
                    <div key={label}>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="text-gray-600">{label}</span>
                        <span className="font-medium text-gray-900">{value}/100</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div className={`${bar} h-2 rounded-full`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-gray-200">
                  <div>
                    <div className="text-xs text-gray-600">Committed spend</div>
                    <div className="text-sm font-bold text-gray-900">{money(supplier.spend)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600">Active contracts</div>
                    <div className="text-sm font-bold text-gray-900">{supplier.activeContracts}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-600">Risk</div>
                    <div className={`text-sm font-bold capitalize ${RISK_CLASS[supplier.riskLevel]}`}>{supplier.riskLevel}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {['overview', 'suppliers', 'risk', 'engagement'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                activeTab === tab ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900">Evaluation Scores by Tier</h3>
                  <p className="text-xs text-gray-500 mb-2">Average overall score of evaluations made each month, by the supplier&apos;s current tier</p>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={data?.performanceTrend ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" stroke="#6B7280" />
                      <YAxis stroke="#6B7280" domain={[0, 100]} />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                      <Legend />
                      <Line type="monotone" dataKey="strategic" stroke="#8B5CF6" strokeWidth={2} dot={{ r: 4 }} name="Strategic" connectNulls />
                      <Line type="monotone" dataKey="preferred" stroke="#3B82F6" strokeWidth={2} dot={{ r: 4 }} name="Preferred" connectNulls />
                      <Line type="monotone" dataKey="approved" stroke="#10B981" strokeWidth={2} dot={{ r: 4 }} name="Approved" connectNulls />
                      <Line type="monotone" dataKey="probation" stroke="#F59E0B" strokeWidth={2} dot={{ r: 4 }} name="Probation" connectNulls />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900">Committed Spend by Supplier Category</h3>
                  <p className="text-xs text-gray-500 mb-2">Approved purchase orders onwards</p>
                  {(data?.categoryDistribution ?? []).length === 0 ? (
                    <p className="text-sm text-gray-500 py-12 text-center">No committed purchase orders with a known supplier yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <RePieChart>
                        <Pie
                          data={data?.categoryDistribution ?? []}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          outerRadius={100}
                          fill="#8884d8"
                          dataKey="value"
                        >
                          {(data?.categoryDistribution ?? []).map((entry, index) => (
                            <Cell key={`cell-${entry.name}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value: number) => money(value)} />
                      </RePieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900">Relationship Health</h3>
                <p className="text-xs text-gray-500 mb-2">Average of the latest evaluation sub-scores; engagement = average review and survey score (last 12 months)</p>
                {(data?.relationshipHealth ?? []).every((x) => x.score === null) ? (
                  <p className="text-sm text-gray-500 py-12 text-center">No evaluations or scored engagements yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={350}>
                    <RadarChart data={(data?.relationshipHealth ?? []).map((x) => ({ ...x, score: x.score ?? 0 }))}>
                      <PolarGrid stroke="#E5E7EB" />
                      <PolarAngleAxis dataKey="aspect" stroke="#6B7280" />
                      <PolarRadiusAxis angle={90} domain={[0, 100]} stroke="#6B7280" />
                      <Radar name="Score" dataKey="score" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.5} />
                      <Legend />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Upcoming Activities */}
              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-4 border-b border-gray-200">
                  <h3 className="text-lg font-semibold text-gray-900">Upcoming Engagement Activities</h3>
                </div>
                <div className="p-4 space-y-3">
                  {engagementActivities.length === 0 && (
                    <p className="text-sm text-gray-500">No engagements yet. Use Schedule QBR or Log Meeting to add one.</p>
                  )}
                  {engagementActivities.map((activity) => (
                    <button key={activity.id} onClick={() => openEngagement(activity)} className="w-full text-left flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition">
                      <div className="flex items-center gap-2">
                        <div className={`p-2 rounded-lg ${
                          activity.type === 'meeting' ? 'bg-blue-100 text-blue-600' :
                          activity.type === 'audit' ? 'bg-amber-100 text-amber-600' :
                          activity.type === 'training' ? 'bg-green-100 text-green-600' :
                          'bg-purple-100 text-purple-600'
                        }`}>
                          {['meeting', 'qbr'].includes(activity.type) && <MessageSquare className="w-5 h-5" />}
                          {activity.type === 'audit' && <Shield className="w-5 h-5" />}
                          {['training', 'development', 'event'].includes(activity.type) && <Award className="w-5 h-5" />}
                          {['review', 'survey'].includes(activity.type) && <Star className="w-5 h-5" />}
                        </div>
                        <div>
                          <div className="font-medium text-gray-900">{activity.subject}</div>
                          <div className="text-sm text-gray-600">{ENGAGEMENT_TYPE_LABEL[activity.type]} · {activity.supplierName || 'All suppliers'}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium text-gray-900">{activity.scheduledDate}</div>
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                          activity.status === 'completed' ? 'bg-green-100 text-green-700' :
                          activity.status === 'scheduled' ? 'bg-blue-100 text-blue-700' :
                          'bg-yellow-100 text-yellow-700'
                        }`}>
                          {activity.status}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'suppliers' && (
            <div className="space-y-2">
              <div className="flex flex-col md:flex-row gap-2">
                <input
                  className="flex-1 px-3 py-2 border rounded-lg"
                  placeholder="Search by name, code or category"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                <select className="px-3 py-2 border rounded-lg" value={filterTier} onChange={(e) => setFilterTier(e.target.value as 'all' | Tier)}>
                  <option value="all">All tiers</option>
                  <option value="strategic">Strategic</option>
                  <option value="preferred">Preferred</option>
                  <option value="approved">Approved</option>
                  <option value="probation">Probation</option>
                </select>
              </div>
              <p className="text-xs text-gray-500">Tier rule: {data?.tierRule}</p>
              {visibleSuppliers.length === 0 && <p className="text-sm text-gray-500">No suppliers match.</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {visibleSuppliers.map((supplier) => (
                  <div key={supplier.id} className="bg-white border border-gray-200 rounded-lg p-3 hover:shadow-md transition">
                    <div className="flex items-start justify-between mb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-gray-900">{supplier.name}</h4>
                          <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${TIER_CLASS[supplier.tier]}`}>{supplier.tier}</span>
                        </div>
                        <div className="text-sm text-gray-600 mt-1">{supplier.category}{supplier.code ? ` · ${supplier.code}` : ''}</div>
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                        supplier.status === 'active' ? 'bg-green-100 text-green-700' :
                        supplier.status === 'blacklisted' ? 'bg-red-100 text-red-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {supplier.status === 'active' ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        {(supplier.status ?? '').replace(/_/g, ' ')}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <div>
                        <div className="text-xs text-gray-500">Latest evaluation</div>
                        {supplier.performanceScore === null ? (
                          <div className="text-sm text-gray-500">Not evaluated</div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                              <div
                                className={`h-2 rounded-full ${supplier.performanceScore >= 85 ? 'bg-green-500' : supplier.performanceScore >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                style={{ width: `${Math.min(100, supplier.performanceScore)}%` }}
                              />
                            </div>
                            <span className="text-sm font-medium">{supplier.performanceScore}</span>
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs text-gray-500">Risk</div>
                        <div className={`text-sm font-medium capitalize ${RISK_CLASS[supplier.riskLevel]}`}>
                          {supplier.riskLevel}{supplier.openRisks ? ` · ${supplier.openRisks} open` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600 mb-3">
                      <span>Spend {money(supplier.spend)} ({supplier.spendShare}%)</span>
                      <span className="flex items-center gap-1">
                        <FileText className="w-4 h-4" />
                        {supplier.activeContracts} active contract(s)
                      </span>
                      {supplier.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-4 h-4" />
                          {supplier.location}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mb-3">
                      Last engagement {supplier.lastEngagement ?? '—'} · next {supplier.nextEngagement ?? '—'}
                      {supplier.openActionItems ? ` · ${supplier.openActionItems} open action item(s)` : ''}
                      {supplier.overdueActionItems ? ` (${supplier.overdueActionItems} overdue)` : ''}
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-gray-200">
                      <Link href={`/procurement/vendors/${supplier.id}`} className="flex-1 px-3 py-1 bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition flex items-center justify-center gap-1">
                        <Eye className="w-4 h-4" />
                        View
                      </Link>
                      <button onClick={() => openSchedule('meeting', supplier)} className="flex-1 px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition flex items-center justify-center gap-1">
                        <MessageSquare className="w-4 h-4" />
                        Engage
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'risk' && (
            <div className="space-y-3">
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900">Supplier Risk Matrix</h3>
                <p className="text-xs text-gray-500 mb-2">Impact = share of committed spend; likelihood = 100 minus the latest evaluation score; bubble = spend</p>
                {(data?.riskMatrix ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500 py-12 text-center">Needs suppliers that are both evaluated and have committed spend.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={360}>
                    <ScatterChart>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis type="number" dataKey="probability" name="Likelihood" domain={[0, 100]} stroke="#6B7280" />
                      <YAxis type="number" dataKey="impact" name="Spend share %" domain={[0, 100]} stroke="#6B7280" />
                      <ZAxis type="number" dataKey="spend" range={[60, 400]} name="Spend" />
                      <Tooltip
                        cursor={{ strokeDasharray: '3 3' }}
                        content={({ payload }) => {
                          const p = payload?.[0]?.payload as RelationshipInsights['riskMatrix'][number] | undefined
                          return p ? (
                            <div className="bg-white border rounded p-2 text-xs">
                              <div className="font-semibold">{p.supplier}</div>
                              <div>Spend share {p.impact}% · likelihood {p.probability}</div>
                              <div>Spend {money(p.spend)}</div>
                            </div>
                          ) : null
                        }}
                      />
                      <Scatter data={data?.riskMatrix ?? []} fill="#EF4444" />
                    </ScatterChart>
                  </ResponsiveContainer>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500 border-b">
                      <th className="py-2">Supplier</th>
                      <th>Risk</th>
                      <th>Evaluation</th>
                      <th>Open register risks</th>
                      <th className="text-right">Spend share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suppliers
                      .filter((x) => x.riskLevel !== 'unassessed' || x.openRisks > 0)
                      .map((x) => (
                        <tr key={x.id} className="border-b">
                          <td className="py-2">{x.name}</td>
                          <td className={`capitalize ${RISK_CLASS[x.riskLevel]}`}>{x.riskLevel}</td>
                          <td>{scoreText(x.performanceScore)}</td>
                          <td>{x.openRisks}</td>
                          <td className="text-right">{x.spendShare}%</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'engagement' && (
            <div className="space-y-2">
              <p className="text-sm text-gray-600">
                {s?.upcomingEngagements ?? 0} upcoming · {s?.openActionItems ?? 0} open action item(s)
              </p>
              {engagements.length === 0 && <p className="text-sm text-gray-500">No engagements yet.</p>}
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2">Date</th>
                    <th>Type</th>
                    <th>Supplier</th>
                    <th>Subject</th>
                    <th>Status</th>
                    <th>Score</th>
                    <th>Open items</th>
                  </tr>
                </thead>
                <tbody>
                  {[...engagements]
                    .sort((x, y) => (y.scheduledDate ?? '').localeCompare(x.scheduledDate ?? ''))
                    .map((e) => (
                      <tr key={e.id} className="border-b hover:bg-gray-50 cursor-pointer" onClick={() => openEngagement(e)}>
                        <td className="py-2">{e.scheduledDate}</td>
                        <td>{ENGAGEMENT_TYPE_LABEL[e.type]}</td>
                        <td>{e.supplierName || 'All suppliers'}</td>
                        <td>{e.subject}</td>
                        <td className="capitalize">{e.status}</td>
                        <td>{SCORED_ENGAGEMENTS.includes(e.type) ? scoreText(e.score ?? null) : '—'}</td>
                        <td>{e.actionItems.filter((a) => !a.done).length}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {/* Schedule / log an engagement */}
      {scheduleForm.open && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setScheduleForm((f) => ({ ...f, open: false }))}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Schedule {ENGAGEMENT_TYPE_LABEL[scheduleForm.type]}</h3>
            {engError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{engError}</div>}
            <select className="w-full px-3 py-2 border rounded-lg" value={scheduleForm.type} onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value as EngagementType })}>
              {(Object.keys(ENGAGEMENT_TYPE_LABEL) as EngagementType[]).map((t) => <option key={t} value={t}>{ENGAGEMENT_TYPE_LABEL[t]}</option>)}
            </select>
            <select className="w-full px-3 py-2 border rounded-lg" value={scheduleForm.supplierId} onChange={(e) => setScheduleForm({ ...scheduleForm, supplierId: e.target.value })}>
              <option value="">{scheduleForm.type === 'event' ? 'All suppliers' : 'Supplier *'}</option>
              {suppliers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <input className="w-full px-3 py-2 border rounded-lg" placeholder="Subject *" value={scheduleForm.subject} onChange={(e) => setScheduleForm({ ...scheduleForm, subject: e.target.value })} />
            <input type="date" className="w-full px-3 py-2 border rounded-lg" value={scheduleForm.scheduledDate} onChange={(e) => setScheduleForm({ ...scheduleForm, scheduledDate: e.target.value })} />
            <input className="w-full px-3 py-2 border rounded-lg" placeholder="Attendees (comma separated)" value={scheduleForm.attendees} onChange={(e) => setScheduleForm({ ...scheduleForm, attendees: e.target.value })} />
            <textarea rows={3} className="w-full px-3 py-2 border rounded-lg" placeholder="Agenda" value={scheduleForm.agenda} onChange={(e) => setScheduleForm({ ...scheduleForm, agenda: e.target.value })} />
            <div className="flex justify-end gap-2">
              <button onClick={() => setScheduleForm((f) => ({ ...f, open: false }))} className="px-4 py-2 border rounded-lg">Cancel</button>
              <button onClick={saveSchedule} disabled={engBusy} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">{engBusy ? 'Saving…' : 'Schedule'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Engagement detail */}
      {openEng && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setOpenEng(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">{openEng.subject}</h3>
            {engError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{engError}</div>}
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-gray-500">Type:</span> {ENGAGEMENT_TYPE_LABEL[openEng.type]}</div>
              <div><span className="text-gray-500">Supplier:</span> {openEng.supplierName || 'All suppliers'}</div>
              <div><span className="text-gray-500">Date:</span> {openEng.scheduledDate}</div>
              <div><span className="text-gray-500">Status:</span> {openEng.status}</div>
              <div className="col-span-2"><span className="text-gray-500">Attendees:</span> {(openEng.attendees ?? []).join(', ') || '—'}</div>
              {openEng.agenda && <div className="col-span-2 whitespace-pre-line"><span className="text-gray-500">Agenda:</span> {openEng.agenda}</div>}
              {openEng.outcome && <div className="col-span-2 whitespace-pre-line"><span className="text-gray-500">Outcome:</span> {openEng.outcome}</div>}
              {openEng.score != null && <div><span className="text-gray-500">Score:</span> {openEng.score}</div>}
              {openEng.cancelReason && <div className="col-span-2"><span className="text-gray-500">Cancelled:</span> {openEng.cancelReason}</div>}
            </div>
            <div className="border-t pt-2">
              <h4 className="font-medium mb-1">Action items</h4>
              {(openEng.actionItems ?? []).length === 0 && <p className="text-sm text-gray-500">None yet.</p>}
              {(openEng.actionItems ?? []).map((a) => (
                <label key={a.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={a.done} onChange={(e) => toggleItem(openEng, a.id, e.target.checked)} />
                  <span className={a.done ? 'line-through text-gray-500' : ''}>{a.text}</span>
                  <span className="text-xs text-gray-500">{a.owner ?? ''} {a.dueDate ? `· due ${a.dueDate}` : ''}</span>
                </label>
              ))}
              {openEng.status !== 'cancelled' && (
                <div className="grid grid-cols-4 gap-2 mt-2">
                  <input className="col-span-2 px-2 py-1 border rounded text-sm" placeholder="New action item" value={completeForm.itemText} onChange={(e) => setCompleteForm({ ...completeForm, itemText: e.target.value })} />
                  <input className="px-2 py-1 border rounded text-sm" placeholder="Owner" value={completeForm.itemOwner} onChange={(e) => setCompleteForm({ ...completeForm, itemOwner: e.target.value })} />
                  <input type="date" className="px-2 py-1 border rounded text-sm" value={completeForm.itemDue} onChange={(e) => setCompleteForm({ ...completeForm, itemDue: e.target.value })} />
                  <button
                    disabled={engBusy || !completeForm.itemText.trim()}
                    onClick={() =>
                      engAction(() =>
                        supplierEngagementService.addActionItem(openEng.id, {
                          text: (completeForm.itemText ?? '').trim(),
                          owner: (completeForm.itemOwner ?? '').trim() || undefined,
                          dueDate: completeForm.itemDue || undefined,
                        }),
                      )
                    }
                    className="col-span-4 px-3 py-1 border rounded text-sm hover:bg-gray-50 disabled:opacity-50"
                  >
                    Add Action Item
                  </button>
                </div>
              )}
            </div>
            {openEng.status === 'scheduled' && (
              <div className="border-t pt-2 space-y-2">
                <textarea rows={2} className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="Outcome / minutes (needed to complete)" value={completeForm.outcome} onChange={(e) => setCompleteForm({ ...completeForm, outcome: e.target.value })} />
                {SCORED_ENGAGEMENTS.includes(openEng.type) && (
                  <input type="number" min={0} max={100} className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="Score 0-100 (needed)" value={completeForm.score} onChange={(e) => setCompleteForm({ ...completeForm, score: e.target.value })} />
                )}
                <input className="w-full px-3 py-2 border rounded-lg text-sm" placeholder="Reason (to cancel)" value={completeForm.cancelReason} onChange={(e) => setCompleteForm({ ...completeForm, cancelReason: e.target.value })} />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => setOpenEng(null)} className="px-4 py-2 border rounded-lg">Close</button>
              {openEng.status === 'scheduled' && (
                <>
                  <button
                    disabled={engBusy || !completeForm.cancelReason.trim()}
                    onClick={() => engAction(() => supplierEngagementService.cancel(openEng.id, (completeForm.cancelReason ?? '').trim()))}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg disabled:opacity-50"
                  >
                    Cancel Engagement
                  </button>
                  <button
                    disabled={engBusy}
                    onClick={() =>
                      engAction(() =>
                        supplierEngagementService.complete(openEng.id, {
                          outcome: completeForm.outcome,
                          score: completeForm.score === '' ? undefined : Number(completeForm.score),
                        }),
                      )
                    }
                    className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
                  >
                    Mark Completed
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Open action items across engagements */}
      {showActionItems && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowActionItems(false)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-3 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold">Supplier Action Items</h3>
            {engError && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{engError}</div>}
            {engagements.flatMap((e) => e.actionItems.map((a) => ({ e, a }))).length === 0 && (
              <p className="text-sm text-gray-500">No action items. Add them on an engagement.</p>
            )}
            {engagements.flatMap((e) => e.actionItems.map((a) => ({ e, a })))
              .sort((x, y) => Number(x.a.done) - Number(y.a.done))
              .map(({ e, a }) => (
                <label key={a.id} className="flex items-start gap-2 text-sm border-b pb-2">
                  <input type="checkbox" className="mt-1" checked={a.done} onChange={(ev) => toggleItem(e, a.id, ev.target.checked)} />
                  <span className="flex-1">
                    <span className={a.done ? 'line-through text-gray-500' : 'font-medium'}>{a.text}</span>
                    <span className="block text-xs text-gray-500">
                      {e.supplierName || 'All suppliers'} · {e.subject} {a.owner ? `· ${a.owner}` : ''} {a.dueDate ? `· due ${a.dueDate}` : ''}
                    </span>
                  </span>
                </label>
              ))}
            <div className="flex justify-end">
              <button onClick={() => setShowActionItems(false)} className="px-4 py-2 border rounded-lg">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
