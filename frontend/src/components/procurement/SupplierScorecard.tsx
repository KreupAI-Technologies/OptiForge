'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useMemo, useState } from 'react'
import {
  Award,
  Badge,
  CheckCircle,
  Download,
  Medal,
  Plus,
  RefreshCw,
  Search,
  TrendingDown,
  TrendingUp,
  Trophy,
  Minus,
  AlertTriangle,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  procurementVendorScorecardService,
  type ScorecardTier,
  type SupplierCard,
} from '@/services/procurement-vendor-scorecard.service'
import { vendorService } from '@/services/VendorService'
import { apiErrorMessage } from '@/services/purchase-requisition.service'
import { exportToCsv } from '@/lib/export'
import { useLoader } from '@/components/ui/LiveTabShell'
import VendorEvaluationDialog from './VendorEvaluationDialog'

const TABS = ['overview', 'rankings', 'criteria', 'benchmarks', 'trends', 'actions'] as const
type Tab = (typeof TABS)[number]

const TIER_STYLE: Record<ScorecardTier, string> = {
  platinum: 'bg-gray-600',
  gold: 'bg-amber-600',
  silver: 'bg-gray-600',
  bronze: 'bg-orange-600',
}
const TIER_RANGE: Record<ScorecardTier, string> = {
  platinum: '90 and above',
  gold: '80 – 89',
  silver: '70 – 79',
  bronze: 'below 70',
}

function TierIcon({ tier }: { tier: ScorecardTier }) {
  const cls = 'w-5 h-5 text-white'
  if (tier === 'platinum') return <Trophy className={cls} />
  if (tier === 'gold') return <Medal className={cls} />
  if (tier === 'silver') return <Award className={cls} />
  return <Badge className={cls} />
}

function TrendIcon({ trend }: { trend: SupplierCard['trend'] }) {
  if (trend === 'up') return <TrendingUp className="w-4 h-4 text-green-600" />
  if (trend === 'down') return <TrendingDown className="w-4 h-4 text-red-600" />
  if (trend === 'stable') return <Minus className="w-4 h-4 text-gray-500" />
  return <span className="text-xs text-gray-400">new</span>
}

const scoreColor = (n: number) => (n >= 90 ? 'text-green-600' : n >= 80 ? 'text-blue-600' : n >= 70 ? 'text-amber-600' : 'text-red-600')
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '—' : String(n))

