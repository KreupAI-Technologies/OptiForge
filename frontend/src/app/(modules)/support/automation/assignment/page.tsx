'use client'

import { useState, useEffect, useCallback } from 'react'
import { Save, Plus, Trash2, Users, Target, Settings, AlertCircle, Edit2, FlaskConical, Loader2, Pause, Play } from 'lucide-react'
import {
  supportAutomation,
  ASSIGNMENT_LOGICS,
  type AssignmentRuleRecord,
  type AssignmentSettings,
  type RuleCondition,
  type RuleTestResult,
} from '@/services/support-automation.service'
import { supportDesk, type AgentStats } from '@/services/support-desk.service'
import {
  AutomationModal,
  ConditionEditor,
  RuleTestResultView,
  TicketPicker,
  errorText,
} from '@/components/support/automation/AutomationWidgets'

interface RuleForm {
  id: string | null
  name: string
  description: string
  priority: string
  assignmentLogic: string
  assignTo: string
  active: boolean
  conditions: RuleCondition[]
}

const EMPTY: RuleForm = {
  id: null, name: '', description: '', priority: '100', assignmentLogic: 'Round Robin', assignTo: '', active: true, conditions: [],
}

const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm'

const getLogicColor = (logic: string) => {
  const colors: Record<string, string> = {
    'Round Robin': 'bg-blue-100 text-blue-700',
    'Load Balancing': 'bg-green-100 text-green-700',
    'Skill-based': 'bg-purple-100 text-purple-700',
    'Availability': 'bg-orange-100 text-orange-700',
    'Manual': 'bg-gray-100 text-gray-700',
  }
  return colors[logic] || 'bg-gray-100 text-gray-700'
}

