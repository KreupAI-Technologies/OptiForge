'use client'
import { DataGrid } from '@/components/data-grid';
import { dateTimeText } from '@/lib/date-text';
import { useEffect, useMemo, useState } from 'react'
import { Calendar, Download, Mail, Clock } from 'lucide-react'
import {
  fetchReportSchedulesByCompany,
  type ReportSchedule,
} from '@/services/reports-management.service'

export default function ExportScheduling() {
  const [schedules, setSchedules] = useState<ReportSchedule[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    ;(async () => {
      setIsLoading(true)
      setError(null)
      try {
        const rows = await fetchReportSchedulesByCompany()
        if (active) setSchedules(rows)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load schedules')
          setSchedules([])
        }
      } finally {
        if (active) setIsLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const stats = useMemo(() => {
    const scheduledCount = schedules.length
    const emailRecipients = schedules.reduce(
      (sum, s) => sum + (Array.isArray(s.recipients) ? (s.recipients ?? []).length : 0),
      0,
    )
    // Most common frequency across active schedules.
    const freqCounts = schedules.reduce<Record<string, number>>((acc, s) => {
      const f = s.frequency || 'unknown'
      acc[f] = (acc[f] || 0) + 1
      return acc
    }, {})
    const mostCommon =
      Object.entries(freqCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'
    const mostCommonLabel = mostCommon === '—'
      ? '—'
      : mostCommon.charAt(0).toUpperCase() + mostCommon.slice(1)
    return { scheduledCount, emailRecipients, mostCommonLabel }
  }, [schedules])

  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
          Export Scheduling
        </h2>
        <p className="text-gray-600 mt-1">Automated report distribution via email and file exports</p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Calendar className="h-5 w-5 text-green-600 mb-3" />
          <div className="text-xl font-semibold text-gray-900 mb-1">
            {isLoading ? '…' : stats.scheduledCount}
          </div>
          <div className="text-sm text-gray-600">Scheduled Reports</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Download className="h-5 w-5 text-blue-600 mb-3" />
          <div className="text-xl font-semibold text-blue-600 mb-1">
            {isLoading
              ? '…'
              : schedules.reduce((sum, s) => sum + (s.successCount || 0), 0)}
          </div>
          <div className="text-sm text-gray-600">Successful Runs</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Mail className="h-5 w-5 text-purple-600 mb-3" />
          <div className="text-xl font-semibold text-purple-600 mb-1">
            {isLoading ? '…' : stats.emailRecipients}
          </div>
          <div className="text-sm text-gray-600">Email Recipients</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <Clock className="h-5 w-5 text-orange-600 mb-3" />
          <div className="text-xl font-semibold text-orange-600 mb-1">
            {isLoading ? '…' : stats.mostCommonLabel}
          </div>
          <div className="text-sm text-gray-600">Most Common</div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Active Schedules</h3>
        {isLoading ? (
          <div className="py-6 text-center text-gray-500">Loading schedules…</div>
        ) : schedules.length === 0 ? (
          <div className="py-6 text-center text-gray-500">
            No report schedules configured yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Schedule</th>
                  <th>Frequency</th>
                  <th>Format</th>
                  <th>Status</th>
                  <th>Next Run</th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium text-gray-900">{s.scheduleName}</td>
                    <td className="text-gray-600 capitalize">{s.frequency}</td>
                    <td className="text-gray-600">{s.outputFormat}</td>
                    <td className="text-gray-600 capitalize">{s.status}</td>
                    <td className="text-gray-600">
                      {s.nextRunAt ? dateTimeText(s.nextRunAt) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    </div>
  );
}
