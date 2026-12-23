'use client'

import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { Cog, Plus, Edit2, Trash2, Play, Pause, ChevronDown, ChevronRight, Save, X, AlertCircle } from 'lucide-react'
import { useToast } from '@/components/ui'
import { crmService } from '@/services/crm.service'
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog'

const RULE_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Rule name', required: true, wide: true },
  { key: 'type', label: 'Rule type', type: 'select', required: true, options: [
    { value: 'round_robin', label: 'Round robin' },
    { value: 'territory', label: 'Territory-based' },
    { value: 'load_balanced', label: 'Load balanced' },
    { value: 'custom', label: 'Custom (first assignee)' },
  ] },
  { key: 'priority', label: 'Priority (1 runs first)', type: 'number', min: 1, required: true },
  { key: 'leadSource', label: 'Lead sources', type: 'tags' },
  { key: 'territory', label: 'Territories (country, state or city)', type: 'tags' },
  { key: 'industry', label: 'Industries', type: 'tags' },
  { key: 'company', label: 'Companies', type: 'tags' },
  { key: 'minValue', label: 'Min lead value', type: 'number', min: 0 },
  { key: 'maxValue', label: 'Max lead value', type: 'number', min: 0 },
  { key: 'active', label: 'Active', type: 'checkbox' },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'assigneesText', label: 'Assignees — one per line: Name <email> | max open leads', type: 'textarea', required: true },
]

function assigneesToText(assignees: Assignee[]): string {
  return assignees.map((a) => `${a.name}${a.email ? ` <${a.email}>` : ''} | ${a.maxLoad || 0}`).join('\n')
}

function textToAssignees(text: string, previous: Assignee[]): Assignee[] {
  return String(text ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [who, max] = line.split('|').map((p) => p.trim())
      const m = who.match(/^(.*)<([^>]+)>$/)
      const name = (m ? m[1] : who).trim()
      const email = m ? m[2].trim() : who.includes('@') ? who : ''
      const prev = previous.find((p) => (email && p.email === email) || p.name === name)
      return {
        id: prev?.id ?? (email || `${name}-${i}`),
        name: name || email,
        email,
        currentLoad: prev?.currentLoad ?? 0,
        maxLoad: Number(max) || 0,
        territories: prev?.territories,
      }
    })
}

interface AssignmentRule {
  id: string
  name: string
  description: string
  type: 'round_robin' | 'territory' | 'load_balanced' | 'custom'
  active: boolean
  priority: number
  criteria: AssignmentCriteria
  assignees: Assignee[]
  createdAt: string
  lastRun?: string
  totalAssignments: number
}

interface AssignmentCriteria {
  leadSource?: string[]
  valueRange?: { min: number; max: number }
  territory?: string[]
  industry?: string[]
  company?: string[]
}

interface Assignee {
  id: string
  name: string
  email: string
  currentLoad: number
  maxLoad: number
  territories?: string[]
}

