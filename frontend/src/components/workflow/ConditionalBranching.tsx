'use client'

import { dateText } from '@/lib/date-text';
import { useCallback, useEffect, useState } from 'react'
import { GitBranch, Plus, Trash2, Settings, Play, Check, X } from 'lucide-react'
import { Shell } from '@/components/sales/DialogShell'
import { RuleEditor } from './RuleEditor'
import {
  apiError,
  workflowLogicService,
  type Branch,
  type BranchRule,
  type Condition,
  type ConditionGroup,
  type ConditionOperator,
  type Evaluation,
} from '@/services/workflow-logic.service'

export type { ConditionOperator, LogicOperator, FieldType, Condition, ConditionGroup, Branch } from '@/services/workflow-logic.service'
export type ConditionalRule = BranchRule

const OP_LABEL: Record<ConditionOperator, string> = {
  equals: '=',
  not_equals: '≠',
  greater_than: '>',
  less_than: '<',
  contains: '∋',
  not_contains: '∌',
  starts_with: '⊢',
  ends_with: '⊣',
  is_empty: '∅',
  is_not_empty: '¬∅',
}

const pretty = (a: string) => a.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())

/** Sample data built from the fields a rule reads, as a starting point for a test. */
function sampleFor(rule: BranchRule): string {
  const out: Record<string, unknown> = {}
  for (const b of rule.branches) for (const g of b.conditionGroups) for (const c of g.conditions) {
    if (c.field in out) continue
    out[c.field] = c.fieldType === 'number' ? Number(c.value ?? 0) : c.fieldType === 'boolean' ? true : c.value ?? ''
  }
  return JSON.stringify(out, null, 2)
}

