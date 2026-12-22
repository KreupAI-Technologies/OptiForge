'use client'

import { dateTimeText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, RefreshCw, CheckCircle, Plus, Pencil, Bell, ShieldAlert } from 'lucide-react'
import { Shell } from '@/components/sales/DialogShell'
import {
  apiError,
  workflowLogicService,
  type ErrorPolicy,
  type ErrorSeverity,
  type Failure,
  type RecoveryAction,
} from '@/services/workflow-logic.service'

export type { ErrorSeverity, RecoveryAction, ErrorPolicy, Failure } from '@/services/workflow-logic.service'

const SEVERITIES: ErrorSeverity[] = ['critical', 'high', 'medium', 'low']
const ACTIONS: RecoveryAction[] = ['retry', 'skip', 'fallback', 'notify', 'manual']
const severityColor: Record<ErrorSeverity, string> = {
  critical: 'bg-red-100 text-red-700 border-red-300',
  high: 'bg-orange-100 text-orange-700 border-orange-300',
  medium: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  low: 'bg-blue-100 text-blue-700 border-blue-300',
}

type PolicyForm = {
  name: string
  description: string
  errorPattern: string
  severity: ErrorSeverity
  maxRetries: number
  retryDelayMs: number
  recoveryActions: RecoveryAction[]
  fallbackWorkflow: string
  notificationChannels: string
  enabled: boolean
}
const emptyForm: PolicyForm = {
  name: '', description: '', errorPattern: '', severity: 'medium', maxRetries: 3, retryDelayMs: 5000,
  recoveryActions: ['retry'], fallbackWorkflow: '', notificationChannels: '', enabled: true,
}

