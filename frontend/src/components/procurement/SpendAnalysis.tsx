'use client'

import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  Building2,
  Calendar,
  ChevronRight,
  CreditCard,
  DollarSign,
  Download,
  FileText,
  PiggyBank,
  RefreshCw,
  Settings,
  ShieldAlert,
  Users,
  Wallet,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart as RePieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { procurementPagesService } from '@/services/procurement-pages.service'
import {
  procurementReportTemplateService,
  type ProcurementReportTemplate,
} from '@/services/procurement-report-template.service'
import {
  CreateCustomReportModal,
  DashboardCustomizationModal,
  ExportReportModal,
  ScheduleReportModal,
  type ReportConfig,
  type ScheduledReport,
} from '@/components/procurement/AnalyticsModals'
import { SpendOpportunityModal, type SpendOpportunityDetail } from './SpendOpportunityModal'
import { money } from '@/components/ui/LiveTabShell'
import { exportToCsv, exportToJson } from '@/lib/export'

/** Shape of GET /procurement/spend-analysis/dashboard (see backend spend-dashboard.ts). */
interface SpendDashboard {
  range: { start: string; end: string; previousStart: string; previousEnd: string }
  totals: {
    spend: number
    previousSpend: number
    change: number | null
    purchaseOrders: number
    lines: number
    avgOrderValue: number
    suppliers: number
    previousSuppliers: number
    nonContractSpend: number
    nonContractShare: number
  }
  budget: { budget: number; consumed: number; remaining: number; used: number | null }
  categories: {
    category: string
    current: number
    previous: number
    change: number | null
    share: number
    budget: number | null
    suppliers: number
    transactions: number
  }[]
  topCategories: string[]
  monthly: { month: string; spend: number; orders: number; byCategory: Record<string, number> }[]
  weekly: { weekStart: string; spend: number; orders: number }[]
  suppliers: {
    vendorId: string
    supplier: string
    category: string
    spend: number
    share: number
    orders: number
    change: number | null
  }[]
  concentration: { top: number; share: number; suppliers: number }[]
  paymentTerms: { terms: string; spend: number; share: number; suppliers: number }[]
  departments: { department: string; spend: number; share: number }[]
  cube: { category: string; supplier: string; department: string; spend: number; share: number }[]
}

interface Opportunity extends SpendOpportunityDetail {
  savingsPercentage: number
  currentSpend: number
  vendors: string[]
}

type Period = '12m' | 'ytd' | 'quarter' | 'month'
const PERIODS: { value: Period; label: string }[] = [
  { value: '12m', label: 'Last 12 months' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'month', label: 'This month' },
]

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function periodRange(period: Period, today = new Date()): { start: string; end: string } {
  const y = today.getFullYear()
  const m = today.getMonth()
  const start =
    period === 'ytd'
      ? new Date(y, 0, 1)
      : period === 'quarter'
        ? new Date(y, Math.floor(m / 3) * 3, 1)
        : period === 'month'
          ? new Date(y, m, 1)
          : new Date(y - 1, m, today.getDate() + 1)
  return { start: iso(start), end: iso(today) }
}

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#F97316']
const TABS = ['overview', 'categories', 'suppliers', 'optimization', 'trends', 'cube'] as const

const changeText = (c: number | null) => (c === null ? 'no prior spend' : `${c > 0 ? '+' : ''}${c}%`)
const changeTone = (c: number | null) => (c === null ? 'text-gray-500' : c > 0 ? 'text-red-600' : c < 0 ? 'text-green-600' : 'text-gray-600')

function Kpi(props: { icon: React.ReactNode; label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-gray-600">{props.label}</span>
        {props.icon}
      </div>
      <div className="text-2xl font-bold text-gray-900">{props.value}</div>
      {props.sub && <div className="text-sm text-gray-600 mt-1">{props.sub}</div>}
    </div>
  )
}

