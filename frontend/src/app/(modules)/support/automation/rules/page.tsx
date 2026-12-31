'use client'

import { Button } from '@/components/ui/button';
import { dateTimeText, percentOf } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { Plus, Play, Pause, Edit2, Trash2, Zap, Filter, Search, Copy, BarChart, AlertCircle, FlaskConical, Loader2, X } from 'lucide-react'
import {
  supportAutomation,
  conditionText,
  CLOCK_TRIGGERS,
  RULE_ACTIONS,
  RULE_TRIGGERS,
  whyNotAutomatic,
  withCurrent,
  type AutomationAction,
  type AutomationRuleRecord,
  type RuleCondition,
  type RuleTestResult,
} from '@/services/support-automation.service'
import { ConditionEditor, RuleTestResultView, TicketPicker } from '@/components/support/automation/AutomationWidgets'

interface RuleForm {
  id: string | null
  name: string
  description: string
  category: string
  priority: string
  active: boolean
  triggerType: string
  /** Conditions written as text only; kept until checkable ones replace them. */
  described: string[]
  criteria: RuleCondition[]
  actions: AutomationAction[]
}

const EMPTY: RuleForm = {
  id: null, name: '', description: '', category: 'General', priority: '100', active: true,
  triggerType: 'Ticket Created', described: [], criteria: [], actions: [{ type: 'Add Tag', value: '', details: '' }],
}

/** What the action's value means, shown as the input's placeholder. */
const VALUE_HINT: Record<string, string> = {
  Assign: 'agent name, agent id or team',
  Escalate: 'escalate to (team or person)',
  'Update Status': 'in_progress, pending, resolved or closed',
  'Set Priority': 'urgent, high, medium or low',
  'Add Tag': 'tag[, tag]',
  'Add Note': '(note text goes in details)',
  Notify: 'e-mail address',
  'Send Email': 'e-mail address (blank = customer)',
}

