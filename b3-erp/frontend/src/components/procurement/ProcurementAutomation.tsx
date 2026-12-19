'use client'

import React, { useCallback, useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle,
  Cpu,
  Edit,
  FileSearch,
  Pause,
  Play,
  Plus,
  Timer,
  X,
  XCircle,
  Zap,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { procurementPagesService } from '@/services/procurement-pages.service'
import {
  procurementAutomationRuleService,
  type AutomationRun,
  type AutomationRunStats,
  type ProcurementAutomationRule,
} from '@/services/procurement-automation-rule.service'
import { AutomationSettingsPanel } from './AutomationSettingsPanel'
import { AutomationRunLog } from './AutomationRunLog'

interface Summary {
  activeRules: number
  totalRules: number
  runs30d: number
  matched30d: number
  failed30d: number
  alertsSent30d: number
}

interface RunMonth {
  month: string
  matched: number
  noMatch: number
  skipped: number
  failed: number
}

interface StageTime {
  stage: string
  from: string
  to: string
  currentDays: number | null
  currentSamples: number
  previousDays: number | null
  previousSamples: number
}

/** Triggers the scheduled evaluator understands (see procurement-automation-evaluator.service.ts). */
const TRIGGERS: Record<string, { label: string; field: 'amount' | 'count'; help: string }> = {
  po_value_threshold: {
    label: 'Open PO value above',
    field: 'amount',
    help: 'Alerts when the total value of submitted, approved, in-progress and partly received POs exceeds this amount.',
  },
  open_po_count: {
    label: 'Open PO count reaches',
    field: 'count',
    help: 'Alerts when the number of open POs reaches this count.',
  },
}

type Rule = ProcurementAutomationRule & { stats?: AutomationRunStats }

interface RuleForm {
  name: string
  description: string
  trigger: string
  threshold: string
  recipients: string
}

const toForm = (r?: Rule): RuleForm => {
  const c = (r?.conditions ?? {}) as Record<string, unknown>
  const a = (r?.actions ?? {}) as Record<string, unknown>
  const trigger = r?.trigger && TRIGGERS[r.trigger] ? r.trigger : r?.trigger === 'threshold_breach' ? 'po_value_threshold' : 'po_value_threshold'
  const rec = a.recipients ?? a.emails ?? a.to ?? ''
  return {
    name: r?.name ?? '',
    description: r?.description ?? '',
    trigger,
    threshold: String(c.amount ?? c.threshold ?? c.count ?? c.min ?? ''),
    recipients: Array.isArray(rec) ? rec.join(', ') : String(rec),
  }
}

export default function ProcurementAutomation() {
  const [tab, setTab] = useState<'overview' | 'rules' | 'configuration'>('overview')
  const [rules, setRules] = useState<Rule[]>([])
  const [summary, setSummary] = useState<Summary | null>(null)
  const [trend, setTrend] = useState<RunMonth[]>([])
  const [stages, setStages] = useState<StageTime[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [logRule, setLogRule] = useState<Rule | null>(null)
  const [testResult, setTestResult] = useState<{ rule: string; run: AutomationRun } | null>(null)
  const [editing, setEditing] = useState<{ rule?: Rule; form: RuleForm } | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const [list, stats, insights] = await Promise.all([
        procurementAutomationRuleService.getRules(),
        procurementAutomationRuleService.getRunStats(7).catch(() => [] as AutomationRunStats[]),
        procurementPagesService.getAutomationInsights().catch(() => null),
      ])
      const byRule = new Map(stats.map((s) => [s.ruleId, s]))
      setRules(list.map((r) => ({ ...r, stats: byRule.get(String(r.id)) })))
      setSummary(insights?.summary ?? null)
      setTrend(Array.isArray(insights?.runTrend) ? insights.runTrend : [])
      setStages(Array.isArray(insights?.cycleTimes) ? insights.cycleTimes : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load automation rules')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const act = async (fn: () => Promise<unknown>, failure: string) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : failure)
    } finally {
      setBusy(false)
    }
  }

  const saveRule = async () => {
    if (!editing) return
    const f = editing.form
    const n = Number(f.threshold)
    if (!f.name.trim()) return setError('Give the rule a name.')
    if (!Number.isFinite(n) || n <= 0) return setError('Enter a threshold above zero.')
    const recipients = f.recipients.split(',').map((x) => x.trim()).filter(Boolean)
    if (!recipients.length) return setError('Add at least one email address to alert.')
    const payload = {
      name: f.name.trim(),
      description: f.description.trim() || undefined,
      trigger: f.trigger,
      conditions: { [TRIGGERS[f.trigger].field]: n },
      actions: { ...((editing.rule?.actions as object) ?? {}), recipients },
    }
    await act(
      () =>
        editing.rule
          ? procurementAutomationRuleService.updateRule(editing.rule.id, payload)
          : procurementAutomationRuleService.createRule({ ...payload, isActive: true }),
      'Failed to save the rule',
    )
    setEditing(null)
  }

  const testRule = async (rule: Rule) => {
    setBusy(true)
    setError(null)
    try {
      setTestResult({ rule: rule.name, run: await procurementAutomationRuleService.testRule(rule.id) })
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to test ${rule.name}`)
    } finally {
      setBusy(false)
    }
  }

  const exportRuns = (data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `automation-runs-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const metrics = [
    { label: 'Active rules', value: summary ? `${summary.activeRules} of ${summary.totalRules}` : '—', icon: <Zap className="w-5 h-5 text-rose-600" /> },
    { label: 'Evaluations (30 days)', value: summary?.runs30d ?? '—', icon: <Activity className="w-5 h-5 text-blue-600" /> },
    { label: 'Matches (30 days)', value: summary?.matched30d ?? '—', icon: <CheckCircle className="w-5 h-5 text-green-600" /> },
    { label: 'Alerts sent (30 days)', value: summary?.alertsSent30d ?? '—', icon: <Bell className="w-5 h-5 text-amber-600" /> },
    { label: 'Failures (30 days)', value: summary?.failed30d ?? '—', icon: <XCircle className="w-5 h-5 text-red-600" /> },
  ]

  return (
    <div className="w-full px-3 py-2 space-y-3">
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Cpu className="w-7 h-7 text-blue-600" />
              Procurement Automation
            </h1>
            <p className="text-gray-600 text-sm mt-1">
              Alert rules on open purchase orders, evaluated every 30 minutes, and how long orders take at each stage.
            </p>
          </div>
          <button
            onClick={() => setEditing({ form: toForm() })}
            disabled={busy}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            New rule
          </button>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {metrics.map((m) => (
            <div key={m.label} className="bg-gray-50 border border-gray-200 p-3 rounded-lg">
              <div className="flex items-center justify-between mb-1">
                <span className="text-gray-600 text-sm">{m.label}</span>
                {m.icon}
              </div>
              <div className="text-2xl font-bold text-gray-900">{m.value}</div>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="flex gap-1 p-1 bg-gray-100 rounded-t-xl">
          {(['overview', 'rules', 'configuration'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-2 rounded-lg font-medium capitalize ${tab === t ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="p-3">
          {tab === 'overview' && (
            <div className="space-y-3">
              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">Rule evaluations by month</h3>
                {trend.some((m) => m.matched + m.noMatch + m.skipped + m.failed > 0) ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="month" stroke="#6B7280" />
                      <YAxis stroke="#6B7280" allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="matched" stackId="r" fill="#10B981" name="Matched" />
                      <Bar dataKey="noMatch" stackId="r" fill="#9CA3AF" name="No match" />
                      <Bar dataKey="skipped" stackId="r" fill="#F59E0B" name="Skipped" />
                      <Bar dataKey="failed" stackId="r" fill="#EF4444" name="Failed" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-sm text-gray-500">No scheduled evaluations yet. Active rules run every 30 minutes.</p>
                )}
              </div>

              <div className="bg-gray-50 p-3 rounded-lg">
                <h3 className="text-lg font-semibold text-gray-900 mb-1">Purchase order stage times</h3>
                <p className="text-xs text-gray-500 mb-2">Average days for stages that finished in the last 90 days, against the 90 days before.</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {stages.map((s) => {
                    const delta =
                      s.currentDays !== null && s.previousDays !== null && s.previousDays > 0
                        ? Math.round(((s.currentDays - s.previousDays) / s.previousDays) * 100)
                        : null
                    return (
                      <div key={s.stage} className="bg-white border border-gray-200 rounded-lg p-3">
                        <div className="flex items-center gap-2 text-gray-900 font-medium">
                          <Timer className="w-4 h-4 text-blue-600" />
                          {s.stage}
                        </div>
                        <p className="text-xs text-gray-500">
                          {s.from} to {s.to}
                        </p>
                        <div className="text-2xl font-bold text-gray-900 mt-2">
                          {s.currentDays === null ? '—' : `${s.currentDays} d`}
                        </div>
                        <p className="text-xs text-gray-600">
                          {s.currentSamples} orders; before: {s.previousDays === null ? '—' : `${s.previousDays} d`} ({s.previousSamples})
                        </p>
                        {delta !== null && (
                          <p className={`text-xs font-medium mt-1 ${delta <= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {delta <= 0 ? `${-delta}% faster` : `${delta}% slower`}
                          </p>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-2">
              {testResult && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 flex items-start justify-between gap-2">
                  <span>
                    Test of {testResult.rule}: <strong>{testResult.run.outcome.replace('_', ' ')}</strong>
                    {testResult.run.summary ? `. ${testResult.run.summary}` : ''}
                    {testResult.run.error ? ` Error: ${testResult.run.error}` : ''}
                  </span>
                  <button onClick={() => setTestResult(null)} aria-label="Dismiss">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              {!rules.length && !busy && (
                <p className="text-sm text-gray-500 p-3">No rules yet. Use New rule to alert someone when open purchase orders pass a limit.</p>
              )}
              {rules.map((rule) => {
                const known = TRIGGERS[rule.trigger] ?? (rule.trigger === 'threshold_breach' ? TRIGGERS.po_value_threshold : undefined)
                const f = toForm(rule)
                return (
                  <div key={rule.id} className="border border-gray-200 rounded-lg p-3 flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="font-semibold text-gray-900">{rule.name}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-xs ${rule.isActive ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                          {rule.isActive ? 'active' : 'paused'}
                        </span>
                      </div>
                      <p className="text-sm text-gray-600 mt-1">
                        {known ? `${known.label} ${f.threshold || '?'}` : `Trigger "${rule.trigger}" is not evaluated; edit the rule to pick a supported one.`}
                        {f.recipients ? `, alert ${f.recipients}` : ', no one to alert'}
                      </p>
                      {!known && (
                        <p className="text-xs text-amber-700 flex items-center gap-1 mt-1">
                          <AlertTriangle className="w-3 h-3" /> Skipped on every run
                        </p>
                      )}
                      <div className="grid grid-cols-4 gap-2 mt-2 text-sm">
                        <div>
                          <div className="text-xs text-gray-500">Evaluations (7d)</div>
                          {rule.stats?.runs ?? 0}
                        </div>
                        <div>
                          <div className="text-xs text-gray-500">Matches (7d)</div>
                          <span className="text-green-600">{rule.stats?.matched ?? 0}</span>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500">Failures (7d)</div>
                          <span className={rule.stats?.failed ? 'text-red-600' : ''}>{rule.stats?.failed ?? 0}</span>
                        </div>
                        <div>
                          <div className="text-xs text-gray-500">Last run</div>
                          {rule.stats?.lastRunAt ? new Date(rule.stats.lastRunAt).toLocaleString() : 'never'}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <IconButton title="Edit" disabled={busy} onClick={() => setEditing({ rule, form: f })}>
                        <Edit className="w-4 h-4 text-gray-600" />
                      </IconButton>
                      <IconButton
                        title={rule.isActive ? 'Pause' : 'Activate'}
                        disabled={busy}
                        onClick={() => act(() => procurementAutomationRuleService.toggleRule(rule.id), `Failed to toggle ${rule.name}`)}
                      >
                        {rule.isActive ? <Pause className="w-4 h-4 text-yellow-600" /> : <Play className="w-4 h-4 text-green-600" />}
                      </IconButton>
                      <IconButton title="Test now (no alerts sent)" disabled={busy} onClick={() => testRule(rule)}>
                        <Activity className="w-4 h-4 text-blue-600" />
                      </IconButton>
                      <IconButton title="Run log" onClick={() => setLogRule(rule)}>
                        <FileSearch className="w-4 h-4 text-gray-600" />
                      </IconButton>
                      <IconButton
                        title="Delete"
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Delete automation rule "${rule.name}" and its run log?`)) {
                            act(() => procurementAutomationRuleService.deleteRule(rule.id), `Failed to delete ${rule.name}`)
                          }
                        }}
                      >
                        <XCircle className="w-4 h-4 text-red-600" />
                      </IconButton>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {tab === 'configuration' && <AutomationSettingsPanel />}
        </div>
      </div>

      <AutomationRunLog rule={logRule} onClose={() => setLogRule(null)} onExport={exportRuns} />

      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-xl w-full max-w-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{editing.rule ? 'Edit rule' : 'New rule'}</h2>
              <button onClick={() => setEditing(null)} aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <Field label="Name">
              <input
                value={editing.form.name}
                onChange={(e) => setEditing({ ...editing, form: { ...editing.form, name: e.target.value } })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </Field>
            <Field label="When">
              <select
                value={editing.form.trigger}
                onChange={(e) => setEditing({ ...editing, form: { ...editing.form, trigger: e.target.value } })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                {Object.entries(TRIGGERS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">{TRIGGERS[editing.form.trigger]?.help}</p>
            </Field>
            <Field label={TRIGGERS[editing.form.trigger]?.field === 'count' ? 'Number of open POs' : 'Total value'}>
              <input
                type="number"
                min={0}
                value={editing.form.threshold}
                onChange={(e) => setEditing({ ...editing, form: { ...editing.form, threshold: e.target.value } })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </Field>
            <Field label="Alert these emails (comma separated)">
              <input
                value={editing.form.recipients}
                onChange={(e) => setEditing({ ...editing, form: { ...editing.form, recipients: e.target.value } })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                placeholder="buyer@example.com, cfo@example.com"
              />
            </Field>
            <Field label="Description (optional)">
              <textarea
                value={editing.form.description}
                onChange={(e) => setEditing({ ...editing, form: { ...editing.form, description: e.target.value } })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                rows={2}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditing(null)} className="px-4 py-2 border border-gray-300 rounded-lg">
                Cancel
              </button>
              <button onClick={saveRule} disabled={busy} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function IconButton({ title, onClick, disabled, children }: { title: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {children}
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block font-medium text-gray-700 mb-1">{label}</span>
      {children}
    </label>
  )
}
