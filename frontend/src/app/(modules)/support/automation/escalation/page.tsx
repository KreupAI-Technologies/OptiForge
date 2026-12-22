'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { Plus, AlertTriangle, ArrowUp, BarChart, Edit2, Trash2, Pause, Play, Loader2, Settings } from 'lucide-react'
import { supportAutomation, type EscalationRuleRecord } from '@/services/support-automation.service'
import { supportDesk, fmtDateTime, type Ticket } from '@/services/support-desk.service'
import { AutomationModal, errorText } from '@/components/support/automation/AutomationWidgets'

interface RuleForm {
  id: string | null
  name: string
  description: string
  level: string
  escalateTo: string
  threshold: string
  active: boolean
}

const EMPTY: RuleForm = { id: null, name: '', description: '', level: '1', escalateTo: '', threshold: '', active: true }
const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm'

const getLevelColor = (level: number) => {
  if (level === 1) return 'bg-yellow-100 text-yellow-700 border-yellow-200'
  if (level === 2) return 'bg-orange-100 text-orange-700 border-orange-200'
  return 'bg-red-100 text-red-700 border-red-200'
}

export default function AutoEscalation() {
  const [activeTab, setActiveTab] = useState<'rules' | 'paths'>('rules')
  const [rules, setRules] = useState<EscalationRuleRecord[]>([])
  const [escalated, setEscalated] = useState<Ticket[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [form, setForm] = useState<RuleForm | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [r, t] = await Promise.all([
        supportAutomation.escalationRules.list(),
        supportDesk.list({ escalated: true, status: 'new,assigned,in_progress,pending' }),
      ])
      setRules([...r].sort((a, b) => a.level - b.level))
      setEscalated(t)
    } catch (e) {
      setLoadError(errorText(e, 'Could not load escalation rules'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openEdit = (rule?: EscalationRuleRecord) => {
    setFormError(null)
    setForm(rule ? {
      id: rule.id,
      name: rule.name,
      description: rule.description ?? '',
      level: String(rule.level),
      escalateTo: rule.escalateTo ?? '',
      threshold: (rule.trigger?.threshold ?? '').replace('%', ''),
      active: rule.active,
    } : { ...EMPTY })
  }

  const save = async () => {
    if (!form) return
    if (!form.name.trim()) { setFormError('Give the rule a name.'); return }
    if (!form.escalateTo.trim()) { setFormError('Say who the ticket escalates to.'); return }
    const threshold = (form.threshold ?? '').trim()
    if (threshold && !(Number(threshold) > 0 && Number(threshold) <= 100)) { setFormError('The threshold is a percent between 1 and 100.'); return }
    setSaving(true)
    setFormError(null)
    const body = {
      name: (form.name ?? '').trim(),
      description: (form.description ?? '').trim() || null,
      level: Number(form.level),
      escalateTo: (form.escalateTo ?? '').trim(),
      trigger: { type: 'SLA Threshold', threshold: threshold ? `${Number(threshold)}%` : '' },
      active: form.active,
    }
    try {
      if (form.id) await supportAutomation.escalationRules.update(form.id, body)
      else await supportAutomation.escalationRules.create(body)
      setForm(null)
      await load()
    } catch (e) {
      setFormError(errorText(e, 'Could not save the rule'))
    } finally {
      setSaving(false)
    }
  }

  const act = async (rule: EscalationRuleRecord, fn: () => Promise<unknown>, fallback: string) => {
    setBusyId(rule.id)
    setActionError(null)
    try {
      await fn()
      await load()
    } catch (e) {
      setActionError(errorText(e, fallback))
    } finally {
      setBusyId(null)
    }
  }

  const stats = [
    { label: 'Active Rules', value: rules.filter(r => r.active).length, change: `${rules.length} total`, icon: AlertTriangle, color: 'bg-orange-500' },
    { label: 'Escalated Open Tickets', value: escalated.length, change: 'Currently above level 0', icon: ArrowUp, color: 'bg-red-500' },
    { label: 'Total Executions', value: rules.reduce((sum, r) => sum + (r.executionCount ?? 0), 0), change: 'Automatic escalations by these rules', icon: BarChart, color: 'bg-purple-500' },
  ]

  const tabClass = (tab: string) => `px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
    activeTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'
  }`

  return (
    <div className="p-6 space-y-3">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Auto-Escalation Rules</h1>
          <p className="text-gray-600 mt-1">
            Who each escalation level goes to and, optionally, at what share of the resolution time it fires.
            Levels without a rule use the <Link href="/support/sla/settings" className="text-blue-600 hover:underline">SLA settings</Link>.
          </p>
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

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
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
            <button onClick={() => setActiveTab('rules')} className={tabClass('rules')}>Escalation Rules</button>
            <button onClick={() => setActiveTab('paths')} className={tabClass('paths')}>Escalated Tickets</button>
          </nav>
        </div>

        {isLoading && <div className="p-10 flex items-center justify-center gap-2 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading…</div>}

        {!isLoading && activeTab === 'rules' && (
          <div className="p-6 space-y-2">
            {rules.length === 0 && (
              <p className="text-center text-gray-500 py-8">No escalation rules yet: escalations follow the SLA settings.</p>
            )}
            {rules.map(rule => (
              <div key={rule.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className={`px-3 py-1 rounded border font-medium text-sm ${getLevelColor(rule.level)}`}>Level {rule.level}</span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${rule.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                        {rule.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-1">{rule.name}</h3>
                    {rule.description && <p className="text-sm text-gray-600">{rule.description}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button
                      disabled={busyId === rule.id}
                      onClick={() => act(rule, () => supportAutomation.escalationRules.update(rule.id, { active: !rule.active }), 'Could not change the rule')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm disabled:opacity-50"
                    >
                      {rule.active ? <Pause className="h-4 w-4 text-orange-600" /> : <Play className="h-4 w-4 text-green-600" />}
                      {rule.active ? 'Pause' : 'Activate'}
                    </button>
                    <button onClick={() => openEdit(rule)} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm">
                      <Edit2 className="h-4 w-4 text-gray-600" /> Edit
                    </button>
                    <button
                      disabled={busyId === rule.id}
                      onClick={() => window.confirm(`Delete the escalation rule "${rule.name}"?`) && act(rule, () => supportAutomation.escalationRules.remove(rule.id), 'Could not delete the rule')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-200 rounded-lg text-sm text-red-700 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4 text-red-600" /> Delete
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-3 border-t border-gray-300 text-sm">
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Fires at</div>
                    <div className="font-semibold text-gray-900">{rule.trigger?.threshold ? `${rule.trigger.threshold} of the resolution time` : 'SLA setting for this level'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Escalate To</div>
                    <div className="font-semibold text-gray-900">{rule.escalateTo || '—'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 mb-1">Executions</div>
                    <div className="font-semibold text-gray-900">{rule.executionCount}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {!isLoading && activeTab === 'paths' && (
          <div className="p-6 space-y-2">
            {escalated.length === 0 && <p className="text-center text-gray-500 py-8">No open ticket is escalated.</p>}
            {escalated.map(t => (
              <div key={t.id} className="bg-gray-50 rounded-lg p-3 border border-gray-200 flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-1">
                    <Link href={`/support/tickets/view/${t.id}`} className="font-mono text-sm text-blue-600 hover:underline">{t.ticketNumber}</Link>
                    <span className="px-2 py-0.5 bg-gray-200 text-gray-700 rounded text-xs font-medium capitalize">{t.priority}</span>
                    <span className="text-xs text-gray-500">Updated {fmtDateTime(t.updatedAt)}</span>
                  </div>
                  <h3 className="font-semibold text-gray-900">{t.subject}</h3>
                  <p className="text-sm text-gray-600 mt-1">
                    <ArrowUp className="inline h-3 w-3 text-orange-500" /> {t.escalatedTo || 'Escalated'}
                    {t.assignedAgentName ? ` · agent ${t.assignedAgentName}` : ''}
                  </p>
                </div>
                <span className={`px-3 py-1 rounded border font-medium text-sm ${getLevelColor(t.escalationLevel)}`}>Level {t.escalationLevel}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {form && (
        <AutomationModal
          title={form.id ? 'Edit Escalation Rule' : 'Create Escalation Rule'}
          onClose={() => setForm(null)}
          footer={<>
            <button onClick={() => setForm(null)} className="px-4 py-2 border rounded-lg text-sm">Cancel</button>
            <button onClick={save} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50 inline-flex items-center gap-2">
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
                <label className="block text-sm font-medium text-gray-700 mb-1">Level</label>
                <select className={field} value={form.level} onChange={e => setForm({ ...form, level: e.target.value })}>
                  <option value="1">Level 1</option>
                  <option value="2">Level 2</option>
                  <option value="3">Level 3</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Escalate to</label>
                <input className={field} value={form.escalateTo} onChange={e => setForm({ ...form, escalateTo: e.target.value })} placeholder="e.g. Support manager" />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fire at (% of resolution time used)</label>
              <input type="number" min={1} max={100} className={field} value={form.threshold} onChange={e => setForm({ ...form, threshold: e.target.value })} placeholder="Blank = the SLA setting for this level" />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })} /> Active
            </label>
            <p className="text-xs text-gray-500 flex items-center gap-1"><Settings className="h-3 w-3" /> The SLA check escalates open tickets to the highest level they have reached.</p>
          </div>
        </AutomationModal>
      )}
    </div>
  )
}
