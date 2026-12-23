'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-3 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <FileSearch className="w-4 h-4 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">Run log</h2>
              <p className="text-sm text-gray-600">{rule.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
              <X />
            </Button>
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
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All outcomes</option>
              <option value="matched">Matched</option>
              <option value="no_match">No match</option>
              <option value="skipped">Skipped</option>
              <option value="failed">Failed</option>
            </select>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onExport({ ruleId: rule.id, ruleName: rule.name, exportedAt: new Date().toISOString(), runs: shown })}
              disabled={!shown.length}
              className="ml-auto"
            >
              <Download /> Export
            </Button>
          </div>

          {!loading && !runs.length ? (
            <p className="text-sm text-gray-500">
              No runs yet. Active rules are evaluated every 30 minutes; use Test on the rule to evaluate it now.
            </p>
          ) : (
            <DataGrid>
              <thead className="text-gray-500">
                <tr>
                  <th>When</th>
                  <th>Run</th>
                  <th>Outcome</th>
                  <th>Details</th>
                  <th>Alerts</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const s = outcomeStyle[r.outcome] ?? outcomeStyle.no_match
                  return (
                    <tr key={r.id}>
                      <td>{dateTimeText(r.startedAt)}</td>
                      <td>{r.mode === 'test' ? 'Test' : 'Scheduled'}</td>
                      <td>
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs ${s.cls}`}>
                          {s.icon}
                          {s.label}
                        </span>
                      </td>
                      <td className="text-gray-700">
                        {r.summary}
                        {r.error && <span className="block text-red-700">{r.error}</span>}
                      </td>
                      <td>{r.notified}</td>
                      <td>{r.durationMs} ms</td>
                    </tr>
                  )
                })}
              </tbody>
            </DataGrid>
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
      <div className="text-base font-semibold text-gray-900">{value}</div>
    </div>
  )
}