export default function AssignmentRulesPage() {
  const { addToast } = useToast()
  const [rules, setRules] = useState<AssignmentRule[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const raw = (await crmService.assignmentRules.getAll()) as any[]
        const list = Array.isArray(raw) ? raw : []
        const mapped: AssignmentRule[] = list.map((r, idx) => {
          const rawCriteria = r?.criteria ?? {}
          const rawValueRange = rawCriteria?.valueRange
          const criteria: AssignmentCriteria = {
            leadSource: Array.isArray(rawCriteria?.leadSource) ? rawCriteria.leadSource : undefined,
            valueRange: rawValueRange
              ? {
                  min: Number(rawValueRange?.min ?? 0),
                  max:
                    rawValueRange?.max === null || rawValueRange?.max === undefined
                      ? Infinity
                      : Number(rawValueRange.max),
                }
              : undefined,
            territory: Array.isArray(rawCriteria?.territory) ? rawCriteria.territory : undefined,
            industry: Array.isArray(rawCriteria?.industry) ? rawCriteria.industry : undefined,
            company: Array.isArray(rawCriteria?.company) ? rawCriteria.company : undefined,
          }
          const assignees: Assignee[] = Array.isArray(r?.assignees)
            ? (r.assignees ?? []).map((a: any, aIdx: number) => ({
                id: a?.id ?? `${idx + 1}-${aIdx + 1}`,
                name: a?.name ?? '',
                email: a?.email ?? '',
                currentLoad: Number(a?.currentLoad ?? 0),
                maxLoad: Number(a?.maxLoad ?? 0),
                territories: Array.isArray(a?.territories) ? a.territories : undefined,
              }))
            : []
          return {
            id: r?.id ?? String(idx + 1),
            name: r?.name ?? '',
            description: r?.description ?? '',
            type: (r?.type ?? 'round_robin') as AssignmentRule['type'],
            active: !!r?.active,
            priority: Number(r?.priority ?? idx + 1),
            criteria,
            assignees,
            createdAt: r?.createdAt ?? '',
            lastRun: r?.lastRun ?? undefined,
            totalAssignments: Number(r?.totalAssignments ?? 0),
          }
        })
        if (!cancelled) setRules(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load assignment rules')
          setRules([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const [expandedRules, setExpandedRules] = useState<Set<string>>(new Set())
  const [editingRule, setEditingRule] = useState<string | null>(null)
  const [showCreateDialog, setShowCreateDialog] = useState(false)

  const toggleRuleExpansion = (ruleId: string) => {
    setExpandedRules(prev => {
      const newSet = new Set(prev)
      if (newSet.has(ruleId)) {
        newSet.delete(ruleId)
      } else {
        newSet.add(ruleId)
      }
      return newSet
    })
  }

  const toggleRuleStatus = async (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId)
    if (!rule) return
    const newStatus = !rule.active
    try {
      await crmService.assignmentRules.update(ruleId, { active: newStatus })
      setRules(prev => prev.map(r => (r.id === ruleId ? { ...r, active: newStatus } : r)))
      addToast({
        title: newStatus ? 'Rule Activated' : 'Rule Deactivated',
        message: `${rule.name} has been ${newStatus ? 'activated' : 'deactivated'}`,
        variant: newStatus ? 'success' : 'warning'
      })
    } catch (e) {
      addToast({ title: 'Update Failed', message: e instanceof Error ? e.message : `Could not update ${rule.name}`, variant: 'error' })
    }
  }

  const deleteRule = async (ruleId: string) => {
    const rule = rules.find(r => r.id === ruleId)
    if (!rule || !confirm(`Delete rule "${rule.name}"?`)) return
    try {
      await crmService.assignmentRules.delete(ruleId)
      setRules(prev => prev.filter(r => r.id !== ruleId))
      addToast({ title: 'Rule Deleted', message: `${rule.name} has been deleted`, variant: 'success' })
    } catch (e) {
      addToast({ title: 'Delete Failed', message: e instanceof Error ? e.message : `Could not delete ${rule.name}`, variant: 'error' })
    }
  }

  const ruleBeingEdited = editingRule ? rules.find(r => r.id === editingRule) ?? null : null

  const saveRule = async (values: Record<string, any>) => {
    const assignees = textToAssignees(values.assigneesText, ruleBeingEdited?.assignees ?? [])
    if (assignees.length === 0) throw new Error('Add at least one assignee')
    const list = (v: string[]) => (v && v.length ? v : undefined)
    const criteria: Record<string, any> = {
      leadSource: list(values.leadSource),
      territory: list(values.territory),
      industry: list(values.industry),
      company: list(values.company),
    }
    if (values.minValue != null || values.maxValue != null) {
      criteria.valueRange = { min: values.minValue ?? 0, max: values.maxValue ?? null }
    }
    const payload = {
      name: values.name,
      description: values.description,
      type: values.type,
      priority: values.priority,
      active: values.active,
      criteria,
      assignees,
    }
    if (ruleBeingEdited) await crmService.assignmentRules.update(ruleBeingEdited.id, payload)
    else await crmService.assignmentRules.create(payload)
    setEditingRule(null)
    setShowCreateDialog(false)
    setReloadKey(k => k + 1)
  }

  const getTypeIcon = (type: AssignmentRule['type']) => {
    switch (type) {
      case 'round_robin': return '🔄'
      case 'territory': return '🗺️'
      case 'load_balanced': return '⚖️'
      case 'custom': return '⚙️'
    }
  }

  const getTypeName = (type: AssignmentRule['type']) => {
    switch (type) {
      case 'round_robin': return 'Round Robin'
      case 'territory': return 'Territory-Based'
      case 'load_balanced': return 'Load Balanced'
      case 'custom': return 'Custom Logic'
    }
  }

  const formatCriteria = (criteria: AssignmentCriteria) => {
    const parts: string[] = []
    if (criteria.leadSource?.length) {
      parts.push(`Source: ${(criteria.leadSource ?? []).join(', ')}`)
    }
    if (criteria.valueRange) {
      const min = (criteria.valueRange.min ?? 0).toLocaleString('en-IN')
      const max = criteria.valueRange.max === Infinity ? '∞' : (criteria.valueRange.max ?? 0).toLocaleString('en-IN')
      parts.push(`Value: ₹${min} - ₹${max}`)
    }
    if (criteria.territory?.length) {
      parts.push(`Territory: ${(criteria.territory ?? []).join(', ')}`)
    }
    if (criteria.industry?.length) {
      parts.push(`Industry: ${(criteria.industry ?? []).join(', ')}`)
    }
    return parts.join(' • ')
  }

  // Share of everyone's capacity that is taken.
  const everyone = rules.flatMap((r) => r.assignees ?? []);
  const averageLoad = percentOf(
    everyone.reduce((sum, a) => sum + (Number(a.currentLoad) || 0), 0),
    everyone.reduce((sum, a) => sum + (Number(a.maxLoad) || 0), 0),
  );

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Cog className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Lead Assignment Rules</h1>
                <p className="text-sm text-gray-600 mt-1">
                  Automate lead distribution with intelligent routing rules
                </p>
              </div>
            </div>
            <button
              onClick={() => setShowCreateDialog(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Create Rule
            </button>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-4 gap-2 mt-6">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
              <div className="text-sm text-blue-600 font-medium">Total Rules</div>
              <div className="text-2xl font-bold text-blue-900 mt-1">{rules.length}</div>
            </div>
            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
              <div className="text-sm text-green-600 font-medium">Active Rules</div>
              <div className="text-2xl font-bold text-green-900 mt-1">
                {rules.filter(r => r.active).length}
              </div>
            </div>
            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
              <div className="text-sm text-purple-600 font-medium">Total Assignments</div>
              <div className="text-2xl font-bold text-purple-900 mt-1">
                {rules.reduce((sum, r) => sum + (Number(r.totalAssignments) || 0), 0)}
              </div>
            </div>
            <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
              <div className="text-sm text-orange-600 font-medium">Avg. Load</div>
              <div className="text-2xl font-bold text-orange-900 mt-1">
                {averageLoad}%
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Rules List */}
      <div className="p-6 space-y-2">
        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading assignment rules…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </div>
        )}
        {!isLoading && rules.length === 0 ? (
          <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
            <Cog className="w-16 h-16 text-gray-300 mb-2" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No Assignment Rules</h3>
            <p className="text-gray-600 mb-2">Create your first rule to automate lead distribution</p>
            <button
              onClick={() => setShowCreateDialog(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Create First Rule
            </button>
          </div>
        ) : (
          rules
            .sort((a, b) => a.priority - b.priority)
            .map((rule) => (
              <div
                key={rule.id}
                className={`bg-white rounded-lg border-2 transition-all ${
                  rule.active ? 'border-green-200' : 'border-gray-200'
                }`}
              >
                {/* Rule Header */}
                <div className="p-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-2 flex-1">
                      <button
                        onClick={() => toggleRuleExpansion(rule.id)}
                        className="p-1 hover:bg-gray-100 rounded transition-colors mt-1"
                      >
                        {expandedRules.has(rule.id) ? (
                          <ChevronDown className="w-5 h-5 text-gray-600" />
                        ) : (
                          <ChevronRight className="w-5 h-5 text-gray-600" />
                        )}
                      </button>

                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <span className="text-2xl">{getTypeIcon(rule.type)}</span>
                          <div>
                            <h3 className="font-semibold text-gray-900">{rule.name}</h3>
                            <p className="text-sm text-gray-600">{rule.description}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 mt-3">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                            rule.active
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {rule.active ? '● Active' : '○ Inactive'}
                          </span>
                          <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                            {getTypeName(rule.type)}
                          </span>
                          <span className="text-xs text-gray-500">
                            Priority: {rule.priority}
                          </span>
                          <span className="text-xs text-gray-500">
                            {(rule.assignees ?? []).length} assignees
                          </span>
                          <span className="text-xs text-gray-500">
                            {rule.totalAssignments} total assignments
                          </span>
                        </div>

                        <div className="mt-2 text-sm text-gray-600">
                          <span className="font-medium">Criteria:</span> {formatCriteria(rule.criteria)}
                        </div>

                        {rule.lastRun && (
                          <div className="mt-1 text-xs text-gray-500">
                            Last run: {rule.lastRun}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleRuleStatus(rule.id)}
                        className={`p-2 rounded-lg transition-colors ${
                          rule.active
                            ? 'bg-orange-100 text-orange-600 hover:bg-orange-200'
                            : 'bg-green-100 text-green-600 hover:bg-green-200'
                        }`}
                        title={rule.active ? 'Pause Rule' : 'Activate Rule'}
                      >
                        {rule.active ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => setEditingRule(rule.id)}
                        className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors"
                        title="Edit Rule"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteRule(rule.id)}
                        className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors"
                        title="Delete Rule"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expanded Details */}
                {expandedRules.has(rule.id) && (
                  <div className="border-t border-gray-200 p-3 bg-gray-50">
                    <h4 className="font-semibold text-gray-900 mb-3">Assignees & Load Distribution</h4>
                    <div className="space-y-3">
                      {(rule.assignees ?? []).map((assignee) => (
                        <div key={assignee.id} className="bg-white rounded-lg p-3 border border-gray-200">
                          <div className="flex items-center justify-between mb-2">
                            <div>
                              <div className="font-medium text-gray-900">{assignee.name}</div>
                              <div className="text-sm text-gray-600">{assignee.email}</div>
                              {assignee.territories && (assignee.territories ?? []).length > 0 && (
                                <div className="text-xs text-gray-500 mt-1">
                                  Territories: {(assignee.territories ?? []).join(', ')}
                                </div>
                              )}
                            </div>
                            <div className="text-right">
                              <div className="text-sm font-medium text-gray-900">
                                {assignee.currentLoad} / {assignee.maxLoad} leads
                              </div>
                              <div className={`text-xs ${
                                assignee.currentLoad / assignee.maxLoad > 0.8
                                  ? 'text-red-600'
                                  : assignee.currentLoad / assignee.maxLoad > 0.6
                                  ? 'text-orange-600'
                                  : 'text-green-600'
                              }`}>
                                {percentOf(assignee.currentLoad, assignee.maxLoad)}% capacity
                              </div>
                            </div>
                          </div>
                          {/* Load Bar */}
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full transition-all ${
                                assignee.currentLoad / assignee.maxLoad > 0.8
                                  ? 'bg-red-500'
                                  : assignee.currentLoad / assignee.maxLoad > 0.6
                                  ? 'bg-orange-500'
                                  : 'bg-green-500'
                              }`}
                              style={{ width: `${percentOf(assignee.currentLoad, assignee.maxLoad)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))
        )}
      </div>

      {(showCreateDialog || ruleBeingEdited) && (
        <RecordFormDialog
          title={ruleBeingEdited ? `Edit ${ruleBeingEdited.name}` : 'Create assignment rule'}
          fields={RULE_FIELDS}
          wide
          submitLabel={ruleBeingEdited ? 'Save' : 'Create Rule'}
          initial={
            ruleBeingEdited
              ? {
                  ...ruleBeingEdited,
                  ...ruleBeingEdited.criteria,
                  minValue: ruleBeingEdited.criteria.valueRange?.min,
                  maxValue: Number.isFinite(ruleBeingEdited.criteria.valueRange?.max) ? ruleBeingEdited.criteria.valueRange?.max : undefined,
                  assigneesText: assigneesToText(ruleBeingEdited.assignees),
                }
              : { type: 'round_robin', priority: rules.length + 1, active: true }
          }
          onClose={() => {
            setShowCreateDialog(false)
            setEditingRule(null)
          }}
          onSave={saveRule}
        />
      )}
    </div>
  )
}
