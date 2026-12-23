'use client'

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { FileText, Plus, Download, Eye, Edit, Trash2, Copy, Layout, Filter, BarChart3, PieChart, TrendingUp } from 'lucide-react'
import { FinanceService } from '@/services/finance.service'

interface ReportTemplate {
  id: string
  name: string
  description: string
  category: 'financial_statements' | 'analytics' | 'compliance' | 'custom'
  reportType: 'table' | 'chart' | 'dashboard'
  dataSources: string[]
  columns: string[]
  filters: string[]
  groupBy: string[]
  createdBy: string
  createdDate: string
  lastModified: string
  executionCount: number
  status: 'draft' | 'published'
  scheduled: boolean
}

interface DataSource {
  id: string
  name: string
  type: 'table' | 'view' | 'query'
  category: string
  fields: number
  icon: any
}

export default function ReportBuilderPage() {
  const [reports, setReports] = useState<ReportTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewReport, setViewReport] = useState<ReportTemplate | null>(null)
  const [editReport, setEditReport] = useState<ReportTemplate | null>(null)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editStatus, setEditStatus] = useState<ReportTemplate['status']>('draft')
  const [saving, setSaving] = useState(false)

  const mapTemplate = (t: any): ReportTemplate => ({
    id: String(t?.id ?? ''),
    name: t?.name ?? 'Untitled Report',
    description: t?.description ?? '',
    category: (t?.category ?? 'custom') as ReportTemplate['category'],
    reportType: (t?.reportType ?? 'table') as ReportTemplate['reportType'],
    dataSources: Array.isArray(t?.dataSources) ? t.dataSources : [],
    columns: Array.isArray(t?.columns) ? t.columns : [],
    filters: Array.isArray(t?.filters) ? t.filters : [],
    groupBy: Array.isArray(t?.groupBy) ? t.groupBy : [],
    createdBy: t?.createdBy ?? '—',
    createdDate: t?.createdDate ?? t?.createdAt ?? '',
    lastModified: t?.lastModified ?? t?.updatedAt ?? t?.createdAt ?? '',
    executionCount: typeof t?.executionCount === 'number' ? t.executionCount : 0,
    status: (t?.status ?? 'draft') as ReportTemplate['status'],
    scheduled: Boolean(t?.scheduled),
  })

  const loadReports = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await FinanceService.getReportTemplates()
      const list = Array.isArray(res) ? res.map(mapTemplate) : []
      setReports(list)
    } catch (e: any) {
      setError(e?.message || 'Failed to load report templates')
      setReports([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports()
  }, [])

  const handleCreateReport = async () => {
    try {
      await FinanceService.createReportTemplate({
        name: 'New Report',
        category: 'custom',
        description: '',
        reportType: 'table',
        columns: [],
        filters: [],
        groupBy: [],
      })
      await loadReports()
    } catch (e: any) {
      setError(e?.message || 'Failed to create report template')
    }
  }

  const handleDeleteReport = async (id: string) => {
    try {
      await FinanceService.deleteReportTemplate(id)
      await loadReports()
    } catch (e: any) {
      setError(e?.message || 'Failed to delete report template')
    }
  }

  const handleDuplicateReport = async (report: ReportTemplate) => {
    try {
      await FinanceService.createReportTemplate({
        name: `${report.name} (Copy)`,
        description: report.description,
        category: report.category,
        reportType: report.reportType,
        dataSources: report.dataSources,
        columns: report.columns,
        filters: report.filters,
        groupBy: report.groupBy,
        status: 'draft',
      })
      await loadReports()
    } catch (e: any) {
      setError(e?.message || 'Failed to duplicate report template')
    }
  }

  const openEdit = (report: ReportTemplate) => {
    setEditReport(report)
    setEditName(report.name)
    setEditDescription(report.description)
    setEditStatus(report.status)
  }

  const handleSaveEdit = async () => {
    if (!editReport) return
    try {
      setSaving(true)
      await FinanceService.updateReportTemplate(editReport.id, {
        name: editName,
        description: editDescription,
        status: editStatus,
      })
      setEditReport(null)
      await loadReports()
    } catch (e: any) {
      setError(e?.message || 'Failed to update report template')
    } finally {
      setSaving(false)
    }
  }

  // Export the report template definition as JSON (real client-side export from fetched data).
  const handleExportReport = (report: ReportTemplate) => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${(report.name ?? '').replace(/\s+/g, '_')}_template.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  }

  const [dataSources] = useState<DataSource[]>([
    { id: '1', name: 'General Ledger', type: 'table', category: 'Accounting', fields: 15, icon: FileText },
    { id: '2', name: 'Accounts Receivable', type: 'view', category: 'AR/AP', fields: 12, icon: TrendingUp },
    { id: '3', name: 'Accounts Payable', type: 'view', category: 'AR/AP', fields: 12, icon: TrendingUp },
    { id: '4', name: 'Bank Transactions', type: 'table', category: 'Cash', fields: 10, icon: BarChart3 },
    { id: '5', name: 'Fixed Assets', type: 'table', category: 'Assets', fields: 18, icon: Layout },
    { id: '6', name: 'Budget', type: 'table', category: 'Budgeting', fields: 8, icon: PieChart },
    { id: '7', name: 'Tax Transactions', type: 'view', category: 'Tax', fields: 14, icon: FileText },
    { id: '8', name: 'Cost Centers', type: 'table', category: 'Costing', fields: 9, icon: BarChart3 }
  ])

  const stats = {
    totalReports: reports.length,
    publishedReports: reports.filter((r) => r.status === 'published').length,
    draftReports: reports.filter((r) => r.status === 'draft').length,
    scheduledReports: reports.filter((r) => r.scheduled).length,
    executions: reports.reduce((sum, r) => sum + (Number(r.executionCount) || 0), 0),
  }

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'financial_statements': return 'bg-blue-100 text-blue-700'
      case 'analytics': return 'bg-purple-100 text-purple-700'
      case 'compliance': return 'bg-orange-100 text-orange-700'
      case 'custom': return 'bg-green-100 text-green-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  const getReportTypeIcon = (type: string) => {
    switch (type) {
      case 'table': return <FileText className="h-4 w-4" />
      case 'chart': return <BarChart3 className="h-4 w-4" />
      case 'dashboard': return <Layout className="h-4 w-4" />
      default: return <FileText className="h-4 w-4" />
    }
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Custom Report Builder</h1>
            <p className="text-gray-600 mt-1">Drag-and-drop report designer with advanced analytics</p>
          </div>
          <Button
            onClick={handleCreateReport}
          >
            <Plus />
            Create Report
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <FileText className="h-4 w-4 text-sky-600" />
              <span className="text-sm text-gray-600">Total Reports</span>
            </div>
            <p className="text-xl font-semibold text-gray-900">{stats.totalReports}</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <Eye className="h-4 w-4 text-green-600" />
              <span className="text-sm text-gray-600">Published</span>
            </div>
            <p className="text-xl font-semibold text-green-600">{stats.publishedReports}</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <Edit className="h-4 w-4 text-yellow-600" />
              <span className="text-sm text-gray-600">Draft</span>
            </div>
            <p className="text-xl font-semibold text-yellow-600">{stats.draftReports}</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <TrendingUp className="h-4 w-4 text-purple-600" />
              <span className="text-sm text-gray-600">Scheduled</span>
            </div>
            <p className="text-xl font-semibold text-purple-600">{stats.scheduledReports}</p>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center gap-3 mb-2">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              <span className="text-sm text-gray-600">Executions</span>
            </div>
            <p className="text-xl font-semibold text-blue-600">{stats.executions}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
          <div className="lg:col-span-2 space-y-2">
            <h2 className="text-base font-semibold text-gray-900">My Reports</h2>
            {reports.map((report) => (
              <div key={report.id} className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      {getReportTypeIcon(report.reportType)}
                      <h3 className="text-sm font-semibold text-gray-900">{report.name}</h3>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getCategoryColor(report.category)}`}>
                        {(report.category ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                      {report.scheduled && (
                        <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
                          SCHEDULED
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-600">{report.description}</p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                    report.status === 'published' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                  }`}>
                    {(report.status ?? '').toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2">
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Data Sources:</p>
                    <div className="flex flex-wrap gap-1">
                      {(report.dataSources ?? []).map((ds, idx) => (
                        <span key={idx} className="px-2 py-0.5 bg-sky-100 text-sky-700 rounded text-xs">
                          {ds}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600 mb-1">Filters:</p>
                    <div className="flex flex-wrap gap-1">
                      {(report.filters ?? []).map((filter, idx) => (
                        <span key={idx} className="px-2 py-0.5 bg-purple-100 text-purple-700 rounded text-xs">
                          {filter}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-3 border-t border-gray-200 mb-2">
                  <div>
                    <p className="text-xs text-gray-600">Created By</p>
                    <p className="text-sm font-medium text-gray-900">{report.createdBy}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Last Modified</p>
                    <p className="text-sm font-medium text-gray-900">{dateText(report.lastModified, 'en-IN')}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Executions</p>
                    <p className="text-sm font-medium text-gray-900">{report.executionCount}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Type</p>
                    <p className="text-sm font-medium text-gray-900">{(report.reportType ?? '').toUpperCase()}</p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={() => setViewReport(report)}
                  >
                    <Eye />
                    Run Report
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => openEdit(report)}
                  >
                    <Edit />
                    Edit
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleDuplicateReport(report)}
                  >
                    <Copy />
                    Duplicate
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleExportReport(report)}
                  >
                    <Download />
                    Export
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleDeleteReport(report.id)}
                    className="text-red-700"
                  >
                    <Trash2 />
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Available Data Sources</h3>
              <div className="space-y-2">
                {dataSources.map((ds) => {
                  const IconComponent = ds.icon
                  return (
                    <div key={ds.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                      <div className="flex items-center gap-3">
                        <IconComponent className="h-5 w-5 text-sky-600" />
                        <div>
                          <p className="font-medium text-sm text-gray-900">{ds.name}</p>
                          <p className="text-xs text-gray-600">{ds.category} • {ds.fields} fields</p>
                        </div>
                      </div>
                      <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs">
                        {(ds.type ?? '').toUpperCase()}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
              <h3 className="text-sm font-semibold mb-2">Report Builder Features</h3>
              <ul className="space-y-2 text-sm">
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Drag-and-drop interface for column selection</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Advanced filtering and grouping options</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Multiple output formats (PDF, Excel, CSV)</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Scheduled report generation and email</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Chart types: Bar, Line, Pie, Scatter, Heatmap</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Formula builder for calculated fields</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Cross-module data integration</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-600">•</span>
                  <span>Role-based access control for reports</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {viewReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setViewReport(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <h2 className="text-base font-semibold text-gray-900">{viewReport.name}</h2>
              <button onClick={() => setViewReport(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <p className="mt-1 text-sm text-gray-600">{viewReport.description || 'No description'}</p>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Category</dt><dd className="text-gray-900">{viewReport.category}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Type</dt><dd className="text-gray-900">{viewReport.reportType}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Status</dt><dd className="text-gray-900">{viewReport.status}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Data Sources</dt><dd className="text-gray-900">{(viewReport.dataSources ?? []).join(', ') || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Columns</dt><dd className="text-gray-900">{(viewReport.columns ?? []).join(', ') || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Filters</dt><dd className="text-gray-900">{(viewReport.filters ?? []).join(', ') || '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Executions</dt><dd className="text-gray-900">{viewReport.executionCount}</dd></div>
            </dl>
            <div className="mt-3 flex justify-end">
              <Button variant="outline" onClick={() => setViewReport(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {editReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setEditReport(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between">
              <h2 className="text-base font-semibold text-gray-900">Edit Report</h2>
              <button onClick={() => setEditReport(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="mt-3 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700">Name</label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Description</label>
                <textarea
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  rows={3}
                  className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ReportTemplate['status'])}
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditReport(null)}>Cancel</Button>
              <Button
                onClick={handleSaveEdit}
                disabled={saving || !editName.trim()}
              >
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