const getAvailabilityColor = (status: string) => {
  switch (status) {
    case 'Available': return 'bg-green-100 text-green-700'
    case 'Busy': return 'bg-yellow-100 text-yellow-700'
    case 'Away': return 'bg-orange-100 text-orange-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

export default function AutoAssignment() {
  const [activeTab, setActiveTab] = useState<'rules' | 'team' | 'settings'>('rules')
  const [rules, setRules] = useState<AssignmentRuleRecord[]>([])
  const [agents, setAgents] = useState<AgentStats[]>([])
  const [unassigned, setUnassigned] = useState<number | null>(null)
  const [settings, setSettings] = useState<AssignmentSettings | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [form, setForm] = useState<RuleForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [testing, setTesting] = useState<AssignmentRuleRecord | null>(null)
  const [ticketId, setTicketId] = useState('')
  const [testResult, setTestResult] = useState<RuleTestResult | null>(null)
  const [testBusy, setTestBusy] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)

  const [settingsSaving, setSettingsSaving] = useState(false)
  const [settingsMessage, setSettingsMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [r, a, s, open] = await Promise.all([
        supportAutomation.assignmentRules.list(),
        supportDesk.agentStats(),
        supportAutomation.settings.get(),
        supportDesk.list({ status: 'new' }),
      ])
      setRules([...r].sort((x, y) => x.priority - y.priority))
      setAgents(a)
      setSettings(s)
      setUnassigned(open.filter(t => !t.assignedAgentId).length)
    } catch (e) {
      setLoadError(errorText(e, 'Could not load assignment rules'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const teams = Array.from(new Set(agents.map(a => a.team).filter((t): t is string => !!t))).sort()
  const cap = settings?.maxTicketsPerAgent || 0

  const openEdit = (rule?: AssignmentRuleRecord) => {
    setFormError(null)
    setForm(rule ? {
      id: rule.id,
      name: rule.name,
      description: rule.description ?? '',
      priority: String(rule.priority),
      assignmentLogic: rule.assignmentLogic,
      assignTo: rule.assignTo ?? '',
      active: rule.active,
      conditions: rule.conditions ?? [],
    } : { ...EMPTY })
  }

  const saveRule = async () => {
    if (!form) return
    if (!form.name.trim()) { setFormError('Give the rule a name.'); return }
    if ((form.conditions ?? []).some(c => !c.value.trim())) { setFormError('Every condition needs a value.'); return }
    setSaving(true)
    setFormError(null)
    const body = {
      name: (form.name ?? '').trim(),
      description: (form.description ?? '').trim() || null,
      priority: Number(form.priority) || 100,
      assignmentLogic: form.assignmentLogic,
      assignTo: (form.assignTo ?? '').trim() || null,
      active: form.active,
      conditions: (form.conditions ?? []).map(c => ({ ...c, value: (c.value ?? '').trim() })),
    }
    try {
      if (form.id) await supportAutomation.assignmentRules.update(form.id, body)
      else await supportAutomation.assignmentRules.create(body)
      setForm(null)
      await load()
    } catch (e) {
      setFormError(errorText(e, 'Could not save the rule'))
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (rule: AssignmentRuleRecord) => {
    setBusyId(rule.id)
    setActionError(null)
    try {
      await supportAutomation.assignmentRules.update(rule.id, { active: !rule.active })
      await load()
    } catch (e) {
      setActionError(errorText(e, 'Could not change the rule'))
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (rule: AssignmentRuleRecord) => {
    if (!window.confirm(`Delete the assignment rule "${rule.name}"?`)) return
    setBusyId(rule.id)
    setActionError(null)
    try {
      await supportAutomation.assignmentRules.remove(rule.id)
      await load()
    } catch (e) {
      setActionError(errorText(e, 'Could not delete the rule'))
    } finally {
      setBusyId(null)
    }
  }

  const runTest = async () => {
    if (!testing || !ticketId) return
    setTestBusy(true)
    setTestError(null)
    try {
      setTestResult(await supportAutomation.testAssignmentRule(testing.id, ticketId))
    } catch (e) {
      setTestError(errorText(e, 'Could not test the rule'))
    } finally {
      setTestBusy(false)
    }
  }

  const saveSettings = async () => {
    if (!settings) return
    setSettingsSaving(true)
    setSettingsMessage(null)
    try {
      const saved = await supportAutomation.settings.save({
        autoAssignEnabled: settings.autoAssignEnabled,
        notifyAgentOnAssign: settings.notifyAgentOnAssign,
        maxTicketsPerAgent: Number(settings.maxTicketsPerAgent),
        loadBalancingThreshold: Number(settings.loadBalancingThreshold),
      })
      setSettings(saved)
      setSettingsMessage({ ok: true, text: 'Settings saved.' })
    } catch (e) {
      setSettingsMessage({ ok: false, text: errorText(e, 'Could not save settings') })
    } finally {
      setSettingsSaving(false)
    }
  }

  const stats = [
    { label: 'Active Rules', value: rules.filter(r => r.active).length, change: `${rules.length} total`, icon: Target, color: 'bg-blue-500' },
    { label: 'Tickets Auto-Assigned', value: rules.reduce((n, r) => n + (r.matchedTickets ?? 0), 0), change: 'Across all rules', icon: Target, color: 'bg-green-500' },
    { label: 'Auto-Assignment', value: settings ? (settings.autoAssignEnabled ? 'On' : 'Off') : '—', change: 'On new tickets', icon: Settings, color: 'bg-purple-500' },
    { label: 'Agents', value: agents.length, change: `${agents.filter(a => a.status === 'Available').length} available`, icon: Users, color: 'bg-orange-500' },
    { label: 'Unassigned', value: unassigned ?? '—', change: 'New tickets without an agent', icon: AlertCircle, color: 'bg-red-500' },
  ]

  const tabClass = (tab: string) => `px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
    activeTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'
  }`

  return (
    <div className="p-6 space-y-3">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Auto-Assignment Rules</h1>
          <p className="text-gray-600 mt-1">Rules run in priority order on every new ticket; the first match picks the agent</p>
        </div>
        <button onClick={() => openEdit()} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2">
          <Plus className="h-4 w-4" />
          Create Rule
        </button>
      </div>

      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 flex items-center justify-between">
          <span>{loadError}</span>
          <button onClick={load} className="underline">Retry</button>
        </div>
      )}
      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2">
        {stats.map(stat => {
          const Icon = stat.icon
          return (
            <div key={stat.label} className="bg-white rounded-lg shadow-sm border p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-gray-600 text-sm">{stat.label}</span>
                <div className={`${stat.color} p-2 rounded-lg`}><Icon className="h-4 w-4 text-white" /></div>
              </div>
              <div className="text-2xl font-bold text-gray-900">{isLoading ? '…' : stat.value}</div>
              <div className="text-xs text-gray-500 mt-1">{stat.change}</div>
            </div>
          )
        })}
      </div>

      <div className="bg-white rounded-lg shadow-sm border">
        <div className="border-b">
          <nav className="flex">
            <button onClick={() => setActiveTab('rules')} className={tabClass('rules')}>
              <div className="flex items-center gap-2"><Target className="h-4 w-4" />Assignment Rules</div>
            </button>
            <button onClick={() => setActiveTab('team')} className={tabClass('team')}>
              <div className="flex items-center gap-2"><Users className="h-4 w-4" />Team Workload</div>
            </button>
            <button onClick={() => setActiveTab('settings')} className={tabClass('settings')}>
              <div className="flex items-center gap-2"><Settings className="h-4 w-4" />Settings</div>
            </button>
          </nav>
        </div>

        {isLoading && (
          <div className="p-10 flex items-center justify-center gap-2 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</div>
        )}

        {!isLoading && activeTab === 'rules' && (
          <div className="p-6 space-y-2">
            {rules.length === 0 && (
              <p className="text-center text-gray-500 py-8">No assignment rules yet. New tickets stay unassigned until a person assigns them.</p>
            )}
            {rules.map(rule => (
              <div key={rule.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-medium">Priority {rule.priority}</span>
                      <span className={`px-3 py-1 rounded text-xs font-medium ${getLogicColor(rule.assignmentLogic)}`}>{rule.assignmentLogic}</span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${rule.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {rule.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-1">{rule.name}</h3>
                    {rule.description && <p className="text-sm text-gray-600 mb-3">{rule.description}</p>}
                    <div className="text-xs font-medium text-gray-700 mb-1">CONDITIONS:</div>
                    <div className="flex flex-wrap gap-2">
                      {(rule.conditions ?? []).length === 0 && <span className="text-xs text-gray-500">Every ticket</span>}
                      {(rule.conditions ?? []).map((cond, idx) => (
                        <span key={idx} className="px-2 py-1 bg-white border border-gray-300 rounded text-xs">
                          {cond.field} {cond.operator} <strong>{cond.value}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => { setTesting(rule); setTicketId(''); setTestResult(null); setTestError(null) }} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm" title="Test against a ticket">
                      <FlaskConical className="h-4 w-4 text-blue-600" /><span className="text-gray-700">Test</span>
                    </button>
                    <button disabled={busyId === rule.id} onClick={() => toggle(rule)} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm disabled:opacity-50">
                      {rule.active ? <Pause className="h-4 w-4 text-orange-600" /> : <Play className="h-4 w-4 text-green-600" />}
                      <span className="text-gray-700">{rule.active ? 'Pause' : 'Activate'}</span>
                    </button>
                    <button onClick={() => openEdit(rule)} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm">
                      <Edit2 className="h-4 w-4 text-gray-600" /><span className="text-gray-700">Edit</span>
                    </button>
                    <button disabled={busyId === rule.id} onClick={() => remove(rule)} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm disabled:opacity-50">
                      <Trash2 className="h-4 w-4 text-red-600" /><span className="text-red-700">Delete</span>
                    </button>
                  </div>
                </div>
                <div className="flex gap-3 pt-3 border-t border-gray-300 text-sm">
                  <div><span className="text-gray-500">Assign To:</span><span className="ml-1 font-medium text-gray-900">{rule.assignTo || 'Any agent'}</span></div>
                  <div><span className="text-gray-500">Matched:</span><span className="ml-1 font-semibold text-blue-600">{rule.matchedTickets} tickets</span></div>
                  {rule.avgAssignmentTime && (
                    <div><span className="text-gray-500">Avg Time:</span><span className="ml-1 font-medium text-green-600">{rule.avgAssignmentTime}</span></div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && activeTab === 'team' && (
          <div className="p-6 space-y-2">
            {agents.length === 0 && <p className="text-center text-gray-500 py-8">No support agents yet. Add them under Support → Team.</p>}
            {agents.map(member => {
              const pct = cap ? Math.min(100, (member.openTickets / cap) * 100) : 0
              return (
                <div key={member.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">{member.name}</h3>
                      <p className="text-sm text-gray-600">{[member.role, member.team].filter(Boolean).join(' · ') || '—'}</p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${getAvailabilityColor(member.status)}`}>{member.status}</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Open Tickets</div>
                      <div className="text-lg font-semibold text-gray-900">{member.openTickets}{cap ? `/${cap}` : ''}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Capacity Used</div>
                      <div className="text-lg font-semibold text-gray-900">{cap ? `${pct.toFixed(0)}%` : '—'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Avg First Response</div>
                      <div className="text-lg font-semibold text-gray-900">
                        {member.averageFirstResponseMinutes != null ? `${Math.round(member.averageFirstResponseMinutes)} min` : '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 mb-1">Overdue</div>
                      <div className="text-lg font-semibold text-gray-900">{member.overdueTickets}</div>
                    </div>
                  </div>
                  {cap > 0 && (
                    <div className="mb-3 w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= (settings?.loadBalancingThreshold ?? 80) ? 'bg-yellow-500' : 'bg-green-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(member.skills ?? []).map(skill => (
                      <span key={skill} className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-medium">{skill}</span>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {!isLoading && activeTab === 'settings' && settings && (
          <div className="p-6 space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Assignment Settings</h2>
              <p className="text-sm text-gray-600">How new tickets are assigned for this company</p>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200 space-y-3">
              <h3 className="font-semibold text-gray-900">General Settings</h3>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm text-gray-700">Enable auto-assignment of new tickets</span>
                <input type="checkbox" checked={settings.autoAssignEnabled} onChange={e => setSettings({ ...settings, autoAssignEnabled: e.target.checked })} className="rounded border-gray-300 text-blue-600" />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-sm text-gray-700">E-mail the agent when a ticket is auto-assigned</span>
                <input type="checkbox" checked={settings.notifyAgentOnAssign} onChange={e => setSettings({ ...settings, notifyAgentOnAssign: e.target.checked })} className="rounded border-gray-300 text-blue-600" />
              </label>
            </div>
            <div className="bg-gray-50 rounded-lg p-3 border border-gray-200 space-y-2">
              <h3 className="font-semibold text-gray-900">Capacity Management</h3>
              <div>
                <label className="block text-sm text-gray-700 mb-2">Max open tickets per agent</label>
                <input type="number" min={1} max={500} value={settings.maxTicketsPerAgent} onChange={e => setSettings({ ...settings, maxTicketsPerAgent: Number(e.target.value) })} className={field} />
                <span className="text-xs text-gray-500">Agents at this many open tickets are skipped</span>
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-2">Load balancing threshold (%)</label>
                <input type="number" min={1} max={100} value={settings.loadBalancingThreshold} onChange={e => setSettings({ ...settings, loadBalancingThreshold: Number(e.target.value) })} className={field} />
                <span className="text-xs text-gray-500">Load Balancing rules prefer agents below this share of the cap</span>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              {settingsMessage && <span className={`text-sm ${settingsMessage.ok ? 'text-green-700' : 'text-red-600'}`}>{settingsMessage.text}</span>}
              <button onClick={saveSettings} disabled={settingsSaving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50">
                {settingsSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Settings
              </button>
            </div>
          </div>
        )}
      </div>

      {form && (
        <AutomationModal
          title={form.id ? 'Edit Assignment Rule' : 'Create Assignment Rule'}
          onClose={() => setForm(null)}
          wide
          footer={<>
            <button onClick={() => setForm(null)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
            <button onClick={saveRule} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50 inline-flex items-center gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Rule
            </button>
          </>}
        >
          <div className="space-y-3">
            {formError && <div className="rounded border border-red-200 bg-red-50 p-2 text-sm text-red-700">{formError}</div>}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
              <input className={field} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea className={field} rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Priority (lower runs first)</label>
                <input type="number" min={1} className={field} value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Logic</label>
                <select className={field} value={form.assignmentLogic} onChange={e => setForm({ ...form, assignmentLogic: e.target.value })}>
                  {ASSIGNMENT_LOGICS.map(l => <option key={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Assign to</label>
                <input className={field} list="assign-targets" value={form.assignTo} onChange={e => setForm({ ...form, assignTo: e.target.value })} placeholder="Team or agent (blank = anyone)" />
                <datalist id="assign-targets">
                  {teams.map(t => <option key={`t-${t}`} value={t} />)}
                  {agents.map(a => <option key={a.id} value={a.name} />)}
                </datalist>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> Active
            </label>
            <div>
              <div className="text-sm font-medium text-gray-700 mb-1">Conditions (all must match)</div>
              <ConditionEditor value={form.conditions} onChange={conditions => setForm({ ...form, conditions })} />
            </div>
          </div>
        </AutomationModal>
      )}

      {testing && (
        <AutomationModal
          title={`Test: ${testing.name}`}
          onClose={() => setTesting(null)}
          footer={<>
            <button onClick={() => setTesting(null)} className="px-4 py-2 border rounded-lg text-sm">Close</button>
            <button onClick={runTest} disabled={!ticketId || testBusy} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50 inline-flex items-center gap-2">
              {testBusy && <Loader2 className="h-4 w-4 animate-spin" />} Run Test
            </button>
          </>}
        >
          <div className="space-y-3">
            <p className="text-sm text-gray-600">Checks the conditions against a ticket and shows the agent the rule would pick. Nothing is changed.</p>
            <TicketPicker value={ticketId} onChange={id => { setTicketId(id); setTestResult(null) }} />
            {testError && <p className="text-sm text-red-600">{testError}</p>}
            {testResult && <RuleTestResultView result={testResult} />}
          </div>
        </AutomationModal>
      )}
    </div>
  )
}
