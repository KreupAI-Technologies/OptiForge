'use client'

import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import { useState } from 'react'
import {
  X,
  Banknote,
  TrendingDown,
  AlertCircle,
  Target,
  Edit,
  Download,
  Bell,
  BarChart3,
  Activity,
  CheckCircle,
  Info,
  FileText,
  Percent,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

// ==================== TYPES ====================

export interface BudgetData {
  id?: string
  category?: string
  department?: string
  budgetAmount?: number
  spentAmount?: number
  committedAmount?: number
  availableAmount?: number
  utilizationPercent?: number
  variance?: number
  variancePercent?: number
  period?: string
  owner?: string
  status?: 'healthy' | 'warning' | 'critical' | 'overspent'
  lastModified?: string
  adjustments?: BudgetAdjustment[]
}

export interface BudgetAdjustment {
  date: string
  by: string
  from: number
  to: number
  reason: string
}

interface BudgetModalProps {
  isOpen: boolean
  onClose: () => void
  budget?: BudgetData
  onSubmit?: (data: any) => void
}

// ==================== VIEW BUDGET DETAILS MODAL ====================

export function ViewBudgetDetailsModal({ isOpen, onClose, budget }: BudgetModalProps) {
  if (!isOpen) return null

  const utilizationColor = (percent: number) => {
    if (percent >= 95) return 'text-red-600'
    if (percent >= 85) return 'text-orange-600'
    if (percent >= 75) return 'text-yellow-600'
    return 'text-green-600'
  }

  const statusBadge = (status?: string) => {
    const badges = {
      healthy: 'bg-green-100 text-green-800 border-green-300',
      warning: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      critical: 'bg-orange-100 text-orange-800 border-orange-300',
      overspent: 'bg-red-100 text-red-800 border-red-300'
    }
    return badges[status as keyof typeof badges] || badges.healthy
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Budget Details</h2>
              <p className="text-gray-600 text-sm">{budget?.category} - {budget?.period}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3 space-y-2">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center gap-2 mb-2">
                <Target className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-600">Total Budget</span>
              </div>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{budget?.budgetAmount?.toLocaleString()}</p>
              <p className="text-xs text-gray-600 mt-1">{budget?.period}</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center gap-2 mb-2">
                <TrendingDown className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-600">Spent</span>
              </div>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{budget?.spentAmount?.toLocaleString()}</p>
              <p className="text-xs text-gray-600 mt-1">
                {((budget?.spentAmount || 0) / (budget?.budgetAmount || 1) * 100).toFixed(1)}% of budget
              </p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center gap-2 mb-2">
                <Activity className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-600">Committed</span>
              </div>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{budget?.committedAmount?.toLocaleString()}</p>
              <p className="text-xs text-gray-600 mt-1">Pending obligations</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center gap-2 mb-2">
                <CheckCircle className="h-4 w-4 text-gray-400" />
                <span className="text-sm font-medium text-gray-600">Available</span>
              </div>
              <p className="text-xl font-semibold text-gray-900">{currencySign()}{budget?.availableAmount?.toLocaleString()}</p>
              <p className="text-xs text-gray-600 mt-1">
                {((budget?.availableAmount || 0) / (budget?.budgetAmount || 1) * 100).toFixed(1)}% remaining
              </p>
            </div>
          </div>

          {/* Utilization Progress */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Budget Utilization</h3>
              <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${statusBadge(budget?.status)}`}>
                {budget?.status?.toUpperCase()}
              </span>
            </div>
            <div className="space-y-2">
              <div>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-600">Overall Utilization</span>
                  <span className={`font-semibold ${utilizationColor(budget?.utilizationPercent || 0)}`}>
                    {budget?.utilizationPercent?.toFixed(1)}%
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-4">
                  <div
                    className={`h-4 rounded-full ${
                      (budget?.utilizationPercent || 0) >= 95 ? 'bg-red-600' :
                      (budget?.utilizationPercent || 0) >= 85 ? 'bg-orange-600' :
                      (budget?.utilizationPercent || 0) >= 75 ? 'bg-amber-600' :
                      'bg-green-600'
                    }`}
                    style={{ width: `${Math.min(budget?.utilizationPercent || 0, 100)}%` }}
                  />
                </div>
              </div>

              {/* Breakdown */}
              <div className="grid grid-cols-3 gap-2 pt-3 border-t">
                <div>
                  <div className="text-xs text-gray-600 mb-1">Spent</div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-red-500 rounded"></div>
                    <span className="text-sm font-medium text-gray-900">
                      {currencySign()}{budget?.spentAmount?.toLocaleString()}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-600 mb-1">Committed</div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-orange-500 rounded"></div>
                    <span className="text-sm font-medium text-gray-900">
                      {currencySign()}{budget?.committedAmount?.toLocaleString()}
                    </span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-gray-600 mb-1">Available</div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-green-500 rounded"></div>
                    <span className="text-sm font-medium text-gray-900">
                      {currencySign()}{budget?.availableAmount?.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Budget Information */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                <Info className="w-4 h-4" />
                Budget Information
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Category:</span>
                  <span className="font-medium text-gray-900">{budget?.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Department:</span>
                  <span className="font-medium text-gray-900">{budget?.department}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Budget Owner:</span>
                  <span className="font-medium text-gray-900">{budget?.owner}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Period:</span>
                  <span className="font-medium text-gray-900">{budget?.period}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Last Updated:</span>
                  <span className="font-medium text-gray-900">{budget?.lastModified}</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <h4 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Variance Analysis
              </h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Variance Amount:</span>
                  <span className={`font-semibold ${(budget?.variance || 0) < 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {(budget?.variance || 0) < 0 ? '-' : '+'}{currencySign()}{Math.abs(budget?.variance || 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-600">Variance %:</span>
                  <span className={`font-semibold ${(budget?.variancePercent || 0) < 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {(budget?.variancePercent || 0) < 0 ? '' : '+'}{budget?.variancePercent?.toFixed(1)}%
                  </span>
                </div>
                <div className="pt-2 border-t">
                  <div className={`p-3 rounded-lg ${
                    (budget?.variance || 0) < 0 ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
                  }`}>
                    <p className={`text-xs ${(budget?.variance || 0) < 0 ? 'text-green-700' : 'text-red-700'}`}>
                      {(budget?.variance || 0) < 0
                        ? `Under budget by ${currencySign()}${Math.abs(budget?.variance || 0).toLocaleString()}. Good budget management.`
                        : `Over budget by ${currencySign()}${Math.abs(budget?.variance || 0).toLocaleString()}. Review spending immediately.`
                      }
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Action Required */}
          {(budget?.status === 'critical' || budget?.status === 'overspent') && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-3">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-red-900">Action Required</h4>
                <p className="text-sm text-red-700 mt-1">
                  This budget line is {budget?.status === 'overspent' ? 'overspent' : 'critically low'}.
                  Immediate action is required to prevent overspending or request budget adjustment.
                </p>
              </div>
            </div>
          )}

          {!!budget?.adjustments?.length && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Changes of the amount</h3>
              <ul className="space-y-1 text-sm text-gray-700">
                {budget.adjustments.map((a, i) => (
                  <li key={i}>
                    {dateText(a.date)}: {currencySign()}{a.from.toLocaleString()} to {currencySign()}{a.to.toLocaleString()} by {a.by}. {a.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Close Button */}
          <div className="flex justify-end pt-3 border-t">
            <Button
              onClick={onClose}
            >
              Close
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== ADJUST BUDGET MODAL ====================

export function AdjustBudgetModal({ isOpen, onClose, budget, onSubmit }: BudgetModalProps) {
  const [adjustmentType, setAdjustmentType] = useState<'increase' | 'decrease'>('increase')
  const [adjustmentAmount, setAdjustmentAmount] = useState('')
  const [adjustmentPercent, setAdjustmentPercent] = useState('')
  const [useAmount, setUseAmount] = useState(true)
  const [reason, setReason] = useState('')

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const newBudget = useAmount
      ? (budget?.budgetAmount || 0) + (adjustmentType === 'increase' ? 1 : -1) * parseFloat(adjustmentAmount)
      : (budget?.budgetAmount || 0) * (1 + (adjustmentType === 'increase' ? 1 : -1) * parseFloat(adjustmentPercent) / 100)

    onSubmit?.({
      adjustmentType,
      adjustmentAmount: useAmount ? parseFloat(adjustmentAmount) : null,
      adjustmentPercent: !useAmount ? parseFloat(adjustmentPercent) : null,
      newBudget,
      reason
    })
  }

  const calculatedNewBudget = useAmount
    ? (budget?.budgetAmount || 0) + (adjustmentType === 'increase' ? 1 : -1) * (parseFloat(adjustmentAmount) || 0)
    : (budget?.budgetAmount || 0) * (1 + (adjustmentType === 'increase' ? 1 : -1) * (parseFloat(adjustmentPercent) || 0) / 100)

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Adjust Budget</h2>
              <p className="text-gray-600 text-sm">{budget?.category} - {budget?.period}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-2">
          {/* Current Budget Info */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-purple-900 mb-2">Current Budget Status</h3>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <span className="text-gray-600">Current Budget:</span>
                <p className="font-semibold text-gray-900 text-base">{currencySign()}{budget?.budgetAmount?.toLocaleString()}</p>
              </div>
              <div>
                <span className="text-gray-600">Spent:</span>
                <p className="font-medium text-gray-900">{currencySign()}{budget?.spentAmount?.toLocaleString()}</p>
              </div>
              <div>
                <span className="text-gray-600">Available:</span>
                <p className="font-medium text-gray-900">{currencySign()}{budget?.availableAmount?.toLocaleString()}</p>
              </div>
            </div>
          </div>

          {/* Adjustment Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Adjustment Type <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex items-center justify-center p-3 border-2 rounded-lg cursor-pointer ${
                  adjustmentType === 'increase'
                    ? 'border-green-600 bg-green-50'
                    : 'border-gray-200 hover:border-green-300'
                }`}
              >
                <input
                  type="radio"
                  value="increase"
                  checked={adjustmentType === 'increase'}
                  onChange={(e) => setAdjustmentType(e.target.value as 'increase')}
                  className="sr-only"
                />
                <div className="text-center">
                  <ArrowUpRight className="w-5 h-5 mb-2 text-green-600" />
                  <span className="text-sm font-medium text-gray-900">Increase Budget</span>
                </div>
              </label>

              <label
                className={`flex items-center justify-center p-3 border-2 rounded-lg cursor-pointer ${
                  adjustmentType === 'decrease'
                    ? 'border-red-600 bg-red-50'
                    : 'border-gray-200 hover:border-red-300'
                }`}
              >
                <input
                  type="radio"
                  value="decrease"
                  checked={adjustmentType === 'decrease'}
                  onChange={(e) => setAdjustmentType(e.target.value as 'decrease')}
                  className="sr-only"
                />
                <div className="text-center">
                  <ArrowDownRight className="w-5 h-5 mb-2 text-red-600" />
                  <span className="text-sm font-medium text-gray-900">Decrease Budget</span>
                </div>
              </label>
            </div>
          </div>

          {/* Adjustment Amount/Percent */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <label className="text-sm font-medium text-gray-700">
                Adjustment Value <span className="text-red-500">*</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUseAmount(true)}
                  className={`px-3 py-1 text-xs rounded ${
                    useAmount ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  Amount ({currencySign()})
                </button>
                <button
                  type="button"
                  onClick={() => setUseAmount(false)}
                  className={`px-3 py-1 text-xs rounded ${
                    !useAmount ? 'bg-purple-600 text-white' : 'bg-gray-200 text-gray-700'
                  }`}
                >
                  Percentage (%)
                </button>
              </div>
            </div>

            {useAmount ? (
              <div className="relative">
                <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="number"
                  value={adjustmentAmount}
                  onChange={(e) => setAdjustmentAmount(e.target.value)}
                  required
                  min="0"
                  step="0.01"
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter amount"
                />
              </div>
            ) : (
              <div className="relative">
                <Percent className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="number"
                  value={adjustmentPercent}
                  onChange={(e) => setAdjustmentPercent(e.target.value)}
                  required
                  min="0"
                  max="100"
                  step="0.1"
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter percentage"
                />
              </div>
            )}
          </div>

          {/* Calculated New Budget */}
          {(adjustmentAmount || adjustmentPercent) && (
            <div className={`rounded-lg p-3 border-2 ${
              adjustmentType === 'increase'
                ? 'bg-green-50 border-green-300'
                : 'bg-red-50 border-red-300'
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm text-gray-600">New Budget Amount:</span>
                  <p className={`text-xl font-semibold ${
                    adjustmentType === 'increase' ? 'text-green-700' : 'text-red-700'
                  }`}>
                    {currencySign()}{calculatedNewBudget.toLocaleString()}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-sm text-gray-600">Change:</span>
                  <p className={`text-xl font-semibold ${
                    adjustmentType === 'increase' ? 'text-green-700' : 'text-red-700'
                  }`}>
                    {adjustmentType === 'increase' ? '+' : '-'}
                    {currencySign()}{(useAmount ? parseFloat(adjustmentAmount || '0') : Math.abs((budget?.budgetAmount || 0) - calculatedNewBudget)).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Reason for Adjustment */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Justification / Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              required
              className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              placeholder="Explain the reason for this budget adjustment..."
            />
            <p className="text-xs text-gray-500 mt-1">The new amount applies at once; the reason stays in the budget's history.</p>
          </div>

          {/* Warning for Decreases */}
          {adjustmentType === 'decrease' && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 flex gap-3">
              <AlertCircle className="w-4 h-4 text-orange-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h4 className="text-sm font-semibold text-orange-900">Budget Decrease Warning</h4>
                <p className="text-sm text-orange-700 mt-1">
                  Decreasing the budget may affect planned purchases and commitments.
                  Ensure all stakeholders are notified and committed amounts are reviewed.
                </p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1"
            >
              <Edit />
              Adjust Budget
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ==================== BUDGET FORECAST MODAL ====================

export function BudgetForecastModal({ isOpen, onClose, budget }: BudgetModalProps) {
  const [furtherSpend, setFurtherSpend] = useState('')
  const [includeCommitments, setIncludeCommitments] = useState(true)

  if (!isOpen) return null

  const amount = (v: number) => `${currencySign()}${v.toLocaleString()}`
  const total = Number(budget?.budgetAmount) || 0
  const spent = Number(budget?.spentAmount) || 0
  const committed = Number(budget?.committedAmount) || 0
  const projected = spent + (includeCommitments ? committed : 0) + (Number(furtherSpend) || 0)
  const left = total - projected

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-xl max-h-[90vh] overflow-y-auto">
        <div className="px-3 py-2 flex items-center justify-between border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Budget forecast: {budget?.category}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="p-3 space-y-3">
          <dl className="grid grid-cols-3 gap-2 text-sm">
            {[
              ['Budget', total],
              ['Spent to date', spent],
              ['Committed', committed],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-lg border border-gray-200 px-3 py-2">
                <dt className="text-gray-600">{label}</dt>
                <dd className="text-base font-semibold text-gray-900">{amount(Number(value))}</dd>
              </div>
            ))}
          </dl>
          <label className="block text-sm font-medium text-gray-700">
            Further spend you expect in this period
            <input
              type="number"
              min={0}
              value={furtherSpend}
              onChange={(e) => setFurtherSpend(e.target.value)}
              className="mt-1 h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-gray-900">
            <input
              type="checkbox"
              checked={includeCommitments}
              onChange={(e) => setIncludeCommitments(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            Count committed purchase orders as spent
          </label>
          <div className="rounded-lg border border-gray-200 px-3 py-2 text-sm">
            <p className="text-gray-600">Projected total</p>
            <p className="text-xl font-semibold text-gray-900">
              {amount(projected)} ({percentText(projected, total, 0)}% of budget)
            </p>
            <p className={left >= 0 ? 'text-green-700' : 'text-red-700'}>
              {left >= 0 ? `${amount(left)} under budget` : `${amount(-left)} over budget`}
            </p>
          </div>
        </div>
        <div className="flex justify-end border-t border-gray-200 px-3 py-2">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}