/** Rules the workflow engine routes by: IF/THEN/ELSE with AND/OR condition groups. */
export default function ConditionalBranching() {
  const [rules, setRules] = useState<BranchRule[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ rule?: BranchRule } | null>(null)
  const [testing, setTesting] = useState<BranchRule | null>(null)
  const [sample, setSample] = useState('')
  const [result, setResult] = useState<Evaluation | null>(null)
  const [testError, setTestError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setRules(await workflowLogicService.rules())
      setError(null)
    } catch (e) {
      setError(apiError(e))
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const setStatus = async (rule: BranchRule, status: string) => {
    try {
      await workflowLogicService.updateRule(rule.id, { status })
      await load()
    } catch (e) {
      setError(apiError(e))
    }
  }

  const remove = async (rule: BranchRule) => {
    if (!window.confirm(`Delete rule ${rule.name} and its test scenarios?`)) return
    try {
      await workflowLogicService.deleteRule(rule.id)
      await load()
    } catch (e) {
      setError(apiError(e))
    }
  }

  const runTest = async () => {
    if (!testing) return
    let data: Record<string, unknown>
    try {
      data = JSON.parse(sample || '{}')
    } catch {
      setTestError('Sample data must be valid JSON')
      return
    }
    setBusy(true)
    setTestError(null)
    try {
      setResult(await workflowLogicService.testRule(testing.id, data))
    } catch (e) {
      setTestError(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  const getStatusColor = (status: string) =>
    status === 'active' ? 'bg-green-100 text-green-700' : status === 'draft' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'

  const renderCondition = (condition: Condition, key: number) => (
    <div key={key} className="flex items-center gap-2 p-2 bg-blue-50 border border-blue-200 rounded text-sm">
      <span className="font-medium text-blue-900">{condition.field}</span>
      <span className="text-blue-600 font-bold">{OP_LABEL[condition.operator]}</span>
      {condition.value !== undefined && <span className="text-blue-800">{JSON.stringify(condition.value)}</span>}
      {condition.description && <span className="text-xs text-blue-600 ml-2">({condition.description})</span>}
    </div>
  )

  const renderConditionGroup = (group: ConditionGroup, key: number) => (
    <div key={key} className="p-3 bg-purple-50 border border-purple-200 rounded">
      <div className="space-y-2">
        {(group.conditions ?? []).map((condition, idx) => (
          <div key={idx}>
            {renderCondition(condition, idx)}
            {idx < (group.conditions ?? []).length - 1 && (
              <div className="flex items-center justify-center my-1">
                <span className="px-2 py-1 bg-purple-600 text-white text-xs font-bold rounded">{group.logicOperator}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )

  const renderBranch = (branch: Branch, key: number) => (
    <div key={key} className="p-4 bg-white border-2 border-gray-300 rounded-lg shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <GitBranch className="h-5 w-5 text-purple-600" />
        <h4 className="font-semibold text-gray-900">{branch.name}</h4>
        <span className="px-2 py-1 bg-purple-100 text-purple-700 text-xs font-medium rounded">Priority {branch.priority}</span>
      </div>
      <div className="space-y-2">
        {(branch.conditionGroups ?? []).map((group, idx) => (
          <div key={idx}>
            {renderConditionGroup(group, idx)}
            {idx < (branch.conditionGroups ?? []).length - 1 && (
              <div className="flex items-center justify-center my-2">
                <span className="px-3 py-1 bg-orange-600 text-white text-sm font-bold rounded">{branch.groupLogicOperator}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="pt-3 mt-3 border-t border-gray-200 flex items-start gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <Check className="h-4 w-4 text-green-600" />
            <span className="text-xs font-medium text-green-700 uppercase">Then Actions</span>
          </div>
          {(branch.thenActions ?? []).map((action, idx) => (
            <div key={idx} className="text-sm text-gray-700 bg-green-50 px-2 py-1 rounded mb-1">• {pretty(action)}</div>
          ))}
        </div>
        {branch.elseActions && (branch.elseActions ?? []).length > 0 && (
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <X className="h-4 w-4 text-red-600" />
              <span className="text-xs font-medium text-red-700 uppercase">Else Actions</span>
            </div>
            {(branch.elseActions ?? []).map((action, idx) => (
              <div key={idx} className="text-sm text-gray-700 bg-red-50 px-2 py-1 rounded mb-1">• {pretty(action)}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
              <GitBranch className="h-8 w-8 text-purple-600" />
              Conditional Branching & Logic Builder
            </h2>
            <p className="text-gray-600 mt-1">IF/THEN/ELSE logic with AND/OR operators</p>
          </div>
          <button onClick={() => setEditing({})} className="px-4 py-2 bg-purple-600 text-white rounded-lg flex items-center gap-2 hover:bg-purple-700">
            <Plus className="h-5 w-5" />
            New Rule
          </button>
        </div>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>

      {rules.length === 0 && !error && (
        <div className="bg-white shadow p-6 text-center text-gray-500">No branching rules yet. Create one with New Rule.</div>
      )}

      {rules.map((rule) => (
        <div key={rule.id} className="bg-white shadow-lg border border-gray-200">
          <div className="p-6 border-b border-gray-200 bg-gradient-to-r from-purple-50 to-indigo-50">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{rule.name}</h3>
                {rule.description && <p className="text-sm text-gray-600 mt-1">{rule.description}</p>}
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600">Modified: {dateText(rule.updatedAt)}</span>
                <select
                  value={rule.status}
                  onChange={(e) => setStatus(rule, e.target.value)}
                  className={`px-3 py-1 rounded-full text-sm font-medium border-0 ${getStatusColor(rule.status)}`}
                >
                  <option value="draft">DRAFT</option>
                  <option value="active">ACTIVE</option>
                  <option value="inactive">INACTIVE</option>
                </select>
                <button onClick={() => setEditing({ rule })} className="px-3 py-1 text-gray-700 hover:bg-gray-100 rounded flex items-center gap-1">
                  <Settings className="h-4 w-4" />
                  Edit
                </button>
              </div>
            </div>
          </div>

          <div className="p-8 bg-gray-50 space-y-3">
            {[...rule.branches].sort((a, b) => a.priority - b.priority).map((branch, idx) => renderBranch(branch, idx))}
            {rule.defaultAction && (
              <div className="p-4 bg-gray-100 border-2 border-dashed border-gray-400 rounded-lg">
                <div className="text-sm font-medium text-gray-700 uppercase mb-2">Default Action</div>
                <div className="text-sm text-gray-900">• {pretty(rule.defaultAction)}</div>
              </div>
            )}
          </div>

          <div className="p-4 bg-white border-t border-gray-200 flex justify-between items-center">
            <div className="text-sm text-gray-600">
              {(rule.branches ?? []).length} branches • {(rule.branches ?? []).reduce((sum, b) => sum + (b.conditionGroups ?? []).reduce((s, g) => s + (g.conditions ?? []).length, 0), 0)} conditions
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setTesting(rule)
                  setSample(sampleFor(rule))
                  setResult(null)
                  setTestError(null)
                }}
                className="px-3 py-1 text-green-700 hover:bg-green-100 rounded flex items-center gap-1"
              >
                <Play className="h-4 w-4" />
                Test Rule
              </button>
              <button onClick={() => remove(rule)} className="px-3 py-1 text-red-700 hover:bg-red-100 rounded flex items-center gap-1">
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </div>
          </div>
        </div>
      ))}

      {editing && (
        <RuleEditor
          rule={editing.rule}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            if (editing.rule) await workflowLogicService.updateRule(editing.rule.id, body)
            else await workflowLogicService.createRule(body)
            await load()
          }}
        />
      )}

      {testing && (
        <Shell
          title={`Test ${testing.name}`}
          subtitle="Runs the sample through the rule; nothing is saved."
          onClose={() => setTesting(null)}
          onSubmit={runTest}
          submitLabel="Run test"
          busy={busy}
          error={testError}
          wide
        >
          <textarea value={sample} onChange={(e) => setSample(e.target.value)} rows={8} className="w-full font-mono text-xs rounded border border-gray-300 p-2" />
          {result && (
            <div className="space-y-2 text-sm">
              <p className="font-semibold">
                Outcome: {result.matchedBranch ?? 'Default action'} → {(result.actions ?? []).map(pretty).join(', ') || 'no action'}
              </p>
              {(result.missingFields ?? []).length > 0 && (
                <p className="text-yellow-700">Not in the sample: {(result.missingFields ?? []).join(', ')}</p>
              )}
              <div className="max-h-48 overflow-y-auto border rounded">
                {(result.trace ?? []).map((t, i) => (
                  <div key={i} className={`flex justify-between px-2 py-1 text-xs border-b ${t.result ? 'bg-green-50' : 'bg-red-50'}`}>
                    <span>{t.branch}: {t.field} {OP_LABEL[t.operator as ConditionOperator] ?? t.operator} {JSON.stringify(t.expected)}</span>
                    <span>actual {t.missing ? '(missing)' : JSON.stringify(t.actual)} → {t.result ? 'true' : 'false'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Shell>
      )}
    </div>
  )
}
