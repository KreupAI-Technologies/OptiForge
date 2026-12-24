'use client'

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import {
  Briefcase,
  Banknote,
  TrendingUp,
  TrendingDown,
  Settings,
  CheckCircle,
  AlertTriangle,
  Search,
  Filter,
  Download,
  Eye,
  Edit,
} from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { exportToCsv } from '@/lib/export'
import { companyCurrency } from '@/lib/currency';

interface JobCost {
  id: string
  jobNumber: string
  jobName: string
  customer: string
  startDate: string
  endDate: string
  status: 'not_started' | 'in_progress' | 'completed' | 'on_hold'
  estimatedCost: {
    material: number
    labor: number
    overhead: number
    total: number
  }
  actualCost: {
    material: number
    labor: number
    overhead: number
    total: number
  }
  variance: {
    material: number
    labor: number
    overhead: number
    total: number
  }
  completionPercentage: number
  billingAmount: number
  profitMargin: number
}

export default function JobCostingPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  const [jobs, setJobs] = useState<JobCost[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [detailJob, setDetailJob] = useState<JobCost | null>(null)
  const [editJob, setEditJob] = useState<JobCost | null>(null)
  const [costForm, setCostForm] = useState({ material: '', labor: '', overhead: '', estimate: '' })
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const csvColumns = [
    { key: 'jobNumber', label: 'Job' },
    { key: 'jobName', label: 'Name' },
    { key: 'customer', label: 'Customer' },
    { key: 'status', label: 'Status' },
    { key: 'estimated', label: 'Estimated Cost' },
    { key: 'material', label: 'Actual Material' },
    { key: 'labor', label: 'Actual Labour' },
    { key: 'overhead', label: 'Actual Overhead' },
    { key: 'actual', label: 'Actual Cost' },
    { key: 'variance', label: 'Variance' },
    { key: 'billing', label: 'Billing' },
    { key: 'margin', label: 'Margin %' },
  ]
  const csvRow = (j: JobCost) => ({
    jobNumber: j.jobNumber,
    jobName: j.jobName,
    customer: j.customer,
    status: j.status,
    estimated: j.estimatedCost.total,
    material: j.actualCost.material,
    labor: j.actualCost.labor,
    overhead: j.actualCost.overhead,
    actual: j.actualCost.total,
    variance: j.variance.total,
    billing: j.billingAmount,
    margin: Number(j.profitMargin ?? 0).toFixed(2),
  })

  const openUpdateCosts = (job: JobCost) => {
    setEditJob(job)
    setSaveError(null)
    setCostForm({
      material: String(job.actualCost.material),
      labor: String(job.actualCost.labor),
      overhead: String(job.actualCost.overhead),
      estimate: String(job.estimatedCost.total),
    })
  }

  const handleSaveCosts = async () => {
    if (!editJob) return
    const values = [costForm.material, costForm.labor, costForm.overhead, costForm.estimate].map(Number)
    if (values.some((v) => !Number.isFinite(v) || v < 0)) {
      setSaveError('Costs must be zero or more')
      return
    }
    setSaving(true)
    setSaveError(null)
    try {
      await FinanceService.updateJobCostSheet(editJob.id, {
        materialCost: values[0],
        laborCost: values[1],
        overheadCost: values[2],
        totalEstimatedCost: values[3],
      })
      setEditJob(null)
      setReloadKey((k) => k + 1)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Failed to update costs')
    } finally {
      setSaving(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const raw = (await FinanceService.getJobCostSheets()) as any[]
        if (cancelled) return
        const validStatuses = ['not_started', 'in_progress', 'completed', 'on_hold']
        const mapped: JobCost[] = (raw || []).map((j: any, i: number) => {
          // The cost sheet records actual material/labour/overhead and an
          // estimated total only; estimate components stay at zero.
          const estMaterial = 0
          const estLabor = 0
          const estOverhead = 0
          const estTotal = Number(j.totalEstimatedCost ?? 0)
          const actMaterial = Number(j.materialCost ?? 0)
          const actLabor = Number(j.laborCost ?? 0)
          const actOverhead = Number(j.overheadCost ?? 0)
          const actTotal = Number(j.totalActualCost ?? (actMaterial + actLabor + actOverhead))
          const billingAmount = Number(j.billingAmount ?? j.contractValue ?? j.sellingPrice ?? 0)
          const rawStatus = String(j.status ?? 'not_started').toLowerCase().replace(/[\s-]+/g, '_')
          const status = (validStatuses.includes(rawStatus) ? rawStatus : 'in_progress') as JobCost['status']
          const profitMargin = Number(
            j.profitMargin ?? (billingAmount > 0 ? ((billingAmount - actTotal) / billingAmount) * 100 : 0)
          )
          return {
            id: String(j.id ?? `JOB-${i}`),
            jobNumber: String(j.jobNumber ?? j.costSheetNumber ?? j.id ?? `J-${i}`),
            jobName: String(j.jobName ?? j.name ?? j.title ?? j.projectName ?? 'Job'),
            customer: String(j.customer ?? j.customerName ?? j.clientName ?? '-'),
            startDate: String(j.costingDate ?? j.createdAt ?? ''),
            endDate: String(j.endDate ?? j.targetDate ?? j.dueDate ?? ''),
            status,
            estimatedCost: { material: estMaterial, labor: estLabor, overhead: estOverhead, total: estTotal },
            actualCost: { material: actMaterial, labor: actLabor, overhead: actOverhead, total: actTotal },
            variance: {
              material: actMaterial - estMaterial,
              labor: actLabor - estLabor,
              overhead: actOverhead - estOverhead,
              total: actTotal - estTotal,
            },
            completionPercentage: Number(j.completionPercentage ?? j.progress ?? 0),
            billingAmount,
            profitMargin,
          }
        })
        setJobs(mapped)
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Failed to load')
          setJobs([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const filteredJobs = jobs.filter(job => {
    const matchesSearch =
      (job.jobName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.jobNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (job.customer ?? '').toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus = statusFilter === 'all' || job.status === statusFilter
    return matchesSearch && matchesStatus
  })

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(Math.abs(amount))
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'not_started':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      case 'in_progress':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'completed':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'on_hold':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const totalActiveJobs = jobs.filter(j => j.status === 'in_progress').length
  const totalEstimatedCost = jobs.reduce((sum, j) => sum + (Number(j.estimatedCost.total) || 0), 0)
  const totalActualCost = jobs.reduce((sum, j) => sum + (Number(j.actualCost.total) || 0), 0)
  const totalBilling = jobs.reduce((sum, j) => sum + (Number(j.billingAmount) || 0), 0)

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Job Costing</h1>
            <p className="text-gray-600 mt-1">Track costs and profitability of individual jobs and projects</p>
          </div>
          <Button onClick={() => exportToCsv('job-costing', filteredJobs.map(csvRow), csvColumns)} disabled={filteredJobs.length === 0}>
            <Download />
            Export Report
          </Button>
        </div>

        {isLoading && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700">
            Loading job cost sheets…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" />
            {loadError}
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Jobs</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{totalActiveJobs}</p>
                <p className="text-xs text-gray-600 mt-1">In progress</p>
              </div>
              <Briefcase className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Estimated</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatCurrency(totalEstimatedCost)}</p>
                <p className="text-xs text-gray-600 mt-1">Budgeted cost</p>
              </div>
              <Banknote className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Actual Cost</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatCurrency(totalActualCost)}</p>
                <p className="text-xs text-gray-600 mt-1">Cost incurred</p>
              </div>
              <TrendingDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Billing</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatCurrency(totalBilling)}</p>
                <p className="text-xs text-gray-600 mt-1">Revenue value</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[300px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by job name, number, or customer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="not_started">Not Started</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
                <option value="on_hold">On Hold</option>
              </select>
            </div>
          </div>
        </div>

        {/* Job List */}
        <div className="space-y-2">
          {filteredJobs.map((job) => (
            <div key={job.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="p-3">
                {/* Job Header */}
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-start gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                      <Briefcase className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">{job.jobName}</h3>
                      <p className="text-sm text-gray-600">{job.jobNumber} • {job.customer}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(job.status)}`}>
                          {job.status === 'completed' && <CheckCircle className="h-3 w-3" />}
                          {(job.status ?? '').replace('_', ' ').toUpperCase()}
                        </span>
                        <span className="text-xs text-gray-500">
                          {dateText(job.startDate, 'en-IN')} - {dateText(job.endDate, 'en-IN')}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">Profit Margin</p>
                    <p className={`text-xl font-semibold ${job.profitMargin >= 25 ? 'text-green-600' : job.profitMargin >= 15 ? 'text-yellow-600' : 'text-red-600'}`}>
                      {Number(job.profitMargin ?? 0).toFixed(1)}%
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mb-2">
                  <div className="flex justify-between text-sm mb-2">
                    <span className="font-medium text-gray-700">Job Completion</span>
                    <span className="font-semibold text-gray-900">{job.completionPercentage}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className="bg-green-600 h-3 rounded-full"
                      style={{ width: `${job.completionPercentage}%` }}
                    />
                  </div>
                </div>

                {/* Cost Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mb-2">
                  {/* Estimated */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                      <Settings className="h-4 w-4 text-blue-600" />
                      Estimated Cost
                    </h4>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Material:</span>
                        <span className="font-medium text-gray-900">{formatCurrency(job.estimatedCost.material)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Labor:</span>
                        <span className="font-medium text-gray-900">{formatCurrency(job.estimatedCost.labor)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Overhead:</span>
                        <span className="font-medium text-gray-900">{formatCurrency(job.estimatedCost.overhead)}</span>
                      </div>
                      <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                        <span className="font-semibold text-gray-900">Total:</span>
                        <span className="font-semibold text-blue-600">{formatCurrency(job.estimatedCost.total)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Actual */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-orange-600" />
                      Actual Cost
                    </h4>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Material:</span>
                        <span className="font-medium text-gray-900">{formatCurrency(job.actualCost.material)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Labor:</span>
                        <span className="font-medium text-gray-900">{formatCurrency(job.actualCost.labor)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Overhead:</span>
                        <span className="font-medium text-gray-900">{formatCurrency(job.actualCost.overhead)}</span>
                      </div>
                      <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                        <span className="font-semibold text-gray-900">Total:</span>
                        <span className="font-semibold text-orange-600">{formatCurrency(job.actualCost.total)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Variance */}
                  <div>
                    <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-purple-600" />
                      Variance
                    </h4>
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Material:</span>
                        <span className={`font-medium ${job.variance.material >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {job.variance.material >= 0 ? '+' : ''}{formatCurrency(job.variance.material)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Labor:</span>
                        <span className={`font-medium ${job.variance.labor >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {job.variance.labor >= 0 ? '+' : ''}{formatCurrency(job.variance.labor)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Overhead:</span>
                        <span className={`font-medium ${job.variance.overhead >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {job.variance.overhead >= 0 ? '+' : ''}{formatCurrency(job.variance.overhead)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm pt-2 border-t border-gray-200">
                        <span className="font-semibold text-gray-900">Total:</span>
                        <span className={`font-semibold ${job.variance.total >= 0 ? 'text-red-600' : 'text-green-600'}`}>
                          {job.variance.total >= 0 ? '+' : ''}{formatCurrency(job.variance.total)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Billing Info */}
                <div className="rounded-lg mb-2 px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Total Billing Amount</p>
                      <p className="text-xl font-semibold text-gray-900">{formatCurrency(job.billingAmount)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600 mb-1">Projected Profit</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {formatCurrency(job.billingAmount - job.actualCost.total)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
                  <Button variant="ghost" onClick={() => setDetailJob(job)}>
                    <Eye />
                    View Details
                  </Button>
                  <Button variant="ghost" onClick={() => openUpdateCosts(job)}>
                    <Edit />
                    Update Costs
                  </Button>
                  <Button variant="ghost" onClick={() => exportToCsv(`job-${job.jobNumber}`, [csvRow(job)], csvColumns)}>
                    <Download />
                    Job Report
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {detailJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setDetailJob(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">{detailJob.jobNumber}: {detailJob.jobName}</h2>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {Object.entries(csvRow(detailJob)).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-gray-500">{csvColumns.find((c) => c.key === k)?.label ?? k}</dt>
                  <dd className="text-gray-900 text-right">{typeof v === 'number' ? formatCurrency(v) : v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex justify-end">
              <Button variant="outline" onClick={() => setDetailJob(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {editJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setEditJob(null)}>
          <div className="w-full max-w-md rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-1">Update costs: {editJob.jobNumber}</h2>
            <p className="text-xs text-gray-500 mb-2">Actual cost is the sum of material, labour and overhead.</p>
            {saveError && <div className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</div>}
            {([
              ['material', 'Actual material'],
              ['labor', 'Actual labour'],
              ['overhead', 'Actual overhead'],
              ['estimate', 'Estimated total cost'],
            ] as const).map(([key, label]) => (
              <label key={key} className="block text-sm text-gray-700 mb-2">{label}
                <input type="number" min="0" step="0.01" value={costForm[key]} onChange={(e) => setCostForm({ ...costForm, [key]: e.target.value })} className="h-8 mt-1 block w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
            ))}
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditJob(null)}>Cancel</Button>
              <Button onClick={handleSaveCosts} disabled={saving}>{saving ? 'Saving…' : 'Save costs'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