export default function SupplierScorecard() {
  const [tab, setTab] = useState<Tab>('overview')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [selected, setSelected] = useState<SupplierCard | null>(null)
  const [dialogVendor, setDialogVendor] = useState<string | null | undefined>(undefined)
  const [message, setMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [approving, setApproving] = useState<string | null>(null)

  const { data, loading, error, retry } = useLoader(() => procurementVendorScorecardService.getOverview())

  const suppliers = data?.suppliers ?? []
  const categories = useMemo(() => [...new Set(suppliers.map((s) => s.category))].sort(), [suppliers])
  const filtered = suppliers.filter(
    (s) =>
      (category === 'all' || s.category === category) &&
      (!search.trim() || `${s.vendorName} ${s.vendorCode ?? ''}`.toLowerCase().includes(search.trim().toLowerCase())),
  )
  const focus = selected ?? suppliers[0] ?? null

  const exportCards = () =>
    exportToCsv(
      `supplier-scorecards-${new Date().toISOString().slice(0, 10)}`,
      filtered.map((s) => ({
        rank: s.rank,
        vendor: s.vendorName,
        vendorCode: s.vendorCode ?? '',
        category: s.category,
        overall: s.overallScore,
        quality: s.qualityScore,
        delivery: s.deliveryScore,
        price: s.priceScore,
        responsiveness: s.responsivenessScore,
        compliance: s.complianceScore,
        grade: s.grade ?? '',
        tier: s.tier,
        trend: s.trend,
        previousScore: s.previousScore ?? '',
        lastEvaluation: s.lastEvaluation ?? '',
        evaluationNumber: s.evaluationNumber ?? '',
        provisional: s.provisional ? 'yes' : 'no',
        source: s.source,
      })),
    )

  const approve = async (id: string) => {
    setApproving(id)
    setActionError(null)
    setMessage(null)
    try {
      await vendorService.approveEvaluation(id)
      setMessage('Evaluation approved.')
      retry()
    } catch (e) {
      setActionError(apiErrorMessage(e, 'Could not approve the evaluation.'))
    } finally {
      setApproving(null)
    }
  }

  const s = data?.summary

  return (
    <div className="p-3 space-y-2 bg-gray-50 min-h-screen">
      {(error || actionError) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError ?? error}</div>
      )}
      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{message}</div>
      )}

      <div className="bg-white rounded-lg p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
              Supplier Performance Scorecard
            </h1>
            <p className="text-gray-600 mt-2">Built from vendor evaluations: latest approved evaluation per vendor</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              onClick={() => setDialogVendor(null)}
            >
              <Plus />
              New Evaluation
            </Button>
            <Button
              variant="outline"
              onClick={exportCards}
              disabled={!filtered.length}
            >
              <Download />
              Export
            </Button>
            <Button
              variant="outline"
              onClick={retry}
              disabled={loading}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
          {[
            { label: 'Suppliers Scored', value: fmt(s?.suppliers), sub: `${s?.evaluated ?? 0} from evaluations`, tone: 'bg-blue-50 border-blue-100 text-blue-700' },
            { label: 'Average Score', value: fmt(s?.averageScore), sub: `${s?.provisional ?? 0} provisional`, tone: 'bg-indigo-50 border-indigo-100 text-indigo-700' },
            { label: 'Platinum Tier', value: fmt(s?.topTier), sub: 'Score 90 or above', tone: 'bg-emerald-50 border-emerald-100 text-emerald-700' },
            { label: 'Below 70', value: fmt(s?.belowThreshold), sub: 'Need an improvement plan', tone: 'bg-red-50 border-red-100 text-red-700' },
            { label: 'Improving / Declining', value: s ? `${s.improving} / ${s.declining}` : '—', sub: 'vs previous evaluation', tone: 'bg-amber-50 border-amber-100 text-amber-700' },
            {
              label: 'Reviews Due',
              value: fmt(s?.reviewDue),
              sub: `Not evaluated in ${s?.reviewIntervalDays ?? 120} days`,
              tone: 'bg-purple-50 border-purple-100 text-purple-700',
            },
          ].map((k) => (
            <div key={k.label} className={`border p-3 rounded-lg ${k.tone}`}>
              <div className="text-sm font-medium">{k.label}</div>
              <div className="text-xl font-semibold text-gray-900">{k.value}</div>
              <div className="text-xs text-gray-600">{k.sub}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-lg">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                tab === t ? 'bg-white text-blue-600' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-3">
          {loading && !data && <p className="text-sm text-gray-500">Loading scorecards…</p>}
          {data && suppliers.length === 0 && (
            <div className="text-center py-6 text-gray-600">
              <p className="font-medium">No vendor has been evaluated yet.</p>
              <p className="text-sm mt-1">Record an evaluation to start the scorecard; quality and delivery are prefilled from goods receipts.</p>
            </div>
          )}

          {data && suppliers.length > 0 && tab === 'overview' && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                {(data.tiers ?? []).map((t) => (
                  <div key={t.tier} className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg">
                    <div className="flex-shrink-0 text-gray-400">
                      <TierIcon tier={t.tier} />
                    </div>
                    <div>
                      <div className="font-semibold capitalize text-gray-900">{t.tier}</div>
                      <div className="text-xs text-gray-500">Score {TIER_RANGE[t.tier]}</div>
                    </div>
                    <div className="ml-auto text-xl font-semibold text-gray-900">{t.count}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Top Suppliers</h3>
                  <div className="space-y-2">
                    {suppliers.slice(0, 5).map((c) => (
                      <button
                        key={`${c.vendorId ?? c.vendorName}`}
                        onClick={() => {
                          setSelected(c)
                          setTab('criteria')
                        }}
                        className="w-full text-left flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-3"
                      >
                        <span className="w-7 text-center font-semibold text-gray-500">#{c.rank}</span>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${TIER_STYLE[c.tier]}`}>
                          <TierIcon tier={c.tier} />
                        </div>
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">{c.vendorName}</div>
                          <div className="text-xs text-gray-500">
                            {c.category} · {c.lastEvaluation ? `evaluated ${c.lastEvaluation}` : 'never evaluated'}
                            {c.provisional && ' · provisional'}
                          </div>
                        </div>
                        <TrendIcon trend={c.trend} />
                        <span className={`text-xl font-semibold ${scoreColor(c.overallScore)}`}>{c.overallScore}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Average Score per Criterion</h3>
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={(data.criteria ?? []).map((c) => ({ ...c, average: c.average ?? 0 }))}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="label" stroke="var(--chart-5)" />
                      <YAxis domain={[0, 100]} stroke="var(--chart-5)" />
                      <Tooltip />
                      <Bar dataKey="average" name="Average score" fill="var(--chart-1)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {(data.pendingApproval ?? []).length > 0 && (
                <div className="border border-amber-200 bg-amber-50 rounded-lg p-3">
                  <h3 className="font-semibold text-gray-900 mb-2">Evaluations Waiting for Approval</h3>
                  <div className="space-y-2">
                    {(data.pendingApproval ?? []).map((p) => (
                      <div key={p.id} className="flex items-center justify-between bg-white rounded-lg p-2 border border-amber-100">
                        <div className="text-sm">
                          <span className="font-medium">{p.evaluationNumber ?? p.id}</span> · {p.vendorName} · score{' '}
                          {p.overallScore} {p.grade ? `(${p.grade})` : ''}
                          <span className="text-gray-500"> · by {p.evaluatorName ?? 'unknown'} on {p.evaluationDate ?? '—'}</span>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => approve(p.id)}
                          disabled={approving === p.id}
                        >
                          <CheckCircle />
                          {approving === p.id ? 'Approving…' : 'Approve'}
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500 mt-2">The person who recorded an evaluation cannot approve it.</p>
                </div>
              )}
            </div>
          )}

          {data && suppliers.length > 0 && tab === 'rankings' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search vendors…"
                  className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                />
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                  <option value="all">All categories</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <DataGrid search={false} emptyText={null}>
                  <thead>
                    <tr>
                      {['Rank', 'Vendor', 'Overall', 'Quality', 'Delivery', 'Price', 'Responsiveness', 'Compliance', 'Grade', 'Trend', 'Last Evaluation', ''].map((h) => (
                        <th key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((c) => (
                      <tr key={`${c.vendorId ?? c.vendorName}`}>
                        <td className="font-semibold text-gray-500">#{c.rank}</td>
                        <td>
                          <div className="font-medium text-gray-900">{c.vendorName}</div>
                          <div className="text-xs text-gray-500">
                            {c.category}
                            {c.source === 'scorecard' ? ' · manual scorecard' : c.provisional ? ' · draft evaluation' : ''}
                          </div>
                        </td>
                        <td className={`px-3 py-2 font-semibold ${scoreColor(c.overallScore)}`}>{c.overallScore}</td>
                        <td>{c.qualityScore}</td>
                        <td>{c.deliveryScore}</td>
                        <td>{c.priceScore}</td>
                        <td>{c.responsivenessScore}</td>
                        <td>{c.source === 'scorecard' ? '—' : c.complianceScore}</td>
                        <td>{c.grade ?? '—'}</td>
                        <td>
                          <span className="flex items-center gap-1">
                            <TrendIcon trend={c.trend} />
                            {c.previousScore !== null && <span className="text-xs text-gray-500">from {c.previousScore}</span>}
                          </span>
                        </td>
                        <td>{c.lastEvaluation ?? '—'}</td>
                        <td>
                          {c.vendorId && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setDialogVendor(c.vendorId)}
                            >
                              Evaluate
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>
          )}

          {data && suppliers.length > 0 && tab === 'criteria' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                {(data.criteria ?? []).map((c) => (
                  <div key={c.key} className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="text-sm text-gray-600">{c.label}</div>
                    <div className="text-xl font-semibold text-gray-900">{c.weight}%</div>
                    <div className="mt-2 bg-gray-200 rounded-full h-2">
                      <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${c.weight}%` }} />
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Average score {fmt(c.average)}</div>
                  </div>
                ))}
              </div>
              <p className="text-sm text-gray-600">
                Overall score = weighted sum of the five criteria (0–100). Grades: A+ 95, A 90, B+ 85, B 80, C 70, D 60, else F.
                Quality and delivery are prefilled from goods receipts when an evaluation is recorded.
              </p>
              {focus && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-semibold text-gray-900">Criteria Profile</h3>
                      <select
                        value={`${focus.vendorId ?? focus.vendorName}`}
                        onChange={(e) =>
                          setSelected(suppliers.find((c) => `${c.vendorId ?? c.vendorName}` === e.target.value) ?? null)
                        }
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                      >
                        {suppliers.map((c) => (
                          <option key={`${c.vendorId ?? c.vendorName}`} value={`${c.vendorId ?? c.vendorName}`}>
                            {c.vendorName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <ResponsiveContainer width="100%" height={300}>
                      <RadarChart
                        data={(data.criteria ?? []).map((c) => ({
                          criterion: c.label,
                          supplier: (focus as any)[`${c.key}Score`] ?? 0,
                          average: c.average ?? 0,
                        }))}
                      >
                        <PolarGrid stroke="#E5E7EB" />
                        <PolarAngleAxis dataKey="criterion" stroke="var(--chart-5)" />
                        <PolarRadiusAxis angle={90} domain={[0, 100]} stroke="var(--chart-5)" />
                        <Radar name={focus.vendorName} dataKey="supplier" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.3} />
                        <Radar name="All suppliers" dataKey="average" stroke="var(--chart-5)" fill="var(--chart-5)" fillOpacity={0.15} />
                        <Legend />
                        <Tooltip />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-white border border-gray-200 rounded-lg p-3 space-y-2 text-sm">
                    <h3 className="text-sm font-semibold text-gray-900">{focus.vendorName}</h3>
                    <div>Rank #{focus.rank} · {focus.tier} tier · grade {focus.grade ?? '—'}</div>
                    <div>Evaluations on file: {focus.evaluations}</div>
                    <div>Latest: {focus.evaluationNumber ?? '—'} on {focus.lastEvaluation ?? '—'}{focus.provisional ? ' (not yet approved)' : ''}</div>
                    <div>Previous overall score: {fmt(focus.previousScore)}</div>
                    <div>On-time delivery recorded: {focus.onTimeDeliveryPct === null ? '—' : `${focus.onTimeDeliveryPct}%`}</div>
                    <div>Rejection rate recorded: {focus.rejectionRatePct === null ? '—' : `${focus.rejectionRatePct}%`}</div>
                  </div>
                </div>
              )}
            </div>
          )}

          {data && suppliers.length > 0 && tab === 'benchmarks' && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Category Benchmarks</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.categories}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="category" stroke="var(--chart-5)" />
                  <YAxis domain={[0, 100]} stroke="var(--chart-5)" />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="averageScore" name="Category average" fill="var(--chart-1)" />
                  <Bar dataKey="topScore" name="Best in category" fill="var(--chart-4)" />
                </BarChart>
              </ResponsiveContainer>
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr>
                    {['Category', 'Suppliers', 'Average', 'Best', 'Best supplier'].map((h) => (
                      <th key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(data.categories ?? []).map((c) => (
                    <tr key={c.category}>
                      <td className="font-medium">{c.category}</td>
                      <td>{c.suppliers}</td>
                      <td>{c.averageScore}</td>
                      <td>{c.topScore}</td>
                      <td>{c.topSupplier}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          )}

          {data && suppliers.length > 0 && tab === 'trends' && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Average Evaluation Scores by Quarter</h3>
              {(data.history ?? []).every((h) => h.evaluations === 0) ? (
                <p className="text-sm text-gray-500">No evaluations dated in the last five quarters.</p>
              ) : (
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={data.history}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="quarter" stroke="var(--chart-5)" />
                    <YAxis domain={[0, 100]} stroke="var(--chart-5)" />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="overall" name="Overall" stroke="#111827" strokeWidth={2} connectNulls />
                    <Line type="monotone" dataKey="quality" name="Quality" stroke="var(--chart-4)" connectNulls />
                    <Line type="monotone" dataKey="delivery" name="Delivery" stroke="var(--chart-1)" connectNulls />
                    <Line type="monotone" dataKey="price" name="Price" stroke="var(--chart-2)" connectNulls />
                    <Line type="monotone" dataKey="responsiveness" name="Responsiveness" stroke="var(--chart-3)" connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              )}
              <p className="text-xs text-gray-500">
                Evaluations per quarter: {(data.history ?? []).map((h) => `${h.quarter} ${h.evaluations}`).join(' · ')}
              </p>
            </div>
          )}

          {data && suppliers.length > 0 && tab === 'actions' && (
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">
                  Open Action Items ({data.summary.openActions}, {data.summary.overdueActions} overdue)
                </h3>
                {(data.actions ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">No open action items on the latest evaluations.</p>
                ) : (
                  <DataGrid search={false} emptyText={null}>
                    <thead>
                      <tr>
                        {['Vendor', 'Action', 'Owner', 'Due', 'Status', 'From'].map((h) => (
                          <th key={h}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(data.actions ?? []).map((a, i) => (
                        <tr key={i} className={a.overdue ? 'bg-red-50' : ''}>
                          <td className="font-medium">{a.vendorName}</td>
                          <td>{a.action}</td>
                          <td>{a.assignedTo ?? '—'}</td>
                          <td>
                            {a.dueDate ?? '—'} {a.overdue && <span className="text-red-600 text-xs">overdue</span>}
                          </td>
                          <td>{a.status}</td>
                          <td>{a.evaluationNumber ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </DataGrid>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="border border-red-200 rounded-lg p-3">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    Below 70 with no action item
                  </h4>
                  {(data.needsPlan ?? []).length === 0 ? (
                    <p className="text-sm text-gray-500">None.</p>
                  ) : (
                    <ul className="text-sm space-y-1">
                      {(data.needsPlan ?? []).map((n) => (
                        <li key={n.vendorName} className="flex justify-between">
                          <span>{n.vendorName}</span>
                          <span className="text-red-600 font-medium">{n.overallScore}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="border border-purple-200 rounded-lg p-3">
                  <h4 className="font-semibold text-gray-900 mb-2">Reviews due</h4>
                  {(data.reviewDue ?? []).length === 0 ? (
                    <p className="text-sm text-gray-500">Every vendor was evaluated in the last {data.summary.reviewIntervalDays} days.</p>
                  ) : (
                    <ul className="text-sm space-y-1">
                      {(data.reviewDue ?? []).map((r) => (
                        <li key={r.vendorName} className="flex justify-between">
                          <span>{r.vendorName}</span>
                          <span className="text-gray-500">{r.lastEvaluation ?? 'never'}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {dialogVendor !== undefined && (
        <VendorEvaluationDialog
          vendorId={dialogVendor}
          onClose={() => setDialogVendor(undefined)}
          onSaved={(no) => {
            setDialogVendor(undefined)
            setMessage(`Evaluation ${no} saved as a draft. Another user approves it from the overview tab.`)
            retry()
          }}
        />
      )}
    </div>
  )
}
