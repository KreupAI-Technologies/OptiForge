'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react'
import {
  Search,
  Filter,
  TrendingUp,
  Target,
  Users,
  BarChart3,
  Activity,
  Download,
  Plus,
  Eye,
  Edit,
  CheckCircle,
  Clock,
  Banknote,
  Package,
  Shield,
  Award,
  Calendar,
  RefreshCw,
} from 'lucide-react'
import {
  CreateSourcingProjectModal,
  AnalyzeSpendModal,
  DevelopStrategyModal,
  TrackImplementationModal
} from '@/components/procurement/StrategicSourcingModals'
import { procurementPagesService } from '@/services/procurement-pages.service'
import { exportToCsv } from '@/lib/export'
import { money } from '@/components/ui/LiveTabShell'
import {
  EditStrategyModal,
  STRATEGY_STATUSES,
  ViewStrategyModal,
  type SourcingStrategyRecord,
} from './SourcingStrategyRecordModals'
import {
  LineChart,
  Line,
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
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts'

interface SourcingStrategy {
  id: string
  code: string
  category: string
  status: 'active' | 'planning' | 'review' | 'expired'
  rawStatus: string
  spend: number
  savingsTarget: number
  actualSavings: number
  suppliers: number
  leadSupplier: string
  riskLevel: 'low' | 'medium' | 'high'
  nextReview: string
  strategy: string
  owner: string
}

const STATUS_VIEW: Record<string, SourcingStrategy['status']> = {
  planned: 'planning',
  active: 'active',
  in_progress: 'active',
  on_hold: 'review',
  completed: 'expired',
  cancelled: 'expired',
}

function toStrategyRow(r: SourcingStrategyRecord): SourcingStrategy {
  const details = (r.details ?? {}) as Record<string, unknown>
  const risk = String(details.riskLevel ?? 'medium').toLowerCase()
  return {
    id: r.id,
    code: r.strategyCode || r.id.slice(0, 8).toUpperCase(),
    category: r.category || '—',
    status: STATUS_VIEW[r.status] ?? 'planning',
    rawStatus: r.status,
    spend: Number(r.spendUnderManagement) || 0,
    savingsTarget: Number(r.targetSavings) || 0,
    actualSavings: Number(r.achievedSavings) || 0,
    suppliers: Array.isArray(details.suppliers) ? (details.suppliers ?? []).length : Number(details.suppliers) || 0,
    leadSupplier: String(details.leadSupplier ?? ''),
    riskLevel: (['low', 'medium', 'high'].includes(risk) ? risk : 'medium') as SourcingStrategy['riskLevel'],
    nextReview: r.targetDate ? String(r.targetDate).slice(0, 10) : '',
    strategy: r.name,
    owner: r.owner ?? '',
  }
}

interface CategorySpend {
  category: string
  current: number
  previous: number
  budget: number | null
  variance: number | null
  trend: 'up' | 'down' | 'stable'
  suppliersBefore: number
  suppliersNow: number
}

interface CategoryRisk {
  category: string
  value: number
  impact: number
  probability: number | null
  evaluatedVendors: number
  quadrant: 'high' | 'medium' | 'low' | 'unassessed'
}

interface SourcingInsights {
  summary: {
    spendUnderManagement: number
    targetSavings: number
    achievedSavings: number
    achievement: number | null
    active: number
    planned: number
    underReview: number
    spend12m: number
    managedShare: number | null
    consolidation: { before: number; now: number; reduction: number | null }
    openOpportunities: number
    openOpportunityValue: number
    highRiskSpend: number
    openRfqs: number
    openRfqValue: number
    avgSupplierScore: number | null
    scoredSuppliers: number
  }
  categorySpendData: CategorySpend[]
  opportunities: SupplierOpportunity[]
  pipeline: { stage: SupplierOpportunity['status']; count: number; value: number }[]
  spendTrendData: { month: string; actual: number; budget: number | null }[]
  quarterlySavings: { quarter: string; target: number; actual: number }[]
  riskMatrixData: CategoryRisk[]
  topSuppliers: { vendorId: string; supplier: string; spend: number; score: number | null; contracts: number }[]
  mitigations: {
    id: string
    category: string
    supplier: string | null
    riskLevel: string
    mitigationPlan: string
    status: string
    reviewDate: string | null
  }[]
}

const QUADRANT_STYLE: Record<CategoryRisk['quadrant'], string> = {
  high: 'bg-red-50 border-red-200 text-red-700',
  medium: 'bg-yellow-50 border-yellow-200 text-yellow-700',
  low: 'bg-green-50 border-green-200 text-green-700',
  unassessed: 'bg-gray-50 border-gray-200 text-gray-600',
}

interface SupplierOpportunity {
  id: string
  title: string
  owner: string
  category: string
  opportunityType: string
  potentialSavings: number
  realizedSavings: number
  implementation: string
  priority: 'high' | 'medium' | 'low'
  status: 'identified' | 'evaluating' | 'implementing' | 'realized'
}

/** Average progress of the milestones that have a name, 0 to 100. */
const milestoneProgress = (milestones: { name?: string; progress?: number }[] = []) => {
  const named = milestones.filter((m) => m.name?.trim());
  return named.length ? Math.round(named.reduce((sum, m) => sum + (Number(m.progress) || 0), 0) / named.length) : 0;
};

export default function StrategicSourcing() {
  const [activeTab, setActiveTab] = useState('overview')

  // Modal states
  const [isCreateProjectModalOpen, setIsCreateProjectModalOpen] = useState(false)
  const [isAnalyzeSpendModalOpen, setIsAnalyzeSpendModalOpen] = useState(false)
  const [isDevelopStrategyModalOpen, setIsDevelopStrategyModalOpen] = useState(false)
  const [isTrackImplementationModalOpen, setIsTrackImplementationModalOpen] = useState(false)
  const [selectedProject, setSelectedProject] = useState<any>(null)
  const [selectedStrategy, setSelectedStrategy] = useState<SourcingStrategy | null>(null)
  const [filterCategory, setFilterCategory] = useState('all')
  const [searchTerm, setSearchTerm] = useState('')

  // Sourcing strategies (procurement/sourcing-strategies)
  const [strategies, setStrategies] = useState<SourcingStrategy[]>([])
  const [records, setRecords] = useState<SourcingStrategyRecord[]>([])
  const [viewing, setViewing] = useState<SourcingStrategyRecord | null>(null)
  const [editing, setEditing] = useState<SourcingStrategyRecord | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [showMoreFilters, setShowMoreFilters] = useState(false)
  const [filterStatus, setFilterStatus] = useState('all')
  const recordOf = (id: string) => records.find((r) => r.id === id) ?? null

  const loadStrategies = React.useCallback(async () => {
    try {
      const rows = (await procurementPagesService.getSourcingStrategies()) as SourcingStrategyRecord[]
      setRecords(rows)
      setStrategies(rows.map(toStrategyRow))
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Failed to load sourcing strategies')
    }
  }, [])

  useEffect(() => {
    void loadStrategies()
  }, [loadStrategies])

  useEffect(() => {
    const loadInsights = async () => {
      try {
        const data = await procurementPagesService.getStrategicSourcingInsights()
        setInsights(data as SourcingInsights)
      } catch (error) {
        setLoadError(error instanceof Error ? error.message : 'Failed to load sourcing insights')
      }
    }
    void loadInsights()
  }, [])

  // Everything below comes from GET /procurement/insights/strategic-sourcing.
  const [insights, setInsights] = useState<SourcingInsights | null>(null)
  const summary = insights?.summary
  const categorySpendData = insights?.categorySpendData ?? []
  const opportunities = insights?.opportunities ?? []
  const spendTrendData = insights?.spendTrendData ?? []
  const riskMatrixData = insights?.riskMatrixData ?? []
  const assessedRisk = riskMatrixData.filter((r) => r.probability !== null)
  const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n}%`)

  const COLORS = ['var(--chart-1)', 'var(--chart-4)', 'var(--chart-2)', 'var(--chart-6)', 'var(--chart-3)', 'var(--chart-6)']

  const stamp = () => new Date().toISOString().slice(0, 10)

  const handleExportSpendTrend = () => {
    exportToCsv(`sourcing-spend-trend-${stamp()}.csv`, spendTrendData)
  }

  // One file: category spend, opportunities and strategies as shown on screen.
  const handleExportInsights = () => {
    const rows = [
      ...categorySpendData.map((c) => ({ section: 'Category spend', name: c.category, value: c.current, detail: c.trend })),
      ...opportunities.map((o) => ({
        section: 'Opportunity',
        name: `${o.title} - ${o.category}`,
        value: o.potentialSavings,
        detail: `${o.opportunityType} (${o.status})`,
      })),
      ...strategies.map((st) => ({
        section: 'Strategy',
        name: `${st.code} ${st.strategy}`,
        value: st.actualSavings,
        detail: `target ${st.savingsTarget}, ${st.rawStatus}`,
      })),
    ]
    if (rows.length === 0) {
      setLoadError('Nothing to export yet.')
      return
    }
    exportToCsv(`strategic-sourcing-insights-${stamp()}.csv`, rows)
  }

  return (
    <div className="p-3 space-y-2 bg-gray-50 min-h-screen">
      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}
      {/* Header */}
      <div className="bg-white rounded-lg p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
              Strategic Sourcing Management
            </h1>
            <p className="text-gray-600 mt-2">Optimize procurement strategies and maximize cost savings</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => setIsAnalyzeSpendModalOpen(true)}
            >
              <BarChart3 />
              Analyze Spend
            </Button>
            <Button
              variant="outline"
              onClick={() => setIsDevelopStrategyModalOpen(true)}
            >
              <Award />
              Develop Strategy
            </Button>
            <Button
              variant="outline"
              onClick={() => setIsTrackImplementationModalOpen(true)}
            >
              <Activity />
              Track Progress
            </Button>
            <Button
              onClick={() => setIsCreateProjectModalOpen(true)}
            >
              <Plus />
              New Project
            </Button>
          </div>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Spend Under Management</span>
              <Banknote className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{summary ? money(summary.spendUnderManagement) : '—'}</div>
            <div className="text-sm text-gray-600 mt-2">
              {summary?.managedShare != null ? `${summary.managedShare}% of last 12 months' spend` : 'No purchase orders in the last 12 months'}
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Achieved Savings (strategies)</span>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{summary ? money(summary.achievedSavings) : '—'}</div>
            <div className="text-sm text-gray-600 mt-2">
              {summary?.achievement != null ? `${summary.achievement}% of ${money(summary.targetSavings)} target` : 'No savings target set'}
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Active Strategies</span>
              <Target className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{summary ? summary.active : '—'}</div>
            <div className="text-sm text-gray-600 mt-2">
              {summary ? `${summary.planned} planned, ${summary.underReview} on hold` : ''}
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm font-medium">Supplier Consolidation</span>
              <Users className="h-4 w-4 text-gray-400" />
            </div>
            <div className="text-xl font-semibold text-gray-900">{pct(summary?.consolidation.reduction)}</div>
            <div className="text-sm text-gray-600 mt-2">
              {summary ? `${summary.consolidation.before} → ${summary.consolidation.now} suppliers ordered from (prior vs last 12 months)` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-lg">
          {['overview', 'strategies', 'opportunities', 'analytics', 'risk'].map((tab) => (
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
          {activeTab === 'overview' && (
            <div className="space-y-2">
              {/* Pipeline figures */}
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">Sourcing Pipeline</h3>
                  <Button
                    onClick={handleExportInsights}
                  >
                    <Download />
                    Export Insights
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-sm font-medium text-gray-600 mb-1">Open savings opportunities</div>
                    <div className="text-xl font-semibold text-gray-900">{summary ? money(summary.openOpportunityValue) : '—'}</div>
                    <div className="text-xs text-gray-500 mt-1">{summary ? `${summary.openOpportunities} initiatives not yet realised` : ''}</div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-sm font-medium text-gray-600 mb-1">Spend in high-risk categories</div>
                    <div className="text-xl font-semibold text-gray-900">{summary ? money(summary.highRiskSpend) : '—'}</div>
                    <div className="text-xs text-gray-500 mt-1">20%+ of spend and weak supplier evaluations</div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-sm font-medium text-gray-600 mb-1">Open RFQs</div>
                    <div className="text-xl font-semibold text-gray-900">{summary ? summary.openRfqs : '—'}</div>
                    <div className="text-xs text-gray-500 mt-1">{summary ? `${money(summary.openRfqValue)} estimated` : ''}</div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-sm font-medium text-gray-600 mb-1">Average supplier score</div>
                    <div className="text-xl font-semibold text-gray-900">{summary?.avgSupplierScore != null ? `${summary.avgSupplierScore}/100` : '—'}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {summary ? `Latest evaluation of ${summary.scoredSuppliers} ordered-from suppliers` : ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* Spend Trend Analysis */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">Spend Trend Analysis</h3>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleExportSpendTrend}
                      disabled={spendTrendData.length === 0}
                      title="Export spend trend"
                    >
                      <Download />
                    </Button>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={spendTrendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" stroke="var(--chart-5)" />
                    <YAxis stroke="var(--chart-5)" tickFormatter={(value) => money(value)} />
                    <Tooltip
                      formatter={(value: number) => money(value)}
                      contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="actual" stroke="var(--chart-1)" strokeWidth={2} dot={{ r: 4 }} />
                    <Line type="monotone" dataKey="budget" name="budget (department budgets / 12)" stroke="var(--chart-4)" strokeWidth={2} strokeDasharray="5 5" connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              {/* Category Performance Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Category Spend Distribution */}
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Category Spend Distribution</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RePieChart>
                      <Pie
                        data={categorySpendData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ category, percent }) => `${category}: ${(percent * 100).toFixed(0)}%`}
                        outerRadius={100}
                        fill="var(--chart-3)"
                        dataKey="current"
                      >
                        {categorySpendData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: number) => money(value)} />
                    </RePieChart>
                  </ResponsiveContainer>
                </div>

                {/* Supplier Consolidation Progress */}
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Suppliers per Category (prior vs last 12 months)</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={categorySpendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="category" angle={-45} textAnchor="end" height={80} stroke="var(--chart-5)" />
                      <YAxis stroke="var(--chart-5)" />
                      <Tooltip contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #E5E7EB' }} />
                      <Legend />
                      <Bar dataKey="suppliersBefore" fill="var(--chart-5)" name="Prior 12 months" />
                      <Bar dataKey="suppliersNow" fill="var(--chart-1)" name="Last 12 months" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'strategies' && (
            <div className="space-y-2">
              {/* Filters */}
              <div className="flex items-center gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search strategies by ID, category, owner, or supplier..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                  />
                  {searchTerm && (
                    <button
                      onClick={() => setSearchTerm('')}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      ×
                    </button>
                  )}
                </div>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Categories</option>
                  {Array.from(new Set(strategies.map((x) => x.category).filter((c) => c && c !== '—'))).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <Button
                  variant="outline"
                  onClick={() => setShowMoreFilters((v) => !v)}
                >
                  <Filter />
                  {showMoreFilters ? 'Fewer Filters' : 'More Filters'}
                </Button>
                {showMoreFilters && (
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    aria-label="Status"
                    className="h-8 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="all">All Statuses</option>
                    {STRATEGY_STATUSES.map((st) => (
                      <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* Strategies Table */}
              <div className="overflow-x-auto">
                <DataGrid search={false} emptyText={null}>
                  <thead>
                    <tr>
                      <th>Strategy ID</th>
                      <th>Category</th>
                      <th>Annual Spend</th>
                      <th>Savings Target</th>
                      <th>Actual Savings</th>
                      <th>Performance</th>
                      <th>Risk</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {strategies
                      .filter((strategy) => {
                        if (filterCategory !== 'all' && strategy.category !== filterCategory) return false
                        if (filterStatus !== 'all' && strategy.rawStatus !== filterStatus) return false

                        // Apply search filter
                        if (searchTerm) {
                          const searchLower = searchTerm.toLowerCase()
                          return (
                            (strategy.id ?? '').toLowerCase().includes(searchLower) ||
                            (strategy.category ?? '').toLowerCase().includes(searchLower) ||
                            (strategy.owner ?? '').toLowerCase().includes(searchLower) ||
                            (strategy.leadSupplier ?? '').toLowerCase().includes(searchLower) ||
                            (strategy.strategy ?? '').toLowerCase().includes(searchLower)
                          )
                        }

                        return true
                      })
                      .map((strategy) => (
                      <tr key={strategy.id}>
                        <td>
                          <span className="font-medium text-gray-900">{strategy.code}</span>
                          <div className="text-xs text-gray-500">{strategy.strategy}</div>
                        </td>
                        <td>
                          <div>
                            <div className="font-medium text-gray-900">{strategy.category}</div>
                            <div className="text-gray-500">{strategy.suppliers} suppliers</div>
                          </div>
                        </td>
                        <td>
                          <span className="font-medium text-gray-900">{money(strategy.spend)}</span>
                        </td>
                        <td>
                          <span className="text-gray-900">{money(strategy.savingsTarget)}</span>
                        </td>
                        <td>
                          <span className="font-medium text-green-600">{money(strategy.actualSavings)}</span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                              <div
                                className="bg-green-500 h-2 rounded-full"
                                style={{ width: `${Math.min(100, (strategy.actualSavings / strategy.savingsTarget) * 100)}%` }}
                              />
                            </div>
                            <span className="font-medium">
                              {percentOf(strategy.actualSavings, strategy.savingsTarget)}%
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${
                            strategy.riskLevel === 'low' ? 'bg-green-100 text-green-700' :
                            strategy.riskLevel === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            <Shield className="w-3 h-3" />
                            {strategy.riskLevel}
                          </span>
                        </td>
                        <td>
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${
                            strategy.status === 'active' ? 'bg-green-100 text-green-700' :
                            strategy.status === 'planning' ? 'bg-blue-100 text-blue-700' :
                            strategy.status === 'review' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {strategy.status === 'active' && <CheckCircle className="w-3 h-3" />}
                            {strategy.status === 'planning' && <Clock className="w-3 h-3" />}
                            {strategy.status === 'review' && <RefreshCw className="w-3 h-3" />}
                            {strategy.status}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setViewing(recordOf(strategy.id))}
                            >
                              <Eye />
                              <span className="text-gray-700">View</span>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setEditing(recordOf(strategy.id))}
                            >
                              <Edit />
                              <span className="text-gray-700">Edit</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>
          )}

          {activeTab === 'opportunities' && (
            <div className="space-y-2">
              {/* Opportunity Pipeline (savings initiatives by status) */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                {(insights?.pipeline ?? []).map((p) => (
                  <div key={p.stage} className="bg-gray-50 p-3 rounded-lg border border-gray-200">
                    <div className="text-gray-600 text-sm font-medium mb-1 capitalize">{p.stage}</div>
                    <div className="text-xl font-semibold text-gray-900">{p.count}</div>
                    <div className="text-sm text-gray-600">
                      {money(p.value)} {p.stage === 'realized' ? 'realised' : 'still to save'}
                    </div>
                  </div>
                ))}
              </div>

              {/* Opportunities List */}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-900">Savings Initiatives</h3>
                {opportunities.length === 0 && (
                  <div className="text-sm text-gray-500">No savings initiatives recorded yet.</div>
                )}
                {opportunities.map((opp) => (
                  <div key={opp.id} className="bg-white border border-gray-200 rounded-lg p-3 transition">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="text-sm font-medium text-gray-700">{opp.title}</span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                            opp.priority === 'high' ? 'bg-red-100 text-red-700' :
                            opp.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {opp.priority} priority
                          </span>
                          <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                            opp.status === 'implementing' ? 'bg-purple-100 text-purple-700' :
                            opp.status === 'evaluating' ? 'bg-blue-100 text-blue-700' :
                            opp.status === 'realized' ? 'bg-green-100 text-green-700' :
                            'bg-gray-100 text-gray-700'
                          }`}>
                            {opp.status}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-gray-900 mb-1">{opp.opportunityType}</h4>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <span className="flex items-center gap-1">
                            <Users className="w-4 h-4" />
                            {opp.owner}
                          </span>
                          <span className="flex items-center gap-1">
                            <Package className="w-4 h-4" />
                            {opp.category}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            Implementation: {opp.implementation}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xl font-semibold text-green-600">{money(opp.potentialSavings)}</div>
                        <div className="text-sm text-gray-500">Still to save</div>
                        {opp.realizedSavings > 0 && (
                          <div className="text-xs text-gray-500 mt-1">{money(opp.realizedSavings)} realised</div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'analytics' && (
            <div className="space-y-2">
              {/* Advanced Analytics Dashboard */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Savings Performance by Quarter */}
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Savings by Quarter (initiative end date)</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={insights?.quarterlySavings ?? []}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="quarter" stroke="var(--chart-5)" />
                      <YAxis stroke="var(--chart-5)" tickFormatter={(value) => money(value)} />
                      <Tooltip formatter={(value: number) => money(value)} />
                      <Legend />
                      <Area type="monotone" dataKey="target" stackId="1" stroke="var(--chart-2)" fill="#FEF3C7" />
                      <Area type="monotone" dataKey="actual" stackId="2" stroke="var(--chart-4)" fill="#D1FAE5" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Category Risk Matrix */}
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Category Risk Assessment</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RadarChart data={assessedRisk}>
                      <PolarGrid stroke="#E5E7EB" />
                      <PolarAngleAxis dataKey="category" stroke="var(--chart-5)" />
                      <PolarRadiusAxis angle={90} domain={[0, 100]} stroke="var(--chart-5)" />
                      <Radar name="Impact" dataKey="impact" stroke="var(--chart-6)" fill="var(--chart-6)" fillOpacity={0.3} />
                      <Radar name="Probability" dataKey="probability" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.3} />
                      <Legend />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Supplier Performance Metrics */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Top Suppliers by Spend (last 12 months)</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {(insights?.topSuppliers ?? []).length === 0 && (
                    <div className="text-sm text-gray-500">No purchase orders in the last 12 months.</div>
                  )}
                  {(insights?.topSuppliers ?? []).map((supplier) => (
                    <div key={supplier.vendorId} className="bg-white p-3 rounded-lg border border-gray-200">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h4 className="font-semibold text-gray-900">{supplier.supplier}</h4>
                          <div className="text-sm text-gray-500">{supplier.contracts} active contracts</div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-semibold text-gray-900">{supplier.score ?? '—'}</div>
                          <span className="text-xs text-gray-600">{supplier.score === null ? 'Not evaluated' : 'Latest evaluation'}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                        <span className="text-sm text-gray-600">Spend</span>
                        <span className="font-medium text-gray-900">{money(supplier.spend)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'risk' && (
            <div className="space-y-2">
              {/* Risk Overview: categories by spend share x supplier evaluation */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                {(['high', 'medium', 'low', 'unassessed'] as const).map((q) => {
                  const rows = riskMatrixData.filter((r) => r.quadrant === q)
                  return (
                    <div key={q} className={`p-3 rounded-lg border ${QUADRANT_STYLE[q]}`}>
                      <div className="text-sm font-medium capitalize mb-1">{q === 'unassessed' ? 'Not evaluated' : `${q} risk`}</div>
                      <div className="text-xl font-semibold text-gray-900">{rows.length}</div>
                      <div className="text-sm text-gray-600">{money(rows.reduce((n, r) => n + (Number(r.value) || 0), 0))} spend</div>
                    </div>
                  )
                })}
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-sm font-semibold text-gray-900 mb-1">Category Risk</h3>
                <p className="text-xs text-gray-500 mb-2">
                  Impact = share of last 12 months&apos; spend (high at 20% or more). Probability = 100 minus the average latest
                  evaluation score of the category&apos;s suppliers (high at 50 or more).
                </p>
                {riskMatrixData.length === 0 ? (
                  <div className="text-sm text-gray-500">No purchase orders in the last 12 months.</div>
                ) : (
                  <DataGrid search={false} emptyText={null}>
                    <thead>
                      <tr className="text-gray-500">
                        <th>Category</th>
                        <th className="text-right">Spend</th>
                        <th className="text-right">Impact</th>
                        <th className="text-right">Probability</th>
                        <th className="text-right">Evaluated suppliers</th>
                        <th className="text-right">Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {riskMatrixData.map((r) => (
                        <tr key={r.category} className="border-t">
                          <td>{r.category}</td>
                          <td className="text-right">{money(r.value)}</td>
                          <td className="text-right">{r.impact}%</td>
                          <td className="text-right">{r.probability ?? '—'}</td>
                          <td className="text-right">{r.evaluatedVendors}</td>
                          <td className="text-right">
                            <span className={`px-1.5 py-0.5 rounded text-xs border ${QUADRANT_STYLE[r.quadrant]}`}>
                              {r.quadrant === 'unassessed' ? 'not evaluated' : r.quadrant}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataGrid>
                )}
              </div>

              {/* Mitigation plans from the risk register */}
              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Open Mitigation Plans</h3>
                {(insights?.mitigations ?? []).length === 0 ? (
                  <div className="text-sm text-gray-500">No open risk-register entries with a mitigation plan.</div>
                ) : (
                  <div className="space-y-2">
                    {(insights?.mitigations ?? []).map((m) => (
                      <div key={m.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">
                            {m.category}
                            {m.supplier ? ` · ${m.supplier}` : ''}
                          </div>
                          <div className="text-sm text-gray-600">{m.mitigationPlan}</div>
                        </div>
                        <div className="text-right text-xs text-gray-600">
                          <div className="capitalize">{m.riskLevel} · {m.status}</div>
                          {m.reviewDate && <div>Review {m.reviewDate}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <ViewStrategyModal
        strategy={viewing}
        onClose={() => setViewing(null)}
        onEdit={(r) => {
          setViewing(null)
          setEditing(r)
        }}
      />
      <EditStrategyModal
        strategy={editing}
        onClose={() => setEditing(null)}
        onSaved={() => void loadStrategies()}
      />

      {/* Strategic Sourcing Modals */}
      <CreateSourcingProjectModal
        isOpen={isCreateProjectModalOpen}
        onClose={() => setIsCreateProjectModalOpen(false)}
        onSubmit={async (data) => {
          try {
            await procurementPagesService.createSourcingStrategy({
              name: data.title || data.name || 'Sourcing Project',
              description: [data.objective, data.scope].filter(Boolean).join('\n'),
              category: data.category,
              strategyType: 'sourcing_project',
              status: 'planned',
              targetSavings: Number(data.targetSavings) || 0,
              startDate: data.startDate || null,
              targetDate: data.endDate || null,
              details: data,
            })
            await loadStrategies()
          } catch (err: any) {
            alert(`Failed to create sourcing project: ${err?.message ?? 'Unknown error'}`)
          } finally {
            setIsCreateProjectModalOpen(false)
          }
        }}
      />

      <AnalyzeSpendModal
        isOpen={isAnalyzeSpendModalOpen}
        onClose={() => setIsAnalyzeSpendModalOpen(false)}
        onSubmit={async (data) => {
          try {
            await procurementPagesService.createSourcingStrategy({
              name: `Spend Analysis - ${data.analysisType || 'category'}`,
              description: `Spend analysis (${data.timeRange || 'ytd'})`,
              strategyType: 'spend_analysis',
              status: 'active',
              details: data,
            })
            await loadStrategies()
          } catch (err: any) {
            alert(`Failed to save spend analysis: ${err?.message ?? 'Unknown error'}`)
          } finally {
            setIsAnalyzeSpendModalOpen(false)
          }
        }}
      />

      <DevelopStrategyModal key={`DevelopStrategyModal-${isDevelopStrategyModalOpen}`}
        isOpen={isDevelopStrategyModalOpen}
        onClose={() => setIsDevelopStrategyModalOpen(false)}
        onSubmit={async (data) => {
          try {
            await procurementPagesService.createSourcingStrategy({
              name: data.name || 'Sourcing Strategy',
              description: [data.objectives, data.targetState].filter(Boolean).join('\n'),
              category: data.category,
              strategyType: 'strategy',
              status: 'active',
              details: data,
            })
            await loadStrategies()
          } catch (err: any) {
            alert(`Failed to save strategy: ${err?.message ?? 'Unknown error'}`)
          } finally {
            setIsDevelopStrategyModalOpen(false)
          }
        }}
      />

      <TrackImplementationModal
        isOpen={isTrackImplementationModalOpen}
        onClose={() => setIsTrackImplementationModalOpen(false)}
        project={selectedProject}
        onSubmit={async (data) => {
          try {
            const existingId = selectedProject?.id
            if (existingId) {
              await procurementPagesService.updateSourcingStrategy(existingId, {
                strategyType: 'implementation',
                status: data.status || 'in_progress',
                progress: milestoneProgress(data.milestones),
                details: data,
              })
            } else {
              await procurementPagesService.createSourcingStrategy({
                name: 'Implementation Tracking',
                strategyType: 'implementation',
                status: data.status || 'in_progress',
                progress: milestoneProgress(data.milestones),
                details: data,
              })
            }
            await loadStrategies()
          } catch (err: any) {
            alert(`Failed to save implementation: ${err?.message ?? 'Unknown error'}`)
          } finally {
            setIsTrackImplementationModalOpen(false)
          }
        }}
      />
    </div>
  )
}