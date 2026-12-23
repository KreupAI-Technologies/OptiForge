'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  CheckCircle,
  Clock,
  FileText,
  Building2,
  Calendar,
  Download,
  Eye,
  Send,
  XCircle,
  RefreshCw,
  Search,
  Plus,
  ArrowRight,
  TrendingUp,
  ExternalLink,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart as RePieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { exportToCsv } from '@/lib/export'
import {
  ONBOARDING_STAGES,
  OnboardingApplication,
  OnboardingDocument,
  OnboardingStatus,
  onboardingError,
  supplierOnboardingService,
} from '@/services/supplier-onboarding.service'

const STAGE_LABEL: Record<OnboardingStatus, string> = {
  submitted: 'Submitted',
  screening: 'Screening',
  documentation: 'Documentation',
  verification: 'Verification',
  approval: 'Approval',
  approved: 'Approved',
  rejected: 'Rejected',
}

const NEXT_ACTION: Partial<Record<OnboardingStatus, string>> = {
  submitted: 'Start Screening',
  screening: 'Move to Documentation',
  documentation: 'Send to Verification',
  verification: 'Send for Approval',
}

const DOC_STYLE: Record<OnboardingDocument['status'], string> = {
  pending: 'bg-gray-100 text-gray-700',
  requested: 'bg-amber-100 text-amber-700',
  received: 'bg-blue-100 text-blue-700',
  verified: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
}

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899']

