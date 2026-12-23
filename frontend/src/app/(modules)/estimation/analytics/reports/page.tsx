'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  FileText,
  Download,
  Calendar,
  Filter,
  TrendingUp,
  DollarSign,
  Target,
  Users,
  BarChart3,
  PieChart,
  LineChart,
  Activity,
  Loader2,
  AlertCircle,
  RefreshCw
} from 'lucide-react'
import {
  estimationReportScheduleService,
  estimationReportExportService,
  type ReportSchedule,
  type ReportExportFormat,
} from '@/services/estimation-report-schedule.service'

interface Report {
  id: string
  name: string
  category: string
  description: string
  frequency: string
  lastGenerated: string
  format: string
  status: 'available' | 'generating' | 'scheduled'
  size: string
}

// ---- Defensive transform: NestJS ReportSchedule -> UI Report ----
// Backend source of truth: estimation/report-schedule.controller.ts
//   @Controller('estimation/report-schedules') @Get() -> ReportSchedule[]

const REPORT_TYPE_LABELS: Record<string, string> = {
  summary: 'Summary Reports',
  performance: 'Performance Reports',
  quality: 'Quality Reports',
  team: 'Team Reports',
  trend: 'Trend Analysis',
  sales: 'Sales Reports',
  financial: 'Financial Reports',
  customer: 'Customer Reports',
}

function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim()
}

function toCategory(reportType: string | undefined): string {
  if (!reportType) return 'Summary Reports'
  const key = reportType.toLowerCase()
  return REPORT_TYPE_LABELS[key] ?? titleCase(reportType)
}

function formatDate(value?: string): string {
  if (!value) return 'Never'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return 'Never'
  return d.toISOString().split('T')[0]
}

function toReport(schedule: ReportSchedule): Report {
  const reportType = schedule.reportType ?? 'report'
  return {
    id: schedule.id,
    name: titleCase(reportType),
    category: toCategory(reportType),
    description: `${titleCase(schedule.frequency ?? 'scheduled')} ${titleCase(
      reportType
    )} report${
      Array.isArray(schedule.recipients) && (schedule.recipients ?? []).length
        ? ` for ${(schedule.recipients ?? []).length} recipient(s)`
        : ''
    }`,
    frequency: titleCase(schedule.frequency ?? 'Scheduled'),
    lastGenerated: formatDate(schedule.lastRunAt),
    format: (schedule.format ?? 'pdf').toUpperCase(),
    status: schedule.isActive ? 'scheduled' : 'available',
    size: '-',
  }
}

