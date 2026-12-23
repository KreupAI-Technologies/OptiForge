'use client'

import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { Plus, Edit2, Trash2, Play, Pause, CheckCircle, XCircle, Clock, Users, AlertTriangle } from 'lucide-react';
import { useToast } from '@/components/ui'
import crmService from '@/services/crm.service'
import { ApprovalWorkflowDialog, type ApprovalWorkflowInput } from '@/components/crm/ApprovalWorkflowDialog'

/** stages / conditions are stored as JSON text. */
function jsonList(value: unknown): any[] {
  if (Array.isArray(value)) return value
  if (typeof value === 'string' && value.trim()) {
    try {
      const v = JSON.parse(value)
      return Array.isArray(v) ? v : []
    } catch {
      return []
    }
  }
  return []
}

interface ApprovalWorkflow {
  id: string
  name: string
  description: string
  type: 'discount' | 'deal' | 'contract' | 'custom'
  active: boolean
  stages: ApprovalStage[]
  conditions: WorkflowCondition[]
  totalApprovals: number
  pending: number
  approved: number
  rejected: number
  createdAt: string
}

interface ApprovalStage {
  id: string
  name: string
  order: number
  approvers: Approver[]
  approvalType: 'any' | 'all' | 'majority'
  autoApprove?: boolean
  escalationHours?: number
  escalateTo?: string
}

interface Approver {
  id: string
  name: string
  email: string
  role: string
}

interface WorkflowCondition {
  field: string
  operator: string
  value: string | number
}