const getStatusColor = (status: string) => {
  switch (status) {
    case 'approved': return 'bg-green-100 text-green-700'
    case 'approval': return 'bg-blue-100 text-blue-700'
    case 'verification': return 'bg-purple-100 text-purple-700'
    case 'documentation': return 'bg-amber-100 text-amber-700'
    case 'screening': return 'bg-yellow-100 text-yellow-700'
    case 'rejected': return 'bg-red-100 text-red-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

const progressOf = (a: OnboardingApplication): number => {
  if (a.status === 'approved') return 100
  if (a.status === 'rejected') return 0
  const idx = ONBOARDING_STAGES.indexOf(a.status)
  return percentOf(idx, ONBOARDING_STAGES.length - 1)
}

const day = (v?: string | null) => (v ? String(v).slice(0, 10) : '—')

const emptyForm = {
  companyName: '',
  contactName: '',
  email: '',
  phone: '',
  category: '',
  gstNumber: '',
  panNumber: '',
  address: '',
  priority: 'medium' as 'high' | 'medium' | 'low',
  assignedTo: '',
  notes: '',
}

export default function SupplierOnboarding() {
  const [activeTab, setActiveTab] = useState<'overview' | 'applications'>('overview')
  const [applications, setApplications] = useState<OnboardingApplication[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState<OnboardingApplication | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [stepNote, setStepNote] = useState('')
  const [rejectReason, setRejectReason] = useState('')
  const [riskScore, setRiskScore] = useState('')
  const [docRefs, setDocRefs] = useState<Record<string, string>>({})
  const [newDocName, setNewDocName] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setApplications(await supplierOnboardingService.list())
    } catch (err) {
      setLoadError(onboardingError(err, 'Failed to load onboarding applications'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const openApplication = (app: OnboardingApplication) => {
    setSelected(app)
    setError(null)
    setNotice(null)
    setStepNote('')
    setRejectReason('')
    setRiskScore(app.riskScore === null || app.riskScore === undefined ? '' : String(app.riskScore))
    setDocRefs(Object.fromEntries((app.documents ?? []).map((d) => [d.name, d.reference ?? ''])))
    setNewDocName('')
  }

  /** Runs an action on the open application and refreshes it and the list. */
  const act = async (fn: () => Promise<OnboardingApplication>, done?: string) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const updated = await fn()
      setApplications((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      openApplication(updated)
      if (done) setNotice(done)
    } catch (err) {
      setError(onboardingError(err, 'The action failed'))
    } finally {
      setBusy(false)
    }
  }

  const handleCreate = async () => {
    if (!form.companyName.trim()) {
      setError('Company name is required.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const payload = Object.fromEntries(
        Object.entries(form).filter(([, v]) => typeof v === 'string' && v.trim() !== ''),
      ) as typeof form
      const created = await supplierOnboardingService.create({ ...payload, companyName: (form.companyName ?? '').trim() })
      setApplications((prev) => [created, ...prev])
      setShowNew(false)
      setForm(emptyForm)
      openApplication(created)
    } catch (err) {
      setError(onboardingError(err, 'Failed to create the application'))
    } finally {
      setBusy(false)
    }
  }

  const handleApprove = async (app: OnboardingApplication) => {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const { application } = await supplierOnboardingService.approve(app.id, stepNote.trim() || undefined)
      setApplications((prev) => prev.map((a) => (a.id === application.id ? application : a)))
      openApplication(application)
      setNotice(`${application.companyName} is now an active vendor.`)
    } catch (err) {
      setError(onboardingError(err, 'Failed to approve the supplier'))
    } finally {
      setBusy(false)
    }
  }

  const handleExportApplications = () => {
    exportToCsv(
      'supplier-onboarding-applications.csv',
      filtered.map((a) => ({
        application: a.applicationNumber,
        company: a.companyName,
        contact: a.contactName ?? '',
        email: a.email ?? '',
        phone: a.phone ?? '',
        category: a.category ?? '',
        status: STAGE_LABEL[a.status],
        progress: progressOf(a),
        priority: a.priority,
        riskScore: a.riskScore ?? '',
        documentsVerified: `${(a.documents ?? []).filter((d) => d.status === 'verified').length}/${(a.documents ?? []).length}`,
        assignedTo: a.assignedTo ?? '',
        submitted: day(a.createdAt),
        decided: day(a.decidedAt),
        vendorId: a.vendorId ?? '',
      })),
    )
  }

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return applications.filter((a) => {
      if (statusFilter === 'open' && ['approved', 'rejected'].includes(a.status)) return false
      if (!['all', 'open'].includes(statusFilter) && a.status !== statusFilter) return false
      if (!term) return true
      return [a.companyName, a.applicationNumber, a.contactName, a.email, a.category]
        .some((v) => (v ?? '').toLowerCase().includes(term))
    })
  }, [applications, search, statusFilter])

  const metrics = useMemo(() => {
    const approved = applications.filter((a) => a.status === 'approved')
    const rejected = applications.filter((a) => a.status === 'rejected').length
    const decided = approved.length + rejected
    const days = approved
      .filter((a) => a.decidedAt)
      .map((a) => (new Date(a.decidedAt!).getTime() - new Date(a.createdAt).getTime()) / 86400000)
    return {
      total: applications.length,
      inProgress: applications.length - decided,
      urgent: applications.filter((a) => a.priority === 'high' && !['approved', 'rejected'].includes(a.status)).length,
      approved: approved.length,
      rejected,
      avgTime: days.length ? Math.round((days.reduce((s, d) => s + d, 0) / (days.length || 1)) * 10) / 10 : null,
      successRate: decided ? percentOf(approved.length, decided) : null,
    }
  }, [applications])

  const byStage = useMemo(
    () =>
      (Object.keys(STAGE_LABEL) as OnboardingStatus[]).map((s) => ({
        stage: STAGE_LABEL[s],
        count: applications.filter((a) => a.status === s).length,
      })),
    [applications],
  )

  const byCategory = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of applications) m.set(a.category || 'Uncategorised', (m.get(a.category || 'Uncategorised') ?? 0) + 1)
    return Array.from(m.entries()).map(([category, count]) => ({ category, count }))
  }, [applications])

  const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
  const labelCls = 'block text-sm font-medium text-gray-700 mb-1'

  return (
    <div className="p-3 space-y-2 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="bg-white rounded-lg p-3 border border-gray-200">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
              Supplier Onboarding Portal
            </h1>
            <p className="text-gray-600 mt-2">Register, verify and approve new suppliers into the vendor master</p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              onClick={() => void load()}
              disabled={loading}
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button
              variant="outline"
              onClick={handleExportApplications}
              title="Export Applications"
            >
              <Download />
              Export
            </Button>
            <Button
              onClick={() => {
                setForm(emptyForm)
                setError(null)
                setShowNew(true)
              }}
            >
              <Plus />
              New Application
            </Button>
          </div>
        </div>

        {loadError && (
          <div className="mb-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{loadError}</div>
        )}

        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <Metric label="Total Applications" value={metrics.total} icon={<FileText className="w-4 h-4 text-blue-600" />} tone="blue" />
          <Metric
            label="In Progress"
            value={metrics.inProgress}
            sub={metrics.urgent ? `${metrics.urgent} high priority` : undefined}
            icon={<Clock className="w-4 h-4 text-amber-600" />}
            tone="amber"
          />
          <Metric label="Approved" value={metrics.approved} icon={<CheckCircle className="w-4 h-4 text-green-600" />} tone="green" />
          <Metric label="Rejected" value={metrics.rejected} icon={<XCircle className="w-4 h-4 text-red-600" />} tone="red" />
          <Metric
            label="Avg Time to Approve"
            value={metrics.avgTime === null ? '—' : `${metrics.avgTime}d`}
            icon={<Calendar className="w-4 h-4 text-purple-600" />}
            tone="purple"
          />
          <Metric
            label="Success Rate"
            value={metrics.successRate === null ? '—' : `${metrics.successRate}%`}
            icon={<TrendingUp className="w-4 h-4 text-indigo-600" />}
            tone="indigo"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-lg">
          {(['overview', 'applications'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                activeTab === tab ? 'bg-white text-blue-600' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </button>
          ))}
        </div>

        <div className="p-3">
          {activeTab === 'overview' && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Applications by Stage</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={byStage}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="stage" stroke="#6B7280" />
                      <YAxis allowDecimals={false} stroke="#6B7280" />
                      <Tooltip />
                      <Bar dataKey="count" fill="#3B82F6" name="Applications" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="bg-gray-50 p-3 rounded-lg">
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Category Distribution</h3>
                  {byCategory.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6 text-center">No applications yet.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height={250}>
                      <RePieChart>
                        <Pie data={byCategory} cx="50%" cy="50%" outerRadius={80} dataKey="count" nameKey="category" label>
                          {byCategory.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </RePieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="bg-white border border-gray-200 rounded-lg">
                <div className="p-3 border-b border-gray-200">
                  <h3 className="text-sm font-semibold text-gray-900">Recent Applications</h3>
                </div>
                <div className="p-3 space-y-2">
                  {applications.length === 0 && (
                    <p className="text-sm text-gray-500">No applications yet. Use “New Application” to register a supplier.</p>
                  )}
                  {applications.slice(0, 5).map((app) => (
                    <button
                      key={app.id}
                      onClick={() => openApplication(app)}
                      className="w-full text-left flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition"
                    >
                      <div className="flex items-center gap-2">
                        <Building2 className="w-4 h-4 text-gray-600" />
                        <div>
                          <div className="font-medium text-gray-900">{app.companyName}</div>
                          <div className="text-sm text-gray-600">
                            {app.applicationNumber} • {app.category || 'Uncategorised'} • {app.contactName || 'No contact'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="text-right">
                          <div className="text-sm text-gray-600">Progress</div>
                          <div className="font-medium">{progressOf(app)}%</div>
                        </div>
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(app.status)}`}>
                          {STAGE_LABEL[app.status]}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'applications' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by company, number, contact or category..."
                    className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="open">In Progress</option>
                  {(Object.keys(STAGE_LABEL) as OnboardingStatus[]).map((s) => (
                    <option key={s} value={s}>{STAGE_LABEL[s]}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <DataGrid search={false}>
                  <thead>
                    <tr>
                      {['Application', 'Company', 'Contact', 'Category', 'Progress', 'Status', 'Priority', 'Actions'].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={8} className="text-center text-gray-500">
                          {loading ? 'Loading…' : 'No applications match.'}
                        </td>
                      </tr>
                    )}
                    {filtered.map((app) => (
                      <tr key={app.id}>
                        <td className="font-medium text-blue-600">{app.applicationNumber}</td>
                        <td>
                          <div className="font-medium text-gray-900">{app.companyName}</div>
                          <div className="text-gray-500">Applied: {day(app.createdAt)}</div>
                        </td>
                        <td>
                          <div className="text-gray-900">{app.contactName || '—'}</div>
                          <div className="text-gray-500">{app.email || ''}</div>
                        </td>
                        <td className="text-gray-900">{app.category || '—'}</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 bg-gray-200 rounded-full h-2 min-w-[60px]">
                              <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${progressOf(app)}%` }} />
                            </div>
                            <span className="text-gray-600">{progressOf(app)}%</span>
                          </div>
                        </td>
                        <td>
                          <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(app.status)}`}>
                            {STAGE_LABEL[app.status]}
                          </span>
                        </td>
                        <td className="capitalize">{app.priority}</td>
                        <td>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openApplication(app)}
                          >
                            <Eye /> Open
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* New application */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setShowNew(false)}>
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="px-3 py-2 border-b flex justify-between items-center">
              <h3 className="text-sm font-semibold">New Supplier Application</h3>
              <button onClick={() => setShowNew(false)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>
            <div className="px-3 py-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              {error && <div className="md:col-span-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
              <div className="md:col-span-2">
                <label className={labelCls}>Company Name *</label>
                <input className={inputCls} value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Contact Name</label>
                <input className={inputCls} value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Email</label>
                <input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Phone</label>
                <input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Category</label>
                <input className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Sheet Metal" />
              </div>
              <div>
                <label className={labelCls}>GST Number</label>
                <input className={inputCls} value={form.gstNumber} onChange={(e) => setForm({ ...form, gstNumber: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>PAN</label>
                <input className={inputCls} value={form.panNumber} onChange={(e) => setForm({ ...form, panNumber: e.target.value })} />
              </div>
              <div>
                <label className={labelCls}>Priority</label>
                <select className={inputCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as typeof form.priority })}>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Assigned To</label>
                <input className={inputCls} value={form.assignedTo} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Registered Address</label>
                <textarea rows={2} className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>Notes</label>
                <textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              <p className="md:col-span-2 text-xs text-gray-500">
                The standard onboarding document checklist is added automatically; you can add more on the application.
              </p>
            </div>
            <div className="px-3 py-2 border-t flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowNew(false)}>Cancel</Button>
              <Button onClick={handleCreate} disabled={busy}>
                {busy ? 'Creating…' : 'Create Application'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Application detail */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="px-3 py-2 border-b flex justify-between items-center">
              <div>
                <h3 className="text-sm font-semibold">{selected.companyName}</h3>
                <p className="text-sm text-gray-500">
                  {selected.applicationNumber} · submitted {day(selected.createdAt)}
                  {selected.createdBy ? ` by ${selected.createdBy}` : ''}
                </p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>
            <div className="px-3 py-3 space-y-2">
              {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
              {notice && <div className="text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">{notice}</div>}

              {/* Stage stepper */}
              <div className="flex items-center gap-1 flex-wrap">
                {ONBOARDING_STAGES.map((stage, i) => {
                  const cur = ONBOARDING_STAGES.indexOf(selected.status)
                  const done = selected.status !== 'rejected' && (i < cur || selected.status === 'approved')
                  const current = stage === selected.status
                  return (
                    <React.Fragment key={stage}>
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                          current ? 'bg-blue-600 text-white' : done ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {STAGE_LABEL[stage]}
                      </span>
                      {i < ONBOARDING_STAGES.length - 1 && <ArrowRight className="w-3 h-3 text-gray-400" />}
                    </React.Fragment>
                  )
                })}
                {selected.status === 'rejected' && (
                  <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-red-600 text-white">Rejected</span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-x-4 gap-y-2 text-sm">
                <div><span className="text-gray-500">Contact:</span> {selected.contactName || '—'}</div>
                <div><span className="text-gray-500">Email:</span> {selected.email || '—'}</div>
                <div><span className="text-gray-500">Phone:</span> {selected.phone || '—'}</div>
                <div><span className="text-gray-500">Category:</span> {selected.category || '—'}</div>
                <div><span className="text-gray-500">GST:</span> {selected.gstNumber || '—'}</div>
                <div><span className="text-gray-500">PAN:</span> {selected.panNumber || '—'}</div>
                <div><span className="text-gray-500">Priority:</span> <span className="capitalize">{selected.priority}</span></div>
                <div><span className="text-gray-500">Assigned to:</span> {selected.assignedTo || '—'}</div>
                <div><span className="text-gray-500">Risk score:</span> {selected.riskScore ?? 'Not assessed'}</div>
                {selected.address && <div className="md:col-span-3"><span className="text-gray-500">Address:</span> {selected.address}</div>}
                {selected.rejectionReason && (
                  <div className="md:col-span-3 text-red-700"><span className="text-gray-500">Rejected:</span> {selected.rejectionReason}</div>
                )}
                {selected.vendorId && (
                  <div className="md:col-span-3">
                    <Link href={`/procurement/vendors/${selected.vendorId}`} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                      Open vendor record <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                )}
              </div>

              {/* Documents */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-semibold">Documents</h4>
                  {!['approved', 'rejected'].includes(selected.status) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => act(() => supplierOnboardingService.requestDocuments(selected.id, { message: stepNote.trim() || undefined }), 'Document request recorded.')}
                      disabled={busy}
                    >
                      <Send /> Request Missing Documents
                    </Button>
                  )}
                </div>
                <table className="of-table">
                  <thead>
                    <tr className="text-gray-600">
                      <th className="pr-2">Document</th>
                      <th className="pr-2">Status</th>
                      <th className="pr-2">Reference</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(selected.documents ?? []).map((d) => (
                      <tr key={d.name}>
                        <td className="pr-2">
                          {d.name}
                          {d.required && <span className="text-red-500"> *</span>}
                        </td>
                        <td className="pr-2">
                          <span className={`px-1.5 py-0.5 rounded text-xs ${DOC_STYLE[d.status]}`}>{d.status}</span>
                        </td>
                        <td className="pr-2">
                          <input
                            className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            placeholder="Doc no. / file / link"
                            disabled={['approved', 'rejected'].includes(selected.status)}
                            value={docRefs[d.name] ?? ''}
                            onChange={(e) => setDocRefs({ ...docRefs, [d.name]: e.target.value })}
                          />
                        </td>
                        <td>
                          {!['approved', 'rejected'].includes(selected.status) && (
                            <div className="flex gap-1">
                              {(['received', 'verified', 'rejected'] as const)
                                .filter((st) => st !== d.status)
                                .map((st) => (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    key={st}
                                    disabled={busy}
                                    onClick={() =>
                                      act(() =>
                                        supplierOnboardingService.updateDocument(selected.id, {
                                          name: d.name,
                                          status: st,
                                          reference: docRefs[d.name]?.trim() || undefined,
                                        }),
                                      )
                                    }
                                  >
                                    {st === 'received' ? 'Received' : st === 'verified' ? 'Verify' : 'Reject'}
                                  </Button>
                                ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!['approved', 'rejected'].includes(selected.status) && (
                  <div className="flex gap-2 mt-2">
                    <input
                      className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                      placeholder="Add another document to the checklist"
                      value={newDocName}
                      onChange={(e) => setNewDocName(e.target.value)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy || !newDocName.trim()}
                      onClick={() =>
                        act(() =>
                          supplierOnboardingService.updateDocument(selected.id, { name: newDocName.trim(), status: 'pending', required: true }),
                        )
                      }
                    >
                      Add
                    </Button>
                  </div>
                )}
              </div>

              {/* Risk + step */}
              {!['approved', 'rejected'].includes(selected.status) && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className={labelCls}>Risk Score (0 low – 100 high)</label>
                    <div className="flex gap-2">
                      <input type="number" min={0} max={100} className={inputCls} value={riskScore} onChange={(e) => setRiskScore(e.target.value)} />
                      <Button
                        variant="outline"
                        disabled={busy || riskScore === ''}
                        onClick={() => act(() => supplierOnboardingService.update(selected.id, { riskScore: Number(riskScore) }), 'Risk score saved.')}
                      >
                        Save
                      </Button>
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className={labelCls}>Note for this step</label>
                    <input className={inputCls} value={stepNote} onChange={(e) => setStepNote(e.target.value)} />
                  </div>
                  <div className="md:col-span-3">
                    <label className={labelCls}>Rejection reason (to reject)</label>
                    <input className={inputCls} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
                  </div>
                </div>
              )}

              {/* History */}
              {(selected.history ?? []).length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1">History</h4>
                  <ul className="text-sm text-gray-700 space-y-1">
                    {(selected.history ?? []).map((h, i) => (
                      <li key={i}>
                        {String(h.at).slice(0, 16).replace('T', ' ')} —{' '}
                        {h.from && h.from !== h.to ? `${STAGE_LABEL[h.from as OnboardingStatus] ?? h.from} → ` : ''}
                        {STAGE_LABEL[h.to as OnboardingStatus] ?? h.to}
                        {h.by ? ` by ${h.by}` : ''}
                        {h.notes ? `: ${h.notes}` : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="px-3 py-2 border-t flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
              {!['approved', 'rejected'].includes(selected.status) && (
                <Button
                  variant="destructive"
                  disabled={busy || !rejectReason.trim()}
                  title={rejectReason.trim() ? 'Reject the application' : 'Enter a rejection reason first'}
                  onClick={() => act(() => supplierOnboardingService.reject(selected.id, rejectReason.trim()), 'Application rejected.')}
                >
                  Reject
                </Button>
              )}
              {NEXT_ACTION[selected.status] && (
                <Button
                  disabled={busy}
                  onClick={() => act(() => supplierOnboardingService.advance(selected.id, stepNote.trim() || undefined))}
                >
                  {NEXT_ACTION[selected.status]}
                </Button>
              )}
              {selected.status === 'approval' && (
                <Button
                  disabled={busy}
                  onClick={() => handleApprove(selected)}
                >
                  Approve &amp; Create Vendor
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Metric({
  label,
  value,
  sub,
  icon,
  tone,
}: {
  label: string
  value: React.ReactNode
  sub?: string
  icon: React.ReactNode
  tone: 'blue' | 'amber' | 'green' | 'red' | 'purple' | 'indigo'
}) {
  const bg: Record<typeof tone, string> = {
    blue: 'bg-primary-50 text-blue-600',
    amber: 'bg-amber-50 text-amber-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-primary-50 text-purple-600',
    indigo: 'bg-primary-50 text-indigo-600',
  }
  return (
    <div className={`p-3 rounded-lg ${bg[tone]}`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium">{label}</span>
        {icon}
      </div>
      <div className="text-xl font-semibold text-gray-900">{value}</div>
      {sub && <div className="text-sm text-orange-600">{sub}</div>}
    </div>
  )
}
