'use client'

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Play, RotateCcw, CheckCircle, XCircle, AlertTriangle, Clock, Database, Plus, Trash2 } from 'lucide-react'
import { Shell } from '@/components/sales/DialogShell'
import {
  apiError,
  workflowLogicService,
  type BranchRule,
  type TestScenario,
  type TestStatus,
} from '@/services/workflow-logic.service'

export type { TestStatus, TestScenario } from '@/services/workflow-logic.service'
export interface TestStep {
  id: string
  name: string
  status: TestStatus
  output?: unknown
}
export interface TestResult {
  scenarioId: string
  status: TestStatus
  steps: TestStep[]
  errors?: string[]
  warnings?: string[]
}

const statusIcon = (status: TestStatus) => {
  switch (status) {
    case 'success': return <CheckCircle className="h-5 w-5 text-green-600" />
    case 'failed': return <XCircle className="h-5 w-5 text-red-600" />
    case 'warning': return <AlertTriangle className="h-5 w-5 text-yellow-600" />
    default: return <Clock className="h-5 w-5 text-gray-400" />
  }
}
const statusColor: Record<TestStatus, string> = {
  idle: 'bg-gray-100 text-gray-700',
  success: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  warning: 'bg-yellow-100 text-yellow-700',
}

/** Sample data run through branching rules; each scenario says which branch it should take. */
export default function TestingSandbox() {
  const [rules, setRules] = useState<BranchRule[]>([])
  const [scenarios, setScenarios] = useState<TestScenario[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState<string | null>(null)
  const [summary, setSummary] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({ ruleId: '', name: '', description: '', mockData: '{\n  \n}', expectedBranch: 'default' })
  const [formError, setFormError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([workflowLogicService.rules(), workflowLogicService.scenarios()])
      setRules(r)
      setScenarios(s)
      setError(null)
    } catch (e) {
      setError(apiError(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const ruleName = useMemo(() => new Map(rules.map((r) => [r.id, r.name])), [rules])
  const current = scenarios.find((s) => s.id === selected) ?? null

  const replace = (s: TestScenario) => setScenarios((all) => all.map((x) => (x.id === s.id ? s : x)))

  const runOne = async (s: TestScenario) => {
    setRunning(s.id)
    try {
      replace(await workflowLogicService.runScenario(s.id))
      setSelected(s.id)
    } catch (e) {
      setError(apiError(e))
    } finally {
      setRunning(null)
    }
  }

  const runAll = async () => {
    setRunning('all')
    try {
      const r = await workflowLogicService.runAll()
      setScenarios(r.scenarios)
      setSummary(`${r.total} run: ${r.passed} passed, ${r.warnings} with warnings, ${r.failed} failed`)
    } catch (e) {
      setError(apiError(e))
    } finally {
      setRunning(null)
    }
  }

  const remove = async (s: TestScenario) => {
    if (!window.confirm(`Delete scenario ${s.name}?`)) return
    try {
      await workflowLogicService.deleteScenario(s.id)
      if (selected === s.id) setSelected(null)
      await load()
    } catch (e) {
      setError(apiError(e))
    }
  }

  const create = async () => {
    let mockData: Record<string, unknown>
    try {
      mockData = JSON.parse(form.mockData || '{}')
    } catch {
      setFormError('Mock data must be valid JSON')
      return
    }
    try {
      await workflowLogicService.createScenario({
        ruleId: form.ruleId,
        name: form.name,
        description: form.description || undefined,
        mockData,
        expectedBranch: form.expectedBranch,
      })
      setCreating(false)
      await load()
    } catch (e) {
      setFormError(apiError(e))
    }
  }

  const formRule = rules.find((r) => r.id === form.ruleId)
  const ran = scenarios.filter((s) => s.lastStatus !== 'idle').length

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
              <Play className="h-8 w-8 text-green-600" />
              Testing Sandbox
            </h2>
            <p className="text-gray-600 mt-1">Run sample data through branching rules before they go live</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-sm text-gray-600">{ran} of {scenarios.length} tests executed</div>
            <button
              onClick={() => {
                setForm({ ruleId: rules[0]?.id ?? '', name: '', description: '', mockData: '{\n  \n}', expectedBranch: 'default' })
                setFormError(null)
                setCreating(true)
              }}
              disabled={rules.length === 0}
              className="px-4 py-2 border border-green-600 text-green-700 rounded-lg flex items-center gap-2 hover:bg-green-50 disabled:opacity-50"
            >
              <Plus className="h-5 w-5" />
              New Scenario
            </button>
            <button onClick={runAll} disabled={running !== null || scenarios.length === 0} className="px-4 py-2 bg-green-600 text-white rounded-lg flex items-center gap-2 hover:bg-green-700 disabled:opacity-50">
              <RotateCcw className="h-5 w-5" />
              {running === 'all' ? 'Running…' : 'Run All Tests'}
            </button>
          </div>
        </div>
        {summary && <p className="mt-2 text-sm text-gray-700">{summary}</p>}
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        {rules.length === 0 && !error && <p className="mt-2 text-sm text-gray-500">Create a branching rule first; scenarios test a rule.</p>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="space-y-2">
          <h3 className="text-lg font-semibold text-gray-900">Test Scenarios</h3>
          {scenarios.map((s) => (
            <div
              key={s.id}
              onClick={() => setSelected(s.id)}
              className={`bg-white shadow border-2 p-3 cursor-pointer ${selected === s.id ? 'border-green-500' : 'border-gray-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-2">
                  {statusIcon(s.lastStatus)}
                  <div>
                    <h4 className="font-semibold text-gray-900">{s.name}</h4>
                    <p className="text-xs text-gray-500">Rule: {ruleName.get(s.ruleId) ?? '—'} · expects {s.expectedBranch}</p>
                    {s.description && <p className="text-sm text-gray-600">{s.description}</p>}
                  </div>
                </div>
                <span className={`px-2 py-1 rounded text-xs font-medium ${statusColor[s.lastStatus]}`}>{(s.lastStatus ?? '').toUpperCase()}</span>
              </div>
              <pre className="mt-2 bg-gray-50 border rounded p-2 text-xs overflow-x-auto flex items-start gap-1">
                <Database className="h-3 w-3 mt-0.5 shrink-0 text-gray-400" />
                {JSON.stringify(s.mockData)}
              </pre>
              <div className="flex items-center justify-between mt-2 text-xs text-gray-500">
                <span>{s.lastRunAt ? `Last run ${dateTimeText(s.lastRunAt)}` : 'Never run'}</span>
                <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => runOne(s)} disabled={running !== null} className="px-3 py-1 bg-green-600 text-white rounded text-xs disabled:opacity-50">
                    {running === s.id ? 'Running…' : 'Run'}
                  </button>
                  <button onClick={() => remove(s)} className="px-2 py-1 text-red-600 hover:bg-red-50 rounded" title="Delete scenario">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
          {scenarios.length === 0 && <div className="bg-white shadow p-4 text-sm text-gray-500">No scenarios yet.</div>}
        </div>

        <div className="space-y-2">
          <h3 className="text-lg font-semibold text-gray-900">Result</h3>
          {!current?.lastResult ? (
            <div className="bg-white shadow p-4 text-sm text-gray-500">Run a scenario to see how the rule evaluated it.</div>
          ) : (
            <div className="bg-white shadow p-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                {statusIcon(current.lastStatus)}
                <span className="font-semibold">{current.name}</span>
                <span className="text-gray-500">· {current.lastResult.durationMs} ms</span>
              </div>
              <p>
                Took <strong>{current.lastResult.outcome}</strong>, expected <strong>{current.lastResult.expected}</strong>
                {(current.lastResult.actions ?? []).length ? ` → ${(current.lastResult.actions ?? []).join(', ')}` : ''}
              </p>
              {(current.lastResult.errors ?? []).map((m) => <p key={m} className="text-red-600">{m}</p>)}
              {(current.lastResult.warnings ?? []).map((m) => <p key={m} className="text-yellow-700">{m}</p>)}
              <div className="border rounded max-h-80 overflow-y-auto">
                {(current.lastResult.trace ?? []).map((t, i) => (
                  <div key={i} className={`flex justify-between px-2 py-1 text-xs border-b ${t.result ? 'bg-green-50' : 'bg-red-50'}`}>
                    <span>{t.branch}: {t.field} {(t.operator ?? '').replace(/_/g, ' ')} {JSON.stringify(t.expected)}</span>
                    <span>{t.missing ? 'missing' : JSON.stringify(t.actual)} → {String(t.result)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {creating && (
        <Shell title="New test scenario" onClose={() => setCreating(false)} onSubmit={create} submitLabel="Create scenario" busy={false} error={formError} wide>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
            <label>
              <span className="block text-gray-700 mb-1">Rule *</span>
              <select value={form.ruleId} onChange={(e) => setForm({ ...form, ruleId: e.target.value, expectedBranch: 'default' })} className="w-full rounded border border-gray-300 px-2 py-1">
                {rules.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <label>
              <span className="block text-gray-700 mb-1">Expected outcome *</span>
              <select value={form.expectedBranch} onChange={(e) => setForm({ ...form, expectedBranch: e.target.value })} className="w-full rounded border border-gray-300 px-2 py-1">
                <option value="default">default</option>
                {(formRule?.branches ?? []).map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
              </select>
            </label>
            <label>
              <span className="block text-gray-700 mb-1">Name *</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full rounded border border-gray-300 px-2 py-1" />
            </label>
            <label>
              <span className="block text-gray-700 mb-1">Description</span>
              <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full rounded border border-gray-300 px-2 py-1" />
            </label>
            <label className="md:col-span-2">
              <span className="block text-gray-700 mb-1">Mock data (JSON) *</span>
              <textarea value={form.mockData} onChange={(e) => setForm({ ...form, mockData: e.target.value })} rows={6} className="w-full font-mono text-xs rounded border border-gray-300 p-2" />
            </label>
          </div>
        </Shell>
      )}
    </div>
  )
}