export default function ApprovalWorkflowsPage() {
  const { addToast } = useToast()
  const [workflows, setWorkflows] = useState<ApprovalWorkflow[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<ApprovalWorkflow | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setLoadError(null)
    crmService.approvalWorkflows
      .getAll()
      .then((rows) => {
        if (cancelled) return
        const mapped: ApprovalWorkflow[] = (rows ?? []).map((r: any) => ({
          id: String(r.id),
          name: r.name,
          description: r.description,
          type: r.type,
          active: r.active,
          stages: jsonList(r.stages),
          conditions: jsonList(r.conditions),
          totalApprovals: Number(r.totalApprovals),
          pending: Number(r.pending),
          approved: Number(r.approved),
          rejected: Number(r.rejected),
          createdAt: r.createdAt ? String(r.createdAt).slice(0, 10) : '',
        }))
        setWorkflows(mapped)
      })
      .catch(() => {
        if (cancelled) return
        setWorkflows([])
        setLoadError('Failed to load approval workflows. Please try again.')
      })
      .finally(() => {
        if (cancelled) return
        setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const saveWorkflow = async (data: ApprovalWorkflowInput) => {
    const payload = {
      ...data,
      stages: JSON.stringify(data.stages),
      conditions: JSON.stringify(data.conditions),
    }
    if (editing) await crmService.approvalWorkflows.update(editing.id, payload)
    else await crmService.approvalWorkflows.create(payload)
    setEditing(null)
    setShowCreateDialog(false)
    setReloadKey((k) => k + 1)
  }

  const [selectedWorkflow, setSelectedWorkflow] = useState<string | null>(null)
  const [showCreateDialog, setShowCreateDialog] = useState(false)

  const toggleWorkflowStatus = async (workflowId: string) => {
    const workflow = workflows.find(wf => wf.id === workflowId)
    if (!workflow) return
    const newStatus = !workflow.active
    // Optimistic update
    setWorkflows(workflows.map(wf => (wf.id === workflowId ? { ...wf, active: newStatus } : wf)))
    try {
      await crmService.approvalWorkflows.update(workflowId, { active: newStatus })
      addToast({
        title: newStatus ? 'Workflow Activated' : 'Workflow Deactivated',
        message: `${workflow.name} has been ${newStatus ? 'activated' : 'deactivated'}`,
        variant: newStatus ? 'success' : 'warning'
      })
    } catch {
      // Revert on failure
      setWorkflows(prev => prev.map(wf => (wf.id === workflowId ? { ...wf, active: workflow.active } : wf)))
      addToast({ title: 'Update Failed', message: `Could not update ${workflow.name}`, variant: 'error' })
    }
  }

  const deleteWorkflow = async (workflowId: string) => {
    const workflow = workflows.find(wf => wf.id === workflowId)
    if (workflow && confirm(`Delete workflow "${workflow.name}"?`)) {
      try {
        await crmService.approvalWorkflows.delete(workflowId)
        setWorkflows(prev => prev.filter(wf => wf.id !== workflowId))
        addToast({
          title: 'Workflow Deleted',
          message: `${workflow.name} has been deleted`,
          variant: 'success'
        })
      } catch {
        addToast({ title: 'Delete Failed', message: `Could not delete ${workflow.name}`, variant: 'error' })
      }
    }
  }

  const getTypeIcon = (type: ApprovalWorkflow['type']) => {
    switch (type) {
      case 'discount': return ''
      case 'deal': return ''
      case 'contract': return ''
      case 'custom': return '⚙️'
    }
  }

  const getTypeName = (type: ApprovalWorkflow['type']) => {
    switch (type) {
      case 'discount': return 'Discount Approval'
      case 'deal': return 'Deal Approval'
      case 'contract': return 'Contract Approval'
      case 'custom': return 'Custom Workflow'
    }
  }

  const formatConditions = (conditions: WorkflowCondition[]) => {
    return conditions.map(c => {
      const value = typeof c.value === 'number' && c.value > 1000
        ? `₹${((Number(c.value) || 0) / 100000).toFixed(2)}L`
        : c.value
      return `${(c.field ?? '').replace('_', ' ')} ${c.operator} ${value}`
    }).join(' AND ')
  }

  return (
    <div className="min-h-screen">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading workflows…</div>)}
      {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Approval Workflows</h1>
                <p className="text-sm text-gray-600 mt-1">
                  Configure multi-stage approval processes for deals, discounts, and contracts
                </p>
              </div>
            </div>
            <Button
              onClick={() => setShowCreateDialog(true)}
            >
              <Plus />
              Create Workflow
            </Button>
          </div>

          {/* Stats Summary */}
          <div className="grid grid-cols-5 gap-2 mt-3">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-sm text-gray-600 font-medium">Total Workflows</div>
              <div className="text-xl font-semibold text-gray-900 mt-1">{workflows.length}</div>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-sm text-gray-600 font-medium">Active</div>
              <div className="text-xl font-semibold text-gray-900 mt-1">
                {workflows.filter(wf => wf.active).length}
              </div>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-sm text-gray-600 font-medium flex items-center gap-1">
                <Clock className="h-4 w-4 text-gray-400" />
                Pending
              </div>
              <div className="text-xl font-semibold text-gray-900 mt-1">
                {workflows.reduce((sum, wf) => sum + (Number(wf.pending) || 0), 0)}
              </div>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-sm text-gray-600 font-medium flex items-center gap-1">
                <CheckCircle className="h-4 w-4 text-gray-400" />
                Approved
              </div>
              <div className="text-xl font-semibold text-gray-900 mt-1">
                {workflows.reduce((sum, wf) => sum + (Number(wf.approved) || 0), 0)}
              </div>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-sm text-gray-600 font-medium flex items-center gap-1">
                <XCircle className="h-4 w-4 text-gray-400" />
                Rejected
              </div>
              <div className="text-xl font-semibold text-gray-900 mt-1">
                {workflows.reduce((sum, wf) => sum + (Number(wf.rejected) || 0), 0)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Workflows Grid */}
      <div className="p-3 grid grid-cols-1 lg:grid-cols-2 gap-2">
        {workflows.map((workflow) => (
          <div
            key={workflow.id}
            className={`bg-white rounded-lg border-2 cursor-pointer ${
              workflow.active ? 'border-green-200' : 'border-gray-200'
            } ${selectedWorkflow === workflow.id ? 'ring-2 ring-purple-500' : ''}`}
            onClick={() => setSelectedWorkflow(workflow.id === selectedWorkflow ? null : workflow.id)}
          >
            {/* Workflow Header */}
            <div className="p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-start gap-3">
                  <span className="text-xl">{getTypeIcon(workflow.type)}</span>
                  <div>
                    <h3 className="font-semibold text-gray-900 text-sm">{workflow.name}</h3>
                    <p className="text-sm text-gray-600 mt-1">{workflow.description}</p>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                  workflow.active
                    ? 'bg-green-100 text-green-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {workflow.active ? '● Active' : '○ Inactive'}
                </span>
              </div>

              {/* Conditions */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-2">
                <div className="text-xs font-medium text-blue-700 mb-1">Trigger Conditions:</div>
                <div className="text-sm text-blue-900 font-mono">{formatConditions(workflow.conditions)}</div>
              </div>

              {/* Approval Stages */}
              <div className="space-y-2 mb-2">
                <div className="text-xs font-medium text-gray-700">Approval Stages:</div>
                {(workflow.stages ?? []).map((stage, idx) => (
                  <div key={stage.id} className="flex items-start gap-3">
                    <div className="flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-600 flex items-center justify-center text-xs font-semibold">
                        {idx + 1}
                      </div>
                      {idx < (workflow.stages ?? []).length - 1 && (
                        <div className="w-0.5 h-8 bg-purple-200 my-1"></div>
                      )}
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                      <div className="flex items-center justify-between mb-2">
                        <div className="font-medium text-sm text-gray-900">{stage.name}</div>
                        {stage.autoApprove && (
                          <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs rounded">
                            Auto
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-600">
                        <Users className="w-3 h-3" />
                        <span>{(stage.approvers ?? []).length} approver(s)</span>
                        <span className="text-gray-400">•</span>
                        <span className="capitalize">{stage.approvalType}</span>
                        {stage.escalationHours && (
                          <>
                            <span className="text-gray-400">•</span>
                            <AlertTriangle className="w-3 h-3 text-orange-500" />
                            <span>{stage.escalationHours}h escalation</span>
                          </>
                        )}
                      </div>
                      <div className="mt-2 space-y-1">
                        {(stage.approvers ?? []).map(approver => (
                          <div key={approver.id} className="text-xs text-gray-600 flex items-center gap-2">
                            <div className="w-5 h-5 rounded-full bg-gray-300 flex items-center justify-center text-white text-xs">
                              {(approver.name ?? '').charAt(0)}
                            </div>
                            <span>{approver.name}</span>
                            <span className="text-gray-400">({approver.role})</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Stats */}
              <div className="grid grid-cols-4 gap-2">
                <div className="text-center p-2 bg-gray-50 rounded">
                  <div className="text-base font-semibold text-gray-900">{workflow.totalApprovals}</div>
                  <div className="text-xs text-gray-600">Total</div>
                </div>
                <div className="text-center p-2 bg-orange-50 rounded">
                  <div className="text-base font-semibold text-orange-600">{workflow.pending}</div>
                  <div className="text-xs text-orange-600">Pending</div>
                </div>
                <div className="text-center p-2 bg-green-50 rounded">
                  <div className="text-base font-semibold text-green-600">{workflow.approved}</div>
                  <div className="text-xs text-green-600">Approved</div>
                </div>
                <div className="text-center p-2 bg-red-50 rounded">
                  <div className="text-base font-semibold text-red-600">{workflow.rejected}</div>
                  <div className="text-xs text-red-600">Rejected</div>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="border-t border-gray-200 p-3 bg-gray-50 flex items-center justify-between">
              <div className="text-xs text-gray-500">
                Created: {workflow.createdAt}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleWorkflowStatus(workflow.id)
                  }}
                  className={`p-2 rounded-lg transition-colors ${
                    workflow.active
                      ? 'bg-orange-100 text-orange-600 hover:bg-orange-200'
                      : 'bg-green-100 text-green-600 hover:bg-green-200'
                  }`}
                  title={workflow.active ? 'Pause Workflow' : 'Activate Workflow'}
                >
                  {workflow.active ? (
                    <Pause className="w-4 h-4" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation()
                    setEditing(workflow)
                  }}
                  title="Edit Workflow"
                >
                  <Edit2 />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={(e) => {
                    e.stopPropagation()
                    deleteWorkflow(workflow.id)
                  }}
                  className="text-red-700"
                  title="Delete Workflow"
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {(showCreateDialog || editing) && (
        <ApprovalWorkflowDialog
          initial={editing ?? undefined}
          onClose={() => {
            setShowCreateDialog(false)
            setEditing(null)
          }}
          onSave={saveWorkflow}
        />
      )}
    </div>
  )
}
