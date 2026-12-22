'use client'

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react'
import { CheckCircle, Download, FileSearch, MinusCircle, RefreshCw, X, XCircle } from 'lucide-react'
import {
  AutomationRun,
  procurementAutomationRuleService,
} from '@/services/procurement-automation-rule.service'

const outcomeStyle: Record<AutomationRun['outcome'], { label: string; cls: string; icon: React.ReactNode }> = {
  matched: { label: 'Matched', cls: 'bg-green-100 text-green-700', icon: <CheckCircle className="w-3 h-3" /> },
  no_match: { label: 'No match', cls: 'bg-gray-100 text-gray-700', icon: <MinusCircle className="w-3 h-3" /> },
  skipped: { label: 'Skipped', cls: 'bg-amber-100 text-amber-700', icon: <MinusCircle className="w-3 h-3" /> },
  failed: { label: 'Failed', cls: 'bg-red-100 text-red-700', icon: <XCircle className="w-3 h-3" /> },
}

interface Props {
  rule: { id: string; name: string } | null
  onClose: () => void
  onExport: (data: unknown) => void
}

/** The run log of one procurement automation rule, from procurement_automation_runs. */
export function AutomationRunLog({ rule, onClose, onExport }: Props) {
  const [runs, setRuns] = useState<AutomationRun[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [outcome, setOutcome] = useState<'all' | AutomationRun['outcome']>('all')

  const load = useCallback(async () => {
    if (!rule) return
    setLoading(true)
    setError('')
    try {
      setRuns(await procurementAutomationRuleService.getRuns(rule.id, 200))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the log')
    } finally {
      setLoading(false)
    }
  }, [rule])

  useEffect(() => {
    load()
  }, [load])

  if (!rule) return null

  const shown = runs.filter((r) => outcome === 'all' || r.outcome === outcome)
  const count = (o: AutomationRun['outcome']) => runs.filter((r) => r.outcome === o).length
  const avgMs = runs.length ? Math.round(runs.reduce((s, r) => s + (Number(r.durationMs) || 0), 0) / (runs.length || 1)) : 0

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Run log</h2>
              <p className="text-sm text-gray-600">{rule.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={load} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Refresh">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-3 space-y-3 overflow-y-auto">
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</p>}

          <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
            <Stat label="Runs" value={runs.length} />
            <Stat label="Matched" value={count('matched')} />
            <Stat label="No match" value={count('no_match')} />
            <Stat label="Skipped / failed" value={count('skipped') + count('failed')} />
            <Stat label="Avg duration" value={`${avgMs} ms`} />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as typeof outcome)}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
            >
              <option value="all">All outcomes</option>
              <option value="matched">Matched</option>
              <option value="no_match">No match</option>
              <option value="skipped">Skipped</option>
              <option value="failed">Failed</option>
            </select>
            <button
              onClick={() => onExport({ ruleId: rule.id, ruleName: rule.name, exportedAt: new Date().toISOString(), runs: shown })}
              disabled={!shown.length}
              className="ml-auto flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> Export
            </button>
          </div>

          {!loading && !runs.length ? (
            <p className="text-sm text-gray-500">
              No runs yet. Active rules are evaluated every 30 minutes; use Test on the rule to evaluate it now.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 text-left">
                <tr>
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Run</th>
                  <th className="px-3 py-2">Outcome</th>
                  <th className="px-3 py-2">Details</th>
                  <th className="px-3 py-2">Alerts</th>
                  <th className="px-3 py-2">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((r) => {
                  const s = outcomeStyle[r.outcome] ?? outcomeStyle.no_match
                  return (
                    <tr key={r.id}>
                      <td className="px-3 py-2 whitespace-nowrap">{dateTimeText(r.startedAt)}</td>
                      <td className="px-3 py-2">{r.mode === 'test' ? 'Test' : 'Scheduled'}</td>
                      <td className="px-3 py-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${s.cls}`}>
                          {s.icon}
                          {s.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-gray-700">
                        {r.summary}
                        {r.error && <span className="block text-red-700">{r.error}</span>}
                      </td>
                      <td className="px-3 py-2">{r.notified}</td>
                      <td className="px-3 py-2">{r.durationMs} ms</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="bg-gray-50 rounded-lg p-2">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-lg font-semibold text-gray-900">{value}</div>
    </div>
  )
}