const getTriggerColor = (type: string) => {
  switch (type) {
    case 'Ticket Created': return 'bg-blue-100 text-blue-700'
    case 'Ticket Updated': return 'bg-purple-100 text-purple-700'
    case 'SLA Threshold': return 'bg-orange-100 text-orange-700'
    case 'Status Changed': return 'bg-green-100 text-green-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

export default function AutomationRules() {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [rules, setRules] = useState<AutomationRuleRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [form, setForm] = useState<RuleForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [testing, setTesting] = useState<AutomationRuleRecord | null>(null)
  const [ticketId, setTicketId] = useState('')
  const [testResult, setTestResult] = useState<RuleTestResult | null>(null)
  const [testBusy, setTestBusy] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      setRules(await supportAutomation.rules.list())
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load')
      setRules([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const rate = (r: AutomationRuleRecord) => Number(r.successRate) || 0
  const executed = rules.filter(r => r.executionCount > 0)
  const active = rules.filter(r => r.active).length
  const stats = [
    { label: 'Total Rules', value: rules.length, change: `${active} active`, icon: Zap, color: 'bg-blue-500' },
    { label: 'Active Rules', value: active, change: rules.length ? `${percentOf(active, rules.length)}% of total` : '—', icon: Play, color: 'bg-green-500' },
    { label: 'Total Executions', value: rules.reduce((s, r) => s + (Number(r.executionCount) || 0), 0).toLocaleString(), change: 'All time', icon: BarChart, color: 'bg-purple-500' },
    { label: 'Avg Success Rate', value: executed.length ? `${(executed.reduce((s, r) => s + rate(r), 0) / (executed.length || 1)).toFixed(1)}%` : '—', change: 'Rules that ran', icon: BarChart, color: 'bg-green-500' },
    { label: 'Categories', value: new Set(rules.map(r => r.category).filter(Boolean)).size, change: 'Rule categories', icon: Filter, color: 'bg-orange-500' },
    { label: 'Inactive Rules', value: rules.length - active, change: 'Paused', icon: Pause, color: 'bg-gray-500' },
  ]

  const q = searchQuery.toLowerCase()
  const filteredRules = rules.filter(rule => {
    const matchesSearch = (rule.name ?? '').toLowerCase().includes(q) ||
      (rule.description ?? '').toLowerCase().includes(q) ||
      (rule.ruleId ?? '').toLowerCase().includes(q)
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'active' && rule.active) || (statusFilter === 'inactive' && !rule.active)
    const matchesCategory = categoryFilter === 'all' || rule.category === categoryFilter
    return matchesSearch && matchesStatus && matchesCategory
  })

  const act = async (id: string, fn: () => Promise<unknown>) => {
    if (busyId) return
    setBusyId(id)
    setActionError(null)
    try {
      await fn()
      setRules(await supportAutomation.rules.list())
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const toForm = (r: AutomationRuleRecord, copy = false): RuleForm => ({
    id: copy ? null : r.id,
    name: copy ? `${r.name} (copy)` : r.name,
    description: r.description ?? '',
    category: r.category ?? 'General',
    priority: String(r.priority ?? 100),
    active: copy ? false : r.active,
    triggerType: r.trigger?.type ?? 'Ticket Created',
    described: (r.trigger?.criteria ?? []).length ? [] : r.trigger?.conditions ?? [],
    criteria: r.trigger?.criteria ?? [],
    actions: (r.actions ?? []).map(a => ({ type: a.type, details: a.details ?? '', value: a.value ?? '' })),
  })

  const save = async () => {
    if (!form || saving) return
    if (!form.name.trim()) { setFormError('Name is required.'); return }
    if (!form.actions.length) { setFormError('Add at least one action.'); return }
    setSaving(true)
    setFormError(null)
    const body: Partial<AutomationRuleRecord> = {
      name: (form.name ?? '').trim(),
      description: form.description,
      category: form.category,
      priority: Number(form.priority) || 100,
      active: form.active,
      trigger: { type: form.triggerType, conditions: form.criteria.length ? form.criteria.map(conditionText) : form.described, criteria: form.criteria },
      actions: form.actions,
    }
    try {
      if (form.id) await supportAutomation.rules.update(form.id, body)
      else await supportAutomation.rules.create(body)
      setForm(null)
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const runTest = async (apply: boolean) => {
    if (!testing || !ticketId || testBusy) return
    if (apply && !window.confirm(`Apply "${testing.name}" to this ticket? Its actions change the ticket.`)) return
    setTestBusy(true)
    setTestError(null)
    try {
      setTestResult(apply ? await supportAutomation.runRule(testing.id, ticketId) : await supportAutomation.testRule(testing.id, ticketId))
      if (apply) setRules(await supportAutomation.rules.list())
    } catch (e) {
      setTestError(e instanceof Error ? e.message : 'Test failed')
    } finally {
      setTestBusy(false)
    }
  }

  const formNote = form && whyNotAutomatic({ type: form.triggerType, conditions: form.described, criteria: form.criteria })

  const setAction = (i: number, patch: Partial<AutomationAction>) =>
    form && setForm({ ...form, actions: (form.actions ?? []).map((a, j) => (j === i ? { ...a, ...patch } : a)) })

  return (
    <div className="p-3 space-y-2">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Automation Rules</h1>
          <p className="text-gray-600 mt-1">Rules run when their trigger happens, lowest priority number first; deadline and time rules are checked every 5 minutes. Test any rule against a ticket first</p>
        </div>
        <Button onClick={() => { setFormError(null); setForm(EMPTY) }}>
          <Plus />
          Create Rule
        </Button>
      </div>

      {(loadError || actionError) && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError || actionError}
          {loadError && <button onClick={load} className="ml-auto underline">Retry</button>}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-lg border p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-gray-600 text-sm">{stat.label}</span>
              <div className="flex-shrink-0 text-gray-400"><stat.icon className="h-4 w-4" /></div>
            </div>
            <div className="text-xl font-semibold text-gray-900">{stat.value}</div>
            <div className="text-xs text-gray-500 mt-1">{stat.change}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg border p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input type="text" placeholder="Search rules..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm" />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="all">All Categories</option>
            {Array.from(new Set(rules.map(r => r.category).filter(Boolean))).map(cat => <option key={cat!} value={cat!}>{cat}</option>)}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 p-3 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading rules…</div>
      ) : (
        <div className="space-y-2">
          {filteredRules.map((rule) => (
            <div key={rule.id} className="bg-white rounded-lg border">
              <div className="p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-gray-500 text-sm font-medium">{rule.ruleId}</span>
                      <span className={`px-2 py-1 rounded text-xs font-medium ${getTriggerColor(rule.trigger?.type ?? '')}`}>{rule.trigger?.type ?? 'No trigger'}</span>
                      <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-medium">Priority {rule.priority}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-1">{rule.name}</h3>
                    <p className="text-sm text-gray-600">{rule.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${rule.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                      {rule.active ? 'Active' : 'Inactive'}
                    </span>
                    <Button variant="ghost" onClick={() => { setFormError(null); setForm(toForm(rule)) }}>
                      <Edit2 /><span className="text-gray-700">Edit</span>
                    </Button>
                    <Button variant="ghost" onClick={() => { setFormError(null); setForm(toForm(rule, true)) }}>
                      <Copy /><span className="text-gray-700">Copy</span>
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => window.confirm(`Delete rule "${rule.name}"?`) && act(rule.id, () => supportAutomation.rules.remove(rule.id))}
                      disabled={busyId === rule.id}
                    >
                      <Trash2 /><span className="text-red-700">Delete</span>
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
                  <div>
                    <div className="text-xs font-medium text-gray-700 mb-2">CONDITIONS</div>
                    <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                      {(rule.trigger?.criteria ?? []).length ? (
                        <ul className="space-y-1 text-sm text-gray-700">
                          {rule.trigger!.criteria!.map((c, idx) => <li key={idx}>• {conditionText(c)}</li>)}
                        </ul>
                      ) : (rule.trigger?.conditions ?? []).length ? (
                        <>
                          <ul className="space-y-1 text-sm text-gray-700">{rule.trigger!.conditions.map((c, idx) => <li key={idx}>• {c}</li>)}</ul>
                        </>
                      ) : <p className="text-sm text-gray-500">Matches every ticket</p>}
                      {whyNotAutomatic(rule.trigger) && <p className="text-xs text-orange-600 mt-2">Does not run by itself. {whyNotAutomatic(rule.trigger)}</p>}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-gray-700 mb-2">ACTIONS</div>
                    <div className="space-y-2">
                      {(rule.actions ?? []).map((action, idx) => (
                        <div key={idx} className="rounded-lg p-3 border bg-blue-50 text-blue-800">
                          <div className="font-medium text-xs mb-1">{action.type}{action.value ? `: ${action.value}` : ''}</div>
                          {action.details && <div className="text-sm">{action.details}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t">
                  <div className="flex items-center gap-3 text-sm">
                    <div><span className="text-gray-500">Executions:</span><span className="ml-1 font-semibold text-gray-900">{rule.executionCount}</span></div>
                    <div><span className="text-gray-500">Success Rate:</span><span className="ml-1 font-semibold">{rule.executionCount ? `${rate(rule)}%` : '—'}</span></div>
                    {rule.lastExecuted && <div><span className="text-gray-500">Last Run:</span><span className="ml-1 font-medium text-gray-900">{dateTimeText(rule.lastExecuted)}</span></div>}
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setTesting(rule); setTicketId(''); setTestResult(null); setTestError(null) }}
                    >
                      <FlaskConical />Test
                    </Button>
                    <button
                      onClick={() => act(rule.id, () => supportAutomation.rules.update(rule.id, { active: !rule.active }))}
                      disabled={busyId === rule.id}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50 ${rule.active ? 'bg-red-100 text-red-700 hover:bg-red-200' : 'bg-green-100 text-green-700 hover:bg-green-200'}`}
                    >
                      {rule.active ? <><Pause className="h-3 w-3 inline mr-1" />Pause</> : <><Play className="h-3 w-3 inline mr-1" />Activate</>}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
          {filteredRules.length === 0 && (
            <div className="bg-white rounded-lg border p-3 text-center">
              <Filter className="h-5 w-5 text-gray-400 mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-gray-900 mb-2">{rules.length ? 'No Rules Found' : 'No rules yet'}</h3>
              <p className="text-gray-600">{rules.length ? 'Try adjusting your filters or search query' : 'Create a rule to automate ticket handling.'}</p>
            </div>
          )}
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-auto rounded-lg bg-white">
            <div className="flex items-center justify-between border-b p-3">
              <h3 className="text-sm font-semibold">{form.id ? 'Edit Rule' : 'Create Rule'}</h3>
              <button onClick={() => setForm(null)}><X className="h-4 w-4 text-gray-500" /></button>
            </div>
            <div className="p-3 space-y-3">
              {formError && <p className="rounded bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{formError}</p>}
              <div className="grid grid-cols-3 gap-2">
                <input className="h-8 col-span-2 rounded border border-gray-300 px-2 text-sm" placeholder="Name *" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                <input className="h-8 rounded border border-gray-300 px-2 text-sm" placeholder="Category" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} />
                <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={form.triggerType} onChange={e => setForm({ ...form, triggerType: e.target.value })}>
                  {withCurrent(RULE_TRIGGERS, form.triggerType).map(t => <option key={t}>{t}</option>)}
                </select>
                <input className="h-8 rounded border border-gray-300 px-2 text-sm" type="number" min="1" placeholder="Priority (lower runs first)" value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} />
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> Active</label>
              </div>
              {formNote && <p className="text-xs text-orange-600">This rule does not run by itself yet. {formNote}</p>}
              {!formNote && CLOCK_TRIGGERS.includes(form.triggerType) && (
                <p className="text-xs text-gray-500">Checked every 5 minutes, once per ticket. Tickets that are past this time already are left alone.</p>
              )}
              <textarea className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" rows={2} placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
              <div>
                <h4 className="text-sm font-semibold mb-2">Conditions (all must hold)</h4>
                {form.described.length > 0 && form.criteria.length === 0 && (
                  <p className="mb-2 text-xs text-orange-600">Described in text only: {form.described.join('; ')}.</p>
                )}
                <ConditionEditor value={form.criteria} onChange={criteria => setForm({ ...form, criteria })} />
              </div>
              <div>
                <h4 className="text-sm font-semibold mb-2">Actions (in order)</h4>
                <div className="space-y-2">
                  {(form.actions ?? []).map((a, i) => (
                    <div key={i} className="flex gap-2">
                      <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={a.type} onChange={e => setAction(i, { type: e.target.value })}>
                        {withCurrent(RULE_ACTIONS, a.type).map(t => <option key={t}>{t}</option>)}
                      </select>
                      <input className="h-8 w-56 rounded border border-gray-300 px-2 text-sm" placeholder={VALUE_HINT[a.type]} value={a.value ?? ''} onChange={e => setAction(i, { value: e.target.value })} />
                      <input className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm" placeholder="details / message" value={a.details} onChange={e => setAction(i, { details: e.target.value })} />
                      <Button variant="ghost" size="icon" onClick={() => setForm({ ...form, actions: (form.actions ?? []).filter((_, j) => j !== i) })} className="text-red-700"><Trash2 /></Button>
                    </div>
                  ))}
                  <button onClick={() => setForm({ ...form, actions: [...form.actions, { type: 'Add Tag', value: '', details: '' }] })} className="inline-flex items-center gap-1 text-sm text-blue-600">
                    <Plus className="h-4 w-4" /> Add action
                  </button>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t p-3">
              <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save Rule'}</Button>
            </div>
          </div>
        </div>
      )}

      {testing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-auto rounded-lg bg-white">
            <div className="flex items-center justify-between border-b p-3">
              <h3 className="text-sm font-semibold">Test “{testing.name}”</h3>
              <button onClick={() => setTesting(null)}><X className="h-4 w-4 text-gray-500" /></button>
            </div>
            <div className="p-3 space-y-2">
              <TicketPicker withResolved value={ticketId} onChange={(id) => { setTicketId(id); setTestResult(null) }} />
              {testError && <p className="text-sm text-red-600">{testError}</p>}
              {testResult && <RuleTestResultView result={testResult} />}
            </div>
            <div className="flex justify-end gap-2 border-t p-3">
              <Button variant="outline" onClick={() => runTest(false)} disabled={!ticketId || testBusy}>Dry Run</Button>
              <Button onClick={() => runTest(true)} disabled={!ticketId || testBusy || !testing.active} title={testing.active ? '' : 'Activate the rule to apply it'}>
                Apply to Ticket
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