export default function EstimationAnalyticsReportsPage() {
  const router = useRouter()
  const [selectedCategory, setSelectedCategory] = useState<string>('all')

  const [reports, setReports] = useState<Report[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadReports = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const schedules = await estimationReportScheduleService.getSchedules()
      const rows = Array.isArray(schedules) ? schedules : []
      setReports(rows.map(toReport))
    } catch (err) {
      console.error('Failed to load estimation report schedules:', err)
      setError(
        err instanceof Error ? err.message : 'Failed to load report schedules'
      )
      setReports([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadReports()
  }, [loadReports])

  const [notice, setNotice] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [bulkDownloading, setBulkDownloading] = useState(false)

  // Map a report's category/name to one of the built-in export types the
  // backend can render (estimates | win-loss | accuracy).
  const resolveExportType = (report: Report): string => {
    const key = `${report.category} ${report.name}`.toLowerCase()
    if (key.includes('win') || key.includes('loss')) return 'win-loss'
    if (
      key.includes('accuracy') ||
      key.includes('quality') ||
      key.includes('variance')
    )
      return 'accuracy'
    return 'estimates'
  }

  const handleDownloadReport = async (
    reportId: string,
    reportName: string,
    format: ReportExportFormat = 'pdf',
  ) => {
    const report = reports.find((r) => r.id === reportId)
    const type = report ? resolveExportType(report) : 'estimates'
    setNotice(null)
    setError(null)
    setDownloadingId(reportId)
    try {
      await estimationReportExportService.exportReport(type, format)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `Failed to download "${reportName}"`,
      )
    } finally {
      setDownloadingId(null)
    }
  }

  const handleScheduleReport = (reportId: string, reportName: string) => {
    router.push(`/estimation/analytics/reports/schedule/${reportId}`)
  }

  const handleGenerateCustomReport = () => {
    router.push('/estimation/analytics/reports/custom')
  }

  const handleScheduleRecurring = () => {
    router.push('/estimation/analytics/reports/schedule')
  }

  const handleBulkDownload = async () => {
    setNotice(null)
    setError(null)
    setBulkDownloading(true)
    try {
      // A single Excel workbook with one sheet per built-in report type.
      await estimationReportExportService.bulkExport('excel')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to download reports',
      )
    } finally {
      setBulkDownloading(false)
    }
  }

  const handleViewSchedule = (reportId: string) => {
    router.push(`/estimation/analytics/reports/schedule/${reportId}`)
  }

  const filteredReports = selectedCategory === 'all'
    ? reports
    : reports.filter(r => r.category === selectedCategory)

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'available':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'generating':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'scheduled':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'Summary Reports':
        return <FileText className="h-4 w-4 text-blue-600" />
      case 'Performance Reports':
        return <Activity className="h-4 w-4 text-purple-600" />
      case 'Quality Reports':
        return <Target className="h-4 w-4 text-green-600" />
      case 'Team Reports':
        return <Users className="h-4 w-4 text-orange-600" />
      case 'Trend Analysis':
        return <TrendingUp className="h-4 w-4 text-indigo-600" />
      case 'Sales Reports':
        return <BarChart3 className="h-4 w-4 text-red-600" />
      case 'Financial Reports':
        return <DollarSign className="h-4 w-4 text-emerald-600" />
      case 'Customer Reports':
        return <PieChart className="h-4 w-4 text-pink-600" />
      default:
        return <LineChart className="h-4 w-4 text-gray-600" />
    }
  }

  // Derived from real report-schedule records where available; falls back to
  // the standard category set when there are no records yet.
  const derivedCategories = Array.from(
    new Set(reports.map((r) => r.category))
  ).sort()
  const categories =
    derivedCategories.length > 0
      ? derivedCategories
      : [
          'Summary Reports',
          'Performance Reports',
          'Quality Reports',
          'Team Reports',
          'Trend Analysis',
          'Sales Reports',
          'Financial Reports',
          'Customer Reports'
        ]

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={loadReports}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            onClick={handleScheduleRecurring}>
            <Calendar />
            Schedule Report
          </Button>
          <Button
            onClick={handleGenerateCustomReport}>
            <FileText />
            Generate Custom Report
          </Button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
          <div className="flex items-center gap-2 text-red-700">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm">
              Could not load report schedules: {error}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadReports}
            className="text-red-700">
            Retry
          </Button>
        </div>
      )}

      {/* Notice (e.g. features awaiting a backend endpoint) */}
      {notice && (
        <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
          <div className="flex items-center gap-2 text-amber-800">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm">{notice}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setNotice(null)}>
            Dismiss
          </Button>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Available Reports</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{reports.filter(r => r.status === 'available').length}</p>
              <p className="text-xs text-gray-600 mt-1">Ready to download</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Report Categories</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{categories.length}</p>
              <p className="text-xs text-gray-600 mt-1">Different types</p>
            </div>
            <BarChart3 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Schedules</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{reports.filter(r => r.status === 'scheduled').length}</p>
              <p className="text-xs text-gray-600 mt-1">Automated reports</p>
            </div>
            <Activity className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Schedules</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{reports.length}</p>
              <p className="text-xs text-gray-600 mt-1">Configured</p>
            </div>
            <Download className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Category Filters */}
      <div className="mb-2">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              selectedCategory === 'all'
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
            }`}>
            All Reports
          </button>
          {categories.map((category) => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`px-4 py-2 rounded-lg text-sm font-medium ${
                selectedCategory === category
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-6 text-gray-500">
          <Loader2 className="h-5 w-5 animate-spin mb-3" />
          <p className="text-sm">Loading report schedules...</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && filteredReports.length === 0 && (
        <div className="flex flex-col items-center justify-center py-6 text-gray-500 border border-dashed border-gray-300 rounded-lg bg-white">
          <FileText className="h-5 w-5 mb-3 text-gray-400" />
          <p className="text-sm font-medium text-gray-700">No report schedules found</p>
          <p className="text-xs text-gray-500 mt-1">
            {selectedCategory === 'all'
              ? 'Create a scheduled report to see it here.'
              : `No reports in "${selectedCategory}".`}
          </p>
          <Button
            onClick={handleScheduleRecurring}
            className="mt-3">
            <Calendar />
            Schedule Report
          </Button>
        </div>
      )}

      {/* Reports Grid */}
      {!loading && filteredReports.length > 0 && (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {filteredReports.map((report) => (
          <div
            key={report.id}
            className="bg-white rounded-lg border border-gray-200 p-3"
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-3">
                {getCategoryIcon(report.category)}
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{report.name}</h3>
                  <p className="text-xs text-gray-500">{report.category}</p>
                </div>
              </div>
              <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getStatusColor(report.status)}`}>
                {report.status === 'available' && 'Available'}
                {report.status === 'generating' && 'Generating'}
                {report.status === 'scheduled' && 'Scheduled'}
              </span>
            </div>

            <p className="text-sm text-gray-600 mb-2">{report.description}</p>

            <div className="space-y-2 mb-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Frequency:</span>
                <span className="font-medium text-gray-700">{report.frequency}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Last Generated:</span>
                <span className="font-medium text-gray-700">{report.lastGenerated}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Format:</span>
                <span className="font-medium text-gray-700">{report.format}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-gray-500">Size:</span>
                <span className="font-medium text-gray-700">{report.size}</span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {report.status === 'available' && (
                <>
                  <Button
                    onClick={() => handleDownloadReport(report.id, report.name, 'pdf')}
                    disabled={downloadingId === report.id}
                    className="flex-1">
                    {downloadingId === report.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    {downloadingId === report.id ? 'Downloading…' : 'PDF'}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleDownloadReport(report.id, report.name, 'excel')}
                    disabled={downloadingId === report.id}>
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleScheduleReport(report.id, report.name)}>
                    Schedule
                  </Button>
                </>
              )}
              {report.status === 'generating' && (
                <Button variant="outline" className="w-full cursor-not-allowed" disabled>
                  Generating...
                </Button>
              )}
              {report.status === 'scheduled' && (
                <Button
                  variant="outline"
                  onClick={() => handleViewSchedule(report.id)}
                  className="w-full">
                  View Schedule
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      )}

      {/* Quick Actions */}
      <div className="mt-3 bg-white rounded-lg p-3 border border-blue-200">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Quick Actions</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <button
            onClick={handleScheduleRecurring}
            className="px-4 py-3 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 text-left">
            <div className="flex items-center gap-3">
              <Calendar className="h-4 w-4 text-blue-600" />
              <div>
                <p className="text-sm font-medium">Schedule Recurring Report</p>
                <p className="text-xs text-gray-500">Set up automated reports</p>
              </div>
            </div>
          </button>
          <button
            onClick={handleGenerateCustomReport}
            className="px-4 py-3 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 text-left">
            <div className="flex items-center gap-3">
              <FileText className="h-4 w-4 text-purple-600" />
              <div>
                <p className="text-sm font-medium">Create Custom Report</p>
                <p className="text-xs text-gray-500">Build your own report</p>
              </div>
            </div>
          </button>
          <button
            onClick={handleBulkDownload}
            disabled={bulkDownloading}
            className="px-4 py-3 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 text-left disabled:opacity-60">
            <div className="flex items-center gap-3">
              {bulkDownloading ? (
                <Loader2 className="h-4 w-4 text-green-600 animate-spin" />
              ) : (
                <Download className="h-4 w-4 text-green-600" />
              )}
              <div>
                <p className="text-sm font-medium">
                  {bulkDownloading ? 'Downloading…' : 'Bulk Download'}
                </p>
                <p className="text-xs text-gray-500">
                  All reports as one Excel workbook
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  )
}