export default function SpendAnalysis() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<(typeof TABS)[number]>('overview')
  const [period, setPeriod] = useState<Period>('12m')
  const [data, setData] = useState<SpendDashboard | null>(null)
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [openOpportunity, setOpenOpportunity] = useState<SpendOpportunityDetail | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null)

  const [isCreateReportModalOpen, setIsCreateReportModalOpen] = useState(false)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [isScheduleReportModalOpen, setIsScheduleReportModalOpen] = useState(false)
  const [isDashboardCustomizationModalOpen, setIsDashboardCustomizationModalOpen] = useState(false)
  const [reportTemplates, setReportTemplates] = useState<ProcurementReportTemplate[]>([])
  const [templatesError, setTemplatesError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { start, end } = periodRange(period)
    setLoading(true)
    setError(null)
    try {
      const [dashboard, savings] = await Promise.all([
        procurementPagesService.getSpendDashboard(start, end),
        procurementPagesService.getSpendSavings(start, end),
      ])
      setData(dashboard as SpendDashboard)
      setOpportunities(
        (savings ?? []).map((s: any): Opportunity => ({
          id: s.id ?? '',
          category: s.category ?? '',
          type: s.type ?? '',
          description: s.description ?? '',
          potential: Number(s.potentialSavings) || 0,
          difficulty: s.effort ?? 'medium',
          timeframe: s.timeline ?? '',
          impact: `${Number(s.savingsPercentage) || 0}% of ${money(Number(s.currentSpend) || 0)} spend (estimate)`,
          status: 'identified',
          savingsPercentage: Number(s.savingsPercentage) || 0,
          currentSpend: Number(s.currentSpend) || 0,
          vendors: Array.isArray(s.vendors) ? s.vendors : [],
        })),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load spend analysis')
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void load()
  }, [load])

  const loadTemplates = useCallback(async () => {
    try {
      setReportTemplates(await procurementReportTemplateService.getTemplates('spend-analysis'))
      setTemplatesError(null)
    } catch (err) {
      setTemplatesError(err instanceof Error ? err.message : 'Failed to load report templates')
    }
  }, [])

  useEffect(() => {
    void loadTemplates()
  }, [loadTemplates])

  const saveTemplate = async (name: string | undefined, config: unknown, extra: { description?: string; schedule?: string }) => {
    const finalName = name?.trim() || window.prompt('Report name')?.trim()
    if (!finalName) return false
    try {
      await procurementReportTemplateService.createTemplate({ name: finalName, reportType: 'spend-analysis', config, ...extra })
      await loadTemplates()
      return true
    } catch (err) {
      setTemplatesError(err instanceof Error ? err.message : 'Failed to save report template')
      return false
    }
  }

  const exportSpendData = () => {
    if (!data) return
    exportToCsv(
      `spend-analysis-${data.range.start}-${data.range.end}.csv`,
      (data.categories ?? []).map((c) => ({
        category: c.category,
        spend: c.current,
        previousSpend: c.previous,
        changePct: c.change ?? '',
        budget: c.budget ?? '',
        suppliers: c.suppliers,
        lines: c.transactions,
      })),
    )
  }

  const totals = data?.totals
  const opportunityTotal = opportunities.reduce((n, o) => n + (Number(o.potential) || 0), 0)
  const cube = useMemo(
    () => (data?.cube ?? []).filter((c) => !categoryFilter || c.category === categoryFilter),
    [data, categoryFilter],
  )
  const categoryTrend = useMemo(
    () => (data?.monthly ?? []).map((m) => ({ month: m.month, ...m.byCategory })),
    [data],
  )

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      <div className="bg-white rounded-xl shadow-sm p-3 border border-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <DollarSign className="w-8 h-8 text-blue-600" />
              Spend Analysis
            </h1>
            <p className="text-gray-600 mt-2">
              Approved purchase-order spend
              {data ? ` from ${data.range.start} to ${data.range.end}, compared with ${data.range.previousStart} to ${data.range.previousEnd}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as Period)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <button onClick={() => void load()} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50" title="Refresh">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => setIsCreateReportModalOpen(true)}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              Create Report
            </button>
            <button
              onClick={() => setIsScheduleReportModalOpen(true)}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Schedule
            </button>
            <button
              onClick={() => setIsExportModalOpen(true)}
              disabled={!data}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Export
            </button>
            <button
              onClick={() => setIsDashboardCustomizationModalOpen(true)}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
            >
              <Settings className="w-4 h-4" />
              Customize
            </button>
          </div>
        </div>

        <div className="mb-3">
          {templatesError ? (
            <p className="text-sm text-red-600">{templatesError}</p>
          ) : reportTemplates.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-gray-600">Saved report templates ({reportTemplates.length}):</span>
              {reportTemplates.map((t) => (
                <span key={t.id} className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 text-blue-700 rounded-full text-xs">
                  <FileText className="w-3 h-3" />
                  {t.name}
                  {t.schedule ? ` · ${t.schedule}` : ''}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-gray-500">No saved report templates yet. Use Create Report or Schedule to save one.</p>
          )}
        </div>

        {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <Kpi
            icon={<DollarSign className="w-5 h-5 text-blue-600" />}
            label="Total spend"
            value={totals ? money(totals.spend) : '—'}
            sub={totals ? <span className={changeTone(totals.change)}>{changeText(totals.change)} vs prior period</span> : null}
          />
          <Kpi
            icon={<Wallet className="w-5 h-5 text-amber-600" />}
            label="Department budgets used"
            value={data?.budget.used != null ? `${data.budget.used}%` : '—'}
            sub={
              data && data.budget.budget
                ? `${money(data.budget.consumed)} of ${money(data.budget.budget)} spent or committed`
                : 'No department budget for this year'
            }
          />
          <Kpi
            icon={<PiggyBank className="w-5 h-5 text-green-600" />}
            label="Estimated savings opportunities"
            value={money(opportunityTotal)}
            sub={`${opportunities.length} found by the spend rules`}
          />
          <Kpi
            icon={<Users className="w-5 h-5 text-purple-600" />}
            label="Suppliers paid"
            value={totals ? totals.suppliers : '—'}
            sub={totals ? `${totals.previousSuppliers} in the prior period` : null}
          />
          <Kpi
            icon={<CreditCard className="w-5 h-5 text-rose-600" />}
            label="Purchase orders"
            value={totals ? (totals.purchaseOrders ?? 0).toLocaleString() : '—'}
            sub={totals ? `Average ${money(totals.avgOrderValue)}` : null}
          />
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                activeTab === tab ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab === 'cube' ? 'Spend Cube' : tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-6">
          {!data && loading && <div className="text-sm text-gray-500">Loading spend…</div>}

          {data && data.totals.lines === 0 && (
            <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
              No approved purchase orders in this period.
            </div>
          )}

          {data && activeTab === 'overview' && (
            <div className="space-y-3">
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Monthly Spend</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={data.monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" stroke="#6B7280" />
                    <YAxis yAxisId="left" stroke="#6B7280" tickFormatter={(v) => money(v)} />
                    <YAxis yAxisId="right" orientation="right" stroke="#6B7280" allowDecimals={false} />
                    <Tooltip formatter={(v: number, name: string) => (name === 'Spend' ? money(v) : v)} />
                    <Legend />
                    <Bar yAxisId="left" dataKey="spend" name="Spend" fill="#3B82F6" />
                    <Line yAxisId="right" type="monotone" dataKey="orders" name="Purchase orders" stroke="#10B981" strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Spend by Category</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <RePieChart>
                      <Pie
                        data={data.categories}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ category, share }) => `${category}: ${share}%`}
                        outerRadius={100}
                        dataKey="current"
                      >
                        {(data.categories ?? []).map((c, i) => (
                          <Cell key={c.category} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => money(v)} />
                    </RePieChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Spend by Department</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data.departments}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="department" angle={-30} textAnchor="end" height={70} stroke="#6B7280" />
                      <YAxis stroke="#6B7280" tickFormatter={(v) => money(v)} />
                      <Tooltip formatter={(v: number) => money(v)} />
                      <Bar dataKey="spend" name="Spend">
                        {(data.departments ?? []).map((d, i) => (
                          <Cell key={d.department} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-amber-600" />
                  Spend without a contract
                </h3>
                <p className="text-sm text-gray-700">
                  {money(data.totals.nonContractSpend)} ({data.totals.nonContractShare}% of spend) was ordered from suppliers with no
                  contract in force on the order date and not on a contract PO.
                </p>
              </div>
            </div>
          )}

          {data && activeTab === 'categories' && (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-y border-gray-200">
                    <tr>
                      {['Category', 'Spend', 'Share', 'vs prior period', 'Category budget', 'Suppliers', 'Order lines', ''].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-sm font-semibold text-gray-900">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {(data.categories ?? []).map((c) => (
                      <tr key={c.category} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-900">{c.category}</td>
                        <td className="px-4 py-3 font-medium text-gray-900">{money(c.current)}</td>
                        <td className="px-4 py-3 text-gray-700">{c.share}%</td>
                        <td className={`px-4 py-3 text-sm ${changeTone(c.change)}`}>
                          {changeText(c.change)}
                          <div className="text-xs text-gray-500">{money(c.previous)} before</div>
                        </td>
                        <td className="px-4 py-3 text-gray-700">
                          {c.budget === null ? (
                            <span className="text-gray-400">not set</span>
                          ) : (
                            <>
                              {money(c.budget)}
                              <div className={`text-xs ${c.current > c.budget ? 'text-red-600' : 'text-green-600'}`}>
                                {c.current > c.budget ? `${money(c.current - c.budget)} over` : `${money(c.budget - c.current)} left`}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-700">{c.suppliers}</td>
                        <td className="px-4 py-3 text-gray-700">{(c.transactions ?? 0).toLocaleString()}</td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => {
                              setCategoryFilter(c.category)
                              setActiveTab('cube')
                            }}
                            className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
                          >
                            Breakdown <ChevronRight className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Monthly Spend, Top Categories</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={categoryTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" stroke="#6B7280" />
                    <YAxis stroke="#6B7280" tickFormatter={(v) => money(v)} />
                    <Tooltip formatter={(v: number) => money(v)} />
                    <Legend />
                    {(data.topCategories ?? []).map((c, i) => (
                      <Line key={c} type="monotone" dataKey={c} stroke={COLORS[i % COLORS.length]} strokeWidth={2} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {data && activeTab === 'suppliers' && (
            <div className="space-y-3">
              <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      {['Supplier', 'Main category', 'Spend', 'Share', 'Purchase orders', 'vs prior period', ''].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-sm font-semibold text-gray-900">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {(data.suppliers ?? []).map((s) => (
                      <tr key={s.vendorId} className="hover:bg-gray-50">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-gray-400" />
                            <span className="font-medium text-gray-900">{s.supplier}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{s.category}</td>
                        <td className="px-4 py-3 font-medium text-gray-900">{money(s.spend)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="w-20 bg-gray-200 rounded-full h-2">
                              <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${Math.min(100, s.share)}%` }} />
                            </div>
                            <span className="text-sm">{s.share}%</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{s.orders}</td>
                        <td className={`px-4 py-3 text-sm ${changeTone(s.change)}`}>{changeText(s.change)}</td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => router.push(`/procurement/vendors/view/${s.vendorId}`)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm"
                          >
                            View <ChevronRight className="w-4 h-4 text-gray-600" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Supplier Concentration</h3>
                  <div className="space-y-3">
                    {(data.concentration ?? []).map((c) => (
                      <div key={c.top}>
                        <div className="flex items-center justify-between mb-1 text-sm">
                          <span className="text-gray-600">Top {c.top} suppliers</span>
                          <span className="font-medium">{c.share}% of spend</span>
                        </div>
                        <div className="bg-gray-200 rounded-full h-2">
                          <div className="bg-amber-500 h-2 rounded-full" style={{ width: `${Math.min(100, c.share)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">Spend by Payment Terms</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <RePieChart>
                      <Pie
                        data={data.paymentTerms}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ terms, share }) => `${terms}: ${share}%`}
                        outerRadius={80}
                        dataKey="spend"
                      >
                        {(data.paymentTerms ?? []).map((t, i) => (
                          <Cell key={t.terms} fill={COLORS[i % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v: number) => money(v)} />
                    </RePieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {data && activeTab === 'optimization' && (
            <div className="space-y-3">
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-gray-700">
                These are rule-based estimates from this period&apos;s spend: categories bought from more than three suppliers
                (consolidation, 8%) and suppliers above 1,000,000 (renegotiation, 5%). Start one to track it in the savings tracker.
              </div>
              {opportunities.length === 0 ? (
                <div className="text-sm text-gray-500">No opportunities found by the spend rules for this period.</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {opportunities.map((o) => (
                    <div key={o.id} className="bg-white border border-gray-200 rounded-lg p-3">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h4 className="font-semibold text-gray-900 capitalize">{(o.type ?? '').replace('_', ' ')}</h4>
                          <div className="text-sm text-gray-600">{o.category}</div>
                        </div>
                        <span className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-700">{o.difficulty} effort</span>
                      </div>
                      <p className="text-sm text-gray-700 mb-2">{o.description}</p>
                      <div className="text-2xl font-bold text-green-600">{money(o.potential)}</div>
                      <div className="text-xs text-gray-500 mb-3">
                        {o.savingsPercentage}% of {money(o.currentSpend)} · {o.timeframe}
                      </div>
                      <button
                        onClick={() => setOpenOpportunity(o)}
                        className="w-full px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                      >
                        View Details
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {data && activeTab === 'trends' && (
            <div className="space-y-3">
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-blue-600" />
                  Weekly Spend, Last 8 Weeks of the Period
                </h3>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={data.weekly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="weekStart" stroke="#6B7280" />
                    <YAxis yAxisId="left" stroke="#6B7280" tickFormatter={(v) => money(v)} />
                    <YAxis yAxisId="right" orientation="right" stroke="#6B7280" allowDecimals={false} />
                    <Tooltip formatter={(v: number, name: string) => (name === 'Weekly spend' ? money(v) : v)} />
                    <Legend />
                    <Area yAxisId="left" type="monotone" dataKey="spend" stroke="#3B82F6" fill="#DBEAFE" name="Weekly spend" />
                    <Area yAxisId="right" type="monotone" dataKey="orders" stroke="#10B981" fill="#D1FAE5" name="Purchase orders" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {data && activeTab === 'cube' && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="text-gray-600">Category:</span>
                <select
                  value={categoryFilter ?? ''}
                  onChange={(e) => setCategoryFilter(e.target.value || null)}
                  className="px-3 py-1 border border-gray-300 rounded-lg"
                >
                  <option value="">All</option>
                  {(data.categories ?? []).map((c) => (
                    <option key={c.category} value={c.category}>
                      {c.category}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50 border-y border-gray-200">
                    <tr>
                      {['Category', 'Supplier', 'Department', 'Spend', '% of total'].map((h) => (
                        <th key={h} className="px-4 py-3 text-left text-sm font-semibold text-gray-900">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {cube.map((c) => (
                      <tr key={`${c.category}|${c.supplier}|${c.department}`} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-gray-900">{c.category}</td>
                        <td className="px-4 py-3 text-gray-900">{c.supplier}</td>
                        <td className="px-4 py-3 text-gray-700">{c.department}</td>
                        <td className="px-4 py-3 font-medium text-gray-900">{money(c.spend)}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                              <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${Math.min(100, c.share)}%` }} />
                            </div>
                            <span className="text-sm">{c.share}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      <CreateCustomReportModal
        isOpen={isCreateReportModalOpen}
        onClose={() => setIsCreateReportModalOpen(false)}
        onSubmit={(d: ReportConfig) => {
          void saveTemplate(d.reportName, d, { description: d.description || undefined }).then(
            (ok) => ok && setIsCreateReportModalOpen(false),
          )
        }}
      />
      <ExportReportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onSubmit={() => {
          exportSpendData()
          setIsExportModalOpen(false)
        }}
        reportName="Spend Analysis Report"
      />
      <ScheduleReportModal
        isOpen={isScheduleReportModalOpen}
        onClose={() => setIsScheduleReportModalOpen(false)}
        onSubmit={(d: ScheduledReport) => {
          void saveTemplate(d.reportName, d, { schedule: d.frequency || undefined }).then(
            (ok) => ok && setIsScheduleReportModalOpen(false),
          )
        }}
      />
      <DashboardCustomizationModal
        isOpen={isDashboardCustomizationModalOpen}
        onClose={() => setIsDashboardCustomizationModalOpen(false)}
        onSubmit={(d) => {
          exportToJson(`spend-dashboard-layout-${Date.now()}.json`, d)
          setIsDashboardCustomizationModalOpen(false)
        }}
      />
      <SpendOpportunityModal opportunity={openOpportunity} onClose={() => setOpenOpportunity(null)} />
    </div>
  )
}