/** Recovery policies matched against failed workflow steps, and the failures waiting on them. */
export default function ErrorHandling() {
  const [policies, setPolicies] = useState<ErrorPolicy[]>([])
  const [failures, setFailures] = useState<Failure[]>([])
  const [tab, setTab] = useState<'failures' | 'policies'>('failures')
  const [showResolved, setShowResolved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [editing, setEditing] = useState<ErrorPolicy | 'new' | null>(null)
  const [form, setForm] = useState<PolicyForm>(emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [resolving, setResolving] = useState<Failure | null>(null)
  const [resolution, setResolution] = useState('')

  const load = useCallback(async () => {
    try {
      const [p, f] = await Promise.all([workflowLogicService.policies(), workflowLogicService.failures()])
      setPolicies(p)
      setFailures(f)
      setError(null)
    } catch (e) {
      setError(apiError(e))
    }
  }, [])
  useEffect(() => { load() }, [load])

  const openPolicy = (p: ErrorPolicy | 'new') => {
    setFormError(null)
    setEditing(p)
    setForm(p === 'new' ? emptyForm : {
      name: p.name, description: p.description ?? '', errorPattern: p.errorPattern, severity: p.severity,
      maxRetries: p.maxRetries, retryDelayMs: p.retryDelayMs, recoveryActions: p.recoveryActions,
      fallbackWorkflow: p.fallbackWorkflow ?? '', notificationChannels: (p.notificationChannels ?? []).join(', '), enabled: p.enabled,
    })
  }

  const savePolicy = async () => {
    if (!form.name.trim() || !form.errorPattern.trim()) return setFormError('Name and error pattern are required')
    if ((form.recoveryActions ?? []).length === 0) return setFormError('Choose at least one recovery action')
    setBusy('policy')
    const body = {
      name: (form.name ?? '').trim(),
      description: (form.description ?? '').trim() || undefined,
      errorPattern: (form.errorPattern ?? '').trim(),
      severity: form.severity,
      maxRetries: Number(form.maxRetries),
      retryDelayMs: Number(form.retryDelayMs),
      recoveryActions: form.recoveryActions,
      fallbackWorkflow: (form.fallbackWorkflow ?? '').trim() || undefined,
      notificationChannels: (form.notificationChannels ?? '').split(',').map((s) => s.trim()).filter(Boolean),
      enabled: form.enabled,
    }
    try {
      if (editing === 'new') await workflowLogicService.createPolicy(body)
      else if (editing) await workflowLogicService.updatePolicy(editing.id, body)
      setEditing(null)
      await load()
    } catch (e) {
      setFormError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  const toggle = async (p: ErrorPolicy) => {
    setBusy(p.id)
    try {
      await workflowLogicService.updatePolicy(p.id, { enabled: !p.enabled })
      await load()
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  const retry = async (f: Failure) => {
    setBusy(f.id)
    try {
      await workflowLogicService.retry(f.id)
      setNotice(`${f.instanceNumber}: resumed at ${f.stepName || 'the failed step'} for another attempt`)
      await load()
    } catch (e) {
      setError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  const resolve = async () => {
    if (!resolving) return
    if (!resolution.trim()) return setFormError('Describe how it was resolved')
    setBusy('resolve')
    try {
      await workflowLogicService.resolve(resolving.id, resolution.trim())
      setResolving(null)
      await load()
    } catch (e) {
      setFormError(apiError(e))
    } finally {
      setBusy(null)
    }
  }

  const open = failures.filter((f) => !f.resolved)
  const shown = showResolved ? failures : open
  const stat = (label: string, value: number, cls: string) => (
    <div className="bg-white border rounded-lg p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${cls}`}>{value}</p>
    </div>
  )

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2"><ShieldAlert className="h-5 w-5 text-red-600" />Error Handling</h2>
          <p className="text-sm text-gray-500">Failed workflow steps and the recovery policies that match them</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 border rounded-lg text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button onClick={() => openPolicy('new')} className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm flex items-center gap-1"><Plus className="h-4 w-4" />New Policy</button>
        </div>
      </div>
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>}
      {notice && <div className="p-3 bg-green-50 border border-green-200 rounded text-sm text-green-700">{notice}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {stat('Open failures', open.length, 'text-red-600')}
        {stat('Critical open', open.filter((f) => f.severity === 'critical').length, 'text-red-700')}
        {stat('Retryable', open.filter((f) => f.canRetry).length, 'text-blue-600')}
        {stat('Enabled policies', policies.filter((p) => p.enabled).length, 'text-green-600')}
      </div>

      <div className="flex gap-2 border-b">
        {(['failures', 'policies'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-3 py-2 text-sm border-b-2 ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600'}`}>
            {t === 'failures' ? `Failures (${open.length})` : `Policies (${policies.length})`}
          </button>
        ))}
      </div>

      {tab === 'failures' && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />Show resolved
          </label>
          {shown.length === 0 && <p className="text-sm text-gray-500 p-6 text-center bg-white border rounded-lg">No failed workflow steps.</p>}
          {shown.map((f) => (
            <div key={f.id} className={`bg-white border rounded-lg p-3 ${f.resolved ? 'opacity-70' : ''}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <AlertTriangle className="h-4 w-4 text-red-600" />
                    <span className="font-semibold text-gray-900">{f.workflowName}</span>
                    <span className="text-xs text-gray-500">{f.instanceNumber} · {f.stepName}</span>
                    <span className={`px-2 py-0.5 text-xs rounded border ${severityColor[f.severity]}`}>{f.severity}</span>
                    <span className="px-2 py-0.5 text-xs rounded bg-gray-100 text-gray-700">{f.status}</span>
                  </div>
                  <p className="text-sm text-red-700 mt-1 break-words">{f.errorMessage}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {dateTimeText(f.failedAt)} · retries {f.retryCount} · policy {f.policyName ?? 'none matched'}
                  </p>
                  {f.resolution && <p className="text-xs text-green-700 mt-1">Resolved: {f.resolution}</p>}
                </div>
                {!f.resolved && (
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => retry(f)}
                      disabled={!f.canRetry || busy === f.id}
                      title={f.canRetry ? 'Retry the step' : 'No enabled retry policy matches, or retries are used up'}
                      className="px-3 py-1.5 text-sm border rounded flex items-center gap-1 disabled:opacity-40"
                    >
                      <RefreshCw className="h-4 w-4" />Retry
                    </button>
                    <button
                      onClick={() => { setFormError(null); setResolution(''); setResolving(f) }}
                      className="px-3 py-1.5 text-sm bg-green-600 text-white rounded flex items-center gap-1"
                    >
                      <CheckCircle className="h-4 w-4" />Resolve
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'policies' && (
        <div className="space-y-2">
          {policies.length === 0 && <p className="text-sm text-gray-500 p-6 text-center bg-white border rounded-lg">No recovery policies yet.</p>}
          {policies.map((p) => (
            <div key={p.id} className="bg-white border rounded-lg p-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-gray-900">{p.name}</span>
                  <span className={`px-2 py-0.5 text-xs rounded border ${severityColor[p.severity]}`}>{p.severity}</span>
                  {!p.enabled && <span className="px-2 py-0.5 text-xs rounded bg-gray-100 text-gray-600">disabled</span>}
                </div>
                {p.description && <p className="text-sm text-gray-600 mt-1">{p.description}</p>}
                <p className="text-xs text-gray-500 mt-1 font-mono break-all">/{p.errorPattern}/</p>
                <p className="text-xs text-gray-500 mt-1">
                  {(p.recoveryActions ?? []).join(', ')} · max {p.maxRetries} retries every {p.retryDelayMs / 1000}s
                  {p.fallbackWorkflow ? ` · fallback ${p.fallbackWorkflow}` : ''}
                </p>
                {(p.notificationChannels ?? []).length > 0 && (
                  <p className="text-xs text-gray-500 mt-1 flex items-center gap-1"><Bell className="h-3 w-3" />{(p.notificationChannels ?? []).join(', ')}</p>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => toggle(p)} disabled={busy === p.id} className="px-3 py-1.5 text-sm border rounded disabled:opacity-50">
                  {p.enabled ? 'Disable' : 'Enable'}
                </button>
                <button onClick={() => openPolicy(p)} className="px-3 py-1.5 text-sm border rounded flex items-center gap-1"><Pencil className="h-4 w-4" />Edit</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <Shell
          title={editing === 'new' ? 'New recovery policy' : `Edit ${editing.name}`}
          onClose={() => setEditing(null)}
          onSubmit={savePolicy}
          submitLabel="Save"
          busy={busy === 'policy'}
          error={formError}
          wide
        >
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="col-span-2">Name<input className="mt-1 w-full border rounded px-2 py-1.5" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="col-span-2">Description<input className="mt-1 w-full border rounded px-2 py-1.5" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <label className="col-span-2">Error pattern (regular expression, case-insensitive)
              <input className="mt-1 w-full border rounded px-2 py-1.5 font-mono" value={form.errorPattern} onChange={(e) => setForm({ ...form, errorPattern: e.target.value })} placeholder="timeout|ECONNRESET" />
            </label>
            <label>Severity
              <select className="mt-1 w-full border rounded px-2 py-1.5" value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as ErrorSeverity })}>
                {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label>Fallback workflow<input className="mt-1 w-full border rounded px-2 py-1.5" value={form.fallbackWorkflow} onChange={(e) => setForm({ ...form, fallbackWorkflow: e.target.value })} /></label>
            <label>Max retries<input type="number" min={0} max={20} className="mt-1 w-full border rounded px-2 py-1.5" value={form.maxRetries} onChange={(e) => setForm({ ...form, maxRetries: Number(e.target.value) })} /></label>
            <label>Retry delay (ms)<input type="number" min={0} className="mt-1 w-full border rounded px-2 py-1.5" value={form.retryDelayMs} onChange={(e) => setForm({ ...form, retryDelayMs: Number(e.target.value) })} /></label>
            <div className="col-span-2">
              Recovery actions
              <div className="flex gap-3 flex-wrap mt-1">
                {ACTIONS.map((a) => (
                  <label key={a} className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={form.recoveryActions.includes(a)}
                      onChange={(e) => setForm({ ...form, recoveryActions: e.target.checked ? [...form.recoveryActions, a] : (form.recoveryActions ?? []).filter((x) => x !== a) })}
                    />{a}
                  </label>
                ))}
              </div>
            </div>
            <label className="col-span-2">Notification channels (comma separated)<input className="mt-1 w-full border rounded px-2 py-1.5" value={form.notificationChannels} onChange={(e) => setForm({ ...form, notificationChannels: e.target.value })} placeholder="email, slack" /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />Enabled</label>
          </div>
        </Shell>
      )}

      {resolving && (
        <Shell
          title="Resolve failure"
          subtitle={`${resolving.instanceNumber} · ${resolving.stepName}`}
          onClose={() => setResolving(null)}
          onSubmit={resolve}
          submitLabel="Resolve"
          busy={busy === 'resolve'}
          error={formError}
        >
          <p className="text-sm text-gray-600 mb-2">The workflow instance is cancelled and the resolution is recorded in its history.</p>
          <textarea className="w-full border rounded px-2 py-1.5 text-sm" rows={4} value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="What was done" />
        </Shell>
      )}
    </div>
  )
}
