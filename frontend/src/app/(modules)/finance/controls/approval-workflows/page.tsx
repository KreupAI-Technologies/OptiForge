'use client'

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { GitBranch, CheckCircle, Clock, User, ArrowRight } from 'lucide-react'
import { FinanceService } from '@/services/finance.service'
import { workflowPendingApprovalService, type PendingApprovalDTO } from '@/services/workflow-pending-approval.service'
import { companyCurrency } from '@/lib/currency';

interface WorkflowRow {
  id: string
  name: string
  levels: number
  type: string
  active: boolean
}

export default function ApprovalWorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadWorkflows = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await FinanceService.getApprovalWorkflows()
      const mapped: WorkflowRow[] = (data || []).map((w: any) => {
        const steps = Array.isArray(w.steps) ? w.steps : []
        return {
          id: String(w.id),
          name: w.name ?? 'Workflow',
          levels: steps.length,
          type: w.documentType ?? 'Sequential',
          active: w.isActive ?? String(w.status ?? '').toLowerCase() === 'active',
        }
      })
      setWorkflows(mapped)
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load workflows')
      setWorkflows([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWorkflows()
  }, [])

  const handleCreate = async (data: any) => {
    try {
      await FinanceService.createApprovalWorkflow(data)
      await loadWorkflows()
    } catch (e) {
      console.error('Failed to create workflow', e)
    }
  }

  const handleUpdate = async (id: string, data: any) => {
    try {
      await FinanceService.updateApprovalWorkflow(id, data)
      await loadWorkflows()
    } catch (e) {
      console.error('Failed to update workflow', e)
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await FinanceService.deleteApprovalWorkflow(id)
      await loadWorkflows()
    } catch (e) {
      console.error('Failed to delete workflow', e)
    }
  }

  const [pendingItems, setPendingItems] = useState<PendingApprovalDTO[]>([])
  const [pendingError, setPendingError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    workflowPendingApprovalService
      .findAll('', { status: 'pending' })
      .then((rows) => {
        if (!cancelled) setPendingItems(rows)
      })
      .catch((e) => {
        if (!cancelled) setPendingError(e instanceof Error ? e.message : 'Failed to load pending approvals')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0
    }).format(amount)
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Approval Workflows</h1>
            <p className="text-gray-600 mt-1">Multi-level approval configuration and management</p>
          </div>
          <Button
            onClick={() => handleCreate({ name: 'New Workflow', documentType: 'invoice', isActive: true, steps: [] })}
          >
            New Workflow
          </Button>
        </div>

        {loading && <p className="text-sm text-gray-500">Loading workflows…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!loading && workflows.length === 0 && (
          <p className="text-sm text-gray-500">No workflows found.</p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          {workflows.map((workflow) => (
            <div key={workflow.id} className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-start justify-between mb-2">
                <GitBranch className="h-4 w-4 text-green-600" />
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${workflow.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                  {workflow.active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <h3 className="font-semibold text-gray-900 mb-2">{workflow.name}</h3>
              <div className="space-y-1 text-sm text-gray-600">
                <p>Type: {workflow.type}</p>
                <p>Levels: {workflow.levels}</p>
              </div>
              <div className="flex gap-2 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleUpdate(workflow.id, { isActive: !workflow.active })}
                >
                  {workflow.active ? 'Deactivate' : 'Activate'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDelete(workflow.id)}
                  className="text-red-700"
                >
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Pending Approvals</h2>
          </div>
          <div className="p-3 space-y-2">
            {pendingError && <p className="text-sm text-red-600">{pendingError}</p>}
            {!pendingError && pendingItems.length === 0 && (
              <p className="text-sm text-gray-500">Nothing is waiting for approval.</p>
            )}
            {pendingItems.map((item) => (
              <div key={item.id} className="border-2 border-gray-200 rounded-lg p-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-semibold text-gray-900">{item.title}</h3>
                    <p className="text-sm text-gray-600">{item.referenceNo}, submitted by {item.requestedBy}</p>
                    {item.amount != null && (
                      <p className="text-base font-semibold text-blue-600 mt-1">{formatCurrency(Number(item.amount) || 0)}</p>
                    )}
                  </div>
                  <span className="px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs font-medium">
                    Level {(Number(item.currentStep) || 1)}/{(Number(item.totalSteps) || 1)}
                  </span>
                </div>

                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-4 w-4 text-gray-400" />
                  <span className="text-sm text-gray-600">Waiting at: <span className="font-semibold">{item.step}</span></span>
                </div>

                <div className="flex items-center gap-2">
                  {Array.from({ length: (Number(item.totalSteps) || 1) }).map((_, idx) => (
                    <div key={idx} className="flex items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        idx < (Number(item.currentStep) || 1) - 1 ? 'bg-green-500' :
                        idx === (Number(item.currentStep) || 1) - 1 ? 'bg-yellow-500' :
                        'bg-gray-300'
                      }`}>
                        {idx < (Number(item.currentStep) || 1) - 1 ? (
                          <CheckCircle className="h-4 w-4 text-white" />
                        ) : idx === (Number(item.currentStep) || 1) - 1 ? (
                          <Clock className="h-4 w-4 text-white" />
                        ) : (
                          <User className="h-4 w-4 text-white" />
                        )}
                      </div>
                      {idx < (Number(item.totalSteps) || 1) - 1 && <ArrowRight className="h-4 w-4 mx-2 text-gray-400" />}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
