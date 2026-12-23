'use client'

import { Button } from '@/components/ui/button';
import { percentOf, percentText } from '@/lib/date-text';
import { useState } from 'react'
import { X, TrendingUp, Package, AlertTriangle, CheckCircle, Clock, User, FileText } from 'lucide-react'

interface InProgressWorkOrder {
  id: string
  workOrderNumber: string
  productName: string
  quantity: number
  unit: string
  produced: number
  rejected: number
  completionPercentage: number
  currentStation: string
}

interface UpdateProgressModalProps {
  isOpen: boolean
  onClose: () => void
  workOrder: InProgressWorkOrder | null
  onUpdate: (updateData: any) => void
}

export function UpdateProgressModal({ isOpen, onClose, workOrder, onUpdate }: UpdateProgressModalProps) {
  const [formData, setFormData] = useState({
    produced: workOrder?.produced.toString() || '0',
    rejected: workOrder?.rejected.toString() || '0',
    currentStation: workOrder?.currentStation || '',
    notes: '',
    issues: '',
    qualityCheckPassed: true,
    nextStation: '',
  })

  const handleSubmit = () => {
    const totalProduced = parseInt(formData.produced) || 0
    const totalRejected = parseInt(formData.rejected) || 0
    const completedQty = totalProduced + totalRejected
    const newCompletionPercentage = workOrder ? percentOf(completedQty, workOrder.quantity) : 0

    const updateData = {
      ...formData,
      produced: totalProduced,
      rejected: totalRejected,
      completionPercentage: newCompletionPercentage,
      updatedAt: new Date().toISOString(),
    }

    onUpdate(updateData)
    onClose()
  }

  if (!isOpen || !workOrder) return null

  const remaining = workOrder.quantity - (parseInt(formData.produced) + parseInt(formData.rejected))
  const successRate = parseInt(formData.produced) > 0
    ? percentText(parseInt(formData.produced), parseInt(formData.produced) + parseInt(formData.rejected), 1)
    : '0.0'

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" onClick={onClose}>
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="px-3 py-2 flex items-center justify-between sticky top-0 z-10 bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <TrendingUp className="h-4 w-4" />
            <div>
              <h2 className="text-base font-semibold">Update Production Progress</h2>
              <p className="text-sm text-gray-600">{workOrder.workOrderNumber}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-green-700 p-1 rounded">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          {/* Work Order Info */}
          <div className="mb-2 bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start gap-3">
              <Package className="h-4 w-4 text-blue-600 mt-1" />
              <div className="flex-1">
                <h3 className="font-semibold text-gray-900">{workOrder.productName}</h3>
                <div className="text-sm text-gray-600 mt-1">
                  Target Quantity: <span className="font-medium">{workOrder.quantity} {workOrder.unit}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Current Progress Summary */}
          <div className="mb-2 grid grid-cols-3 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xs text-gray-600 mb-1">Current Produced</div>
              <div className="text-xl font-semibold text-gray-900">{workOrder.produced}</div>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xs text-gray-600 mb-1">Current Rejected</div>
              <div className="text-xl font-semibold text-gray-900">{workOrder.rejected}</div>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="text-xs text-gray-600 mb-1">Remaining</div>
              <div className="text-xl font-semibold text-gray-900">{workOrder.quantity - (workOrder.produced + workOrder.rejected)}</div>
            </div>
          </div>

          {/* Update Form */}
          <div className="space-y-2 mb-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Total Produced <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={formData.produced}
                  onChange={(e) => setFormData({ ...formData, produced: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  min="0"
                  max={workOrder.quantity}
                />
                <div className="text-xs text-gray-500 mt-1">
                  Previously: {workOrder.produced}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Total Rejected <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={formData.rejected}
                  onChange={(e) => setFormData({ ...formData, rejected: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  min="0"
                />
                <div className="text-xs text-gray-500 mt-1">
                  Previously: {workOrder.rejected}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Current Station</label>
              <select
                value={formData.currentStation}
                onChange={(e) => setFormData({ ...formData, currentStation: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="Cutting & Sizing">Cutting & Sizing</option>
                <option value="Welding">Welding</option>
                <option value="Assembly">Assembly</option>
                <option value="Polishing & Finishing">Polishing & Finishing</option>
                <option value="Painting">Painting</option>
                <option value="Quality Inspection">Quality Inspection</option>
                <option value="Packaging">Packaging</option>
                <option value="Final QC">Final QC</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Next Station</label>
              <input
                type="text"
                value={formData.nextStation}
                onChange={(e) => setFormData({ ...formData, nextStation: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="e.g., Quality Inspection"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Progress Notes</label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={3}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter progress notes, achievements, or observations..."
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Issues or Blockers (if any)</label>
              <textarea
                value={formData.issues}
                onChange={(e) => setFormData({ ...formData, issues: e.target.value })}
                rows={2}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Report any issues, quality problems, or blockers..."
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="qualityCheck"
                checked={formData.qualityCheckPassed}
                onChange={(e) => setFormData({ ...formData, qualityCheckPassed: e.target.checked })}
                className="w-4 h-4 text-green-600 rounded"
              />
              <label htmlFor="qualityCheck" className="text-sm text-gray-700">
                Quality check passed for current batch
              </label>
            </div>
          </div>

          {/* Updated Metrics */}
          <div className="mb-2 bg-gray-50 border border-gray-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Updated Metrics</h3>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <div className="text-gray-600">Remaining</div>
                <div className="font-semibold text-gray-900">{remaining} {workOrder.unit}</div>
              </div>
              <div>
                <div className="text-gray-600">Success Rate</div>
                <div className="font-semibold text-green-900">{successRate}%</div>
              </div>
              <div>
                <div className="text-gray-600">Completion</div>
                <div className="font-semibold text-blue-900">
                  {percentOf(parseInt(formData.produced) + parseInt(formData.rejected), workOrder.quantity)}%
                </div>
              </div>
            </div>
          </div>

          {/* Alerts */}
          {parseInt(formData.rejected) > workOrder.rejected && (
            <div className="mb-2 bg-orange-50 border border-orange-200 rounded-lg p-3">
              <div className="flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-orange-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-orange-900">Increased Rejection Rate</p>
                  <p className="text-xs text-orange-700 mt-1">
                    Rejection count has increased. Please document the quality issues above.
                  </p>
                </div>
              </div>
            </div>
          )}

          {remaining <= 0 && (
            <div className="mb-2 bg-green-50 border border-green-200 rounded-lg p-3">
              <div className="flex items-start gap-2">
                <CheckCircle className="h-4 w-4 text-green-600 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-green-900">Work Order Complete!</p>
                  <p className="text-xs text-green-700 mt-1">
                    Target quantity reached. Work order will be moved to completed status.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
            >
              <TrendingUp />
              Update Progress
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
