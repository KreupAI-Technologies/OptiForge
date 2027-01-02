'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { User, Search, Download } from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { neutralizeCsvFormulas } from '@/lib/csv';
import { rowMatches } from '@/lib/row-search';
import { codeText, readable } from '@/lib/readable';

interface AuditLog {
  id: string
  timestamp: string
  user: string
  action: string
  module: string
  record: string
  oldValue: string
  newValue: string
  ipAddress: string
}

/** Recorded changes as words: "Status: draft to approved; Amount: 1200". */
function changesText(changes: unknown): string {
  let c: any = changes
  if (typeof c === 'string') {
    try { c = JSON.parse(c) } catch { return c }
  }
  if (c === null || typeof c !== 'object') return String(c ?? '')
  const value = (v: unknown): string =>
    v === null || v === undefined || v === '' ? 'empty' : typeof v === 'object' ? changesText(v) : readable(v, 'another record')
  return Object.entries(c)
    .map(([key, v]: [string, any]) =>
      v && typeof v === 'object' && ('from' in v || 'to' in v)
        ? `${codeText(key)}: ${value(v.from)} to ${value(v.to)}`
        : `${codeText(key)}: ${value(v)}`)
    .join('; ')
}

export default function AuditTrailPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [action, setAction] = useState('')
  const [module, setModule] = useState('')
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadLogs = async () => {
      try {
        setLoading(true)
        setError(null)
        const data = await FinanceService.getAuditTrail()
        const mapped: AuditLog[] = (data || []).map((a: any) => {
          let changesStr = ''
          if (a.changes != null) {
            changesStr = changesText(a.changes)
          }
          return {
            id: String(a.id),
            timestamp: a.createdAt ?? '',
            user: a.performedBy ?? '-',
            action: String(a.action ?? '').toUpperCase(),
            module: a.entityType ?? '-',
            record: a.entityId ?? '-',
            oldValue: a.description ?? '-',
            newValue: changesStr || '-',
            ipAddress: a.ipAddress ?? '-',
          }
        })
        setLogs(mapped)
      } catch (e: any) {
        setError(e?.message ?? 'Failed to load audit trail')
        setLogs([])
      } finally {
        setLoading(false)
      }
    }
    loadLogs()
  }, [])

  const shown = logs.filter(
    (l) => rowMatches(l, searchTerm) && (!action || l.action === action) && (!module || l.module === module),
  )

  // Export the logs shown to CSV.
  const handleExport = () => {
    const headers = ['Timestamp', 'User', 'Action', 'Module', 'Record', 'Old Value', 'New Value', 'IP Address']
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`
    const rows = shown.map((l) =>
      [l.timestamp, l.user, l.action, l.module, l.record, l.oldValue, l.newValue, l.ipAddress]
        .map(escape)
        .join(',')
    )
    const csv = [headers.map(escape).join(','), ...rows].join('\n')
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `Audit_Trail_${new Date().toISOString().split('T')[0]}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  }

  const getActionColor = (action: string) => {
    switch (action) {
      case 'CREATE': return 'bg-green-100 text-green-700'
      case 'UPDATE': return 'bg-blue-100 text-blue-700'
      case 'DELETE': return 'bg-red-100 text-red-700'
      case 'APPROVE': return 'bg-purple-100 text-purple-700'
      default: return 'bg-gray-100 text-gray-700'
    }
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Audit Trail</h1>
            <p className="text-gray-600 mt-1">Complete transaction and change history</p>
          </div>
          <Button
            variant="outline"
            onClick={handleExport}
            disabled={shown.length === 0}
          >
            <Download />
            Export Logs
          </Button>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search audit logs..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <select value={action} onChange={(e) => setAction(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
              <option value="">All Actions</option>
              {[...new Set(logs.map((l) => l.action))].sort().map((a) => <option key={a}>{a}</option>)}
            </select>
            <select value={module} onChange={(e) => setModule(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
              <option value="">All Modules</option>
              {[...new Set(logs.map((l) => l.module))].sort().map((m) => <option key={m}>{m}</option>)}
            </select>
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>User</th>
                <th>Action</th>
                <th>Module</th>
                <th>Record</th>
                <th>Changes</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={6} className="text-gray-500 text-center">Loading audit logs…</td></tr>
              )}
              {error && (
                <tr><td colSpan={6} className="text-red-600 text-center">{error}</td></tr>
              )}
              {!loading && !error && shown.length === 0 && (
                <tr><td colSpan={6} className="text-gray-500 text-center">No audit logs found.</td></tr>
              )}
              {shown.map((log) => (
                <tr key={log.id}>
                  <td className="text-gray-900">{readable(log.timestamp)}</td>
                  <td>
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-gray-400" />
                      <span className="text-gray-900">{log.user}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getActionColor(log.action)}`}>
                      {log.action}
                    </span>
                  </td>
                  <td className="text-gray-900">{log.module}</td>
                  <td className="font-mono text-gray-900">{log.record}</td>
                  <td>
                    <div className="text-xs">
                      {log.oldValue !== '-' && (
                        <div className="text-red-600">Old: {log.oldValue}</div>
                      )}
                      {log.newValue !== '-' && (
                        <div className="text-green-600">New: {log.newValue}</div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  )
}
