'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { X, Save, BarChart3, Layers } from 'lucide-react';
import { compactMoney, companyCurrency } from '@/lib/currency';

interface AggregatePlan {
  id: string
  planNumber: string
  planName: string
  planningPeriod: string
  startDate: string
  endDate: string
  status: 'draft' | 'active' | 'approved' | 'archived'
  createdBy: string
  createdDate: string
}

/** Costs and staffing the server works the monthly figures out with. */
export interface PlanRates {
  unitsPerWorker?: number
  startingWorkers?: number
  regularCostPerUnit?: number
  overtimeCostPerUnit?: number
  subcontractCostPerUnit?: number
  holdingCostPerUnit?: number
  hiringCostPerWorker?: number
  layoffCostPerWorker?: number
}

const RATE_FIELDS: Array<[keyof PlanRates, string]> = [
  ['regularCostPerUnit', 'Regular time cost per unit'],
  ['overtimeCostPerUnit', 'Overtime cost per unit'],
  ['subcontractCostPerUnit', 'Subcontract cost per unit'],
  ['holdingCostPerUnit', 'Stock cost per unit and month'],
  ['unitsPerWorker', 'Units per worker and month'],
  ['startingWorkers', 'Workers at the start'],
  ['hiringCostPerWorker', 'Hiring cost per worker'],
  ['layoffCostPerWorker', 'Layoff cost per worker'],
]

interface MonthlyPlanInput {
  month: string
  forecastedDemand: number
  regularTimeCapacity: number
  overtimeCapacity: number
  inventoryTarget: number
}

/** What the plan form sends: the header fields and one entry per period, as the plan stores them. */
export interface AggregatePlanInput extends Partial<AggregatePlan> {
  planningStrategy?: string
  rates?: PlanRates
  periodData?: Array<{
    period: string
    demand: number
    production: number
    inventory: number
    regularTimeCapacity: number
    overtimeCapacity: number
  }>
}

interface NewPlanModalProps {
  isOpen: boolean
  onClose: () => void
  plan?: (AggregatePlan & {
    planningStrategy?: string
    rates?: PlanRates | null
    months?: Array<{ month: string; forecastedDemand: number; regularTimeCapacity: number; overtimeCapacity: number; endingInventory: number }>
  }) | null
  /** What went wrong with the last save. */
  error?: string | null
  /** Closes the form itself once the plan is saved. */
  onSave: (data: AggregatePlanInput) => void
}

interface ComparedPlan {
  id: string
  planNumber: string
  planName: string
  planningStrategy?: string
  planCost?: number
  planOvertimeCost?: number
  currency?: string
  months: Array<{ forecastedDemand: number; productionPlan: number; endingInventory: number }>
}

interface ScenarioComparisonModalProps {
  isOpen: boolean
  onClose: () => void
  plans: ComparedPlan[]
  currentPlanId: string
}

const NO_MONTH = { forecastedDemand: 0, regularTimeCapacity: 0, overtimeCapacity: 0, inventoryTarget: 0 }
const emptyMonths = (): MonthlyPlanInput[] => [1, 2, 3].map((n) => ({ month: `Month ${n}`, ...NO_MONTH }))
const formOf = (plan?: NewPlanModalProps['plan']) => ({
  planNumber: plan?.planNumber || '',
  planName: plan?.planName || '',
  planningPeriod: plan?.planningPeriod || '',
  startDate: plan?.startDate || '',
  endDate: plan?.endDate || '',
  status: plan?.status || 'draft',
  planningStrategy: plan?.planningStrategy || 'hybrid',
})

export function NewPlanModal({ isOpen, onClose, plan, onSave, error }: NewPlanModalProps) {
  const [formData, setFormData] = useState(() => formOf(plan))
  const [monthlyPlans, setMonthlyPlans] = useState<MonthlyPlanInput[]>(emptyMonths)
  const [rates, setRates] = useState<PlanRates>({})

  // Opened again, for this plan or another: start from what is stored.
  useEffect(() => {
    if (!isOpen) return
    setFormData(formOf(plan))
    setRates(plan?.rates ?? {})
    setMonthlyPlans(
      plan?.months?.length
        ? plan.months.map((m) => ({
            month: m.month,
            forecastedDemand: m.forecastedDemand,
            regularTimeCapacity: m.regularTimeCapacity,
            overtimeCapacity: m.overtimeCapacity,
            inventoryTarget: m.endingInventory,
          }))
        : emptyMonths(),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, plan?.id])

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const filled = monthlyPlans.filter((m) => m.forecastedDemand > 0 || m.regularTimeCapacity > 0 || m.inventoryTarget > 0)
    onSave({
      ...formData,
      ...(filled.length > 0
        ? {
            periodData: filled.map((m, i) => ({
              period: m.month,
              demand: m.forecastedDemand,
              // Make what is sold, plus what the stock target adds to the period before.
              production: Math.max(0, m.forecastedDemand + m.inventoryTarget - (i > 0 ? filled[i - 1].inventoryTarget : 0)),
              inventory: m.inventoryTarget,
              regularTimeCapacity: m.regularTimeCapacity,
              overtimeCapacity: m.overtimeCapacity,
            })),
          }
        : {}),
      ...(Object.values(rates).some((v) => Number(v) > 0) ? { rates } : {}),
    })
  }

  const updateMonthlyPlan = (index: number, field: keyof MonthlyPlanInput, value: string | number) => {
    const updated = [...monthlyPlans]
    updated[index] = { ...updated[index], [field]: value }
    setMonthlyPlans(updated)
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" onClick={onClose}>
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="px-3 py-2 flex items-center justify-between sticky top-0 z-10 bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Layers className="h-4 w-4" />
            <h2 className="text-base font-semibold">
              {plan ? 'Edit Aggregate Plan' : 'New Aggregate Plan'}
            </h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-blue-800 p-1 rounded">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-3">
          {/* Plan Information */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              Plan Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Number *</label>
                <input
                  type="text"
                  value={formData.planNumber}
                  onChange={(e) => setFormData({ ...formData, planNumber: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="AP-2025-Q4"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Planning Period *</label>
                <input
                  type="text"
                  value={formData.planningPeriod}
                  onChange={(e) => setFormData({ ...formData, planningPeriod: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Q4 2025"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Name *</label>
                <input
                  type="text"
                  value={formData.planName}
                  onChange={(e) => setFormData({ ...formData, planName: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Q4 2025 Aggregate Production Plan - Kitchen Products"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Date *</label>
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Date *</label>
                <input
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="approved">Approved</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Strategy</label>
                <select
                  value={formData.planningStrategy}
                  onChange={(e) => setFormData({ ...formData, planningStrategy: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="level">Level (steady output)</option>
                  <option value="chase">Chase (follow demand)</option>
                  <option value="hybrid">Hybrid (mix of both)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Costs and staffing */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-700 mb-1">Costs and staffing</h3>
            <p className="text-xs text-gray-500 mb-2">
              The plan uses these to split each month over regular time, overtime and subcontracting, and to work out workers and costs. Amounts are in {companyCurrency()}.
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {RATE_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={`rate-${key}`} className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                  <input
                    id={`rate-${key}`}
                    type="number"
                    min="0"
                    step="any"
                    value={rates[key] ?? ''}
                    onChange={(e) => setRates({ ...rates, [key]: e.target.value === '' ? undefined : Number(e.target.value) })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Monthly Planning Parameters */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              Monthly Planning Parameters
            </h3>
            <div className="overflow-x-auto">
              <table className="of-table rounded-lg">
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="text-right">Forecasted Demand</th>
                    <th className="text-right">Regular Capacity</th>
                    <th className="text-right">Overtime Capacity</th>
                    <th className="text-right">Inventory Target</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyPlans.map((month, idx) => (
                    <tr key={idx}>
                      <td>
                        <input
                          type="text"
                          value={month.month}
                          onChange={(e) => updateMonthlyPlan(idx, 'month', e.target.value)}
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Oct 2025"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={month.forecastedDemand}
                          onChange={(e) => updateMonthlyPlan(idx, 'forecastedDemand', Number(e.target.value))}
                          className="h-8 w-full text-right rounded border border-gray-300 px-2 text-sm"
                          min="0"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={month.regularTimeCapacity}
                          onChange={(e) => updateMonthlyPlan(idx, 'regularTimeCapacity', Number(e.target.value))}
                          className="h-8 w-full text-right rounded border border-gray-300 px-2 text-sm"
                          min="0"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={month.overtimeCapacity}
                          onChange={(e) => updateMonthlyPlan(idx, 'overtimeCapacity', Number(e.target.value))}
                          className="h-8 w-full text-right rounded border border-gray-300 px-2 text-sm"
                          min="0"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={month.inventoryTarget}
                          onChange={(e) => updateMonthlyPlan(idx, 'inventoryTarget', Number(e.target.value))}
                          className="h-8 w-full text-right rounded border border-gray-300 px-2 text-sm"
                          min="0"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setMonthlyPlans([...monthlyPlans, { month: `Month ${monthlyPlans.length + 1}`, forecastedDemand: 0, regularTimeCapacity: 0, overtimeCapacity: 0, inventoryTarget: 0 }])}
              >
                + Add Month
              </Button>
              {monthlyPlans.length > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  onClick={() => setMonthlyPlans(monthlyPlans.slice(0, -1))}
                  className="text-red-700"
                >
                  - Remove Last Month
                </Button>
              )}
            </div>
          </div>


          {error && <div className="mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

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
              type="submit"
            >
              <Save />
              {plan ? 'Update Plan' : 'Create Plan'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

/** The stored aggregate plans side by side: demand, production, stock and cost of each. */
export function ScenarioComparisonModal({ isOpen, onClose, plans, currentPlanId }: ScenarioComparisonModalProps) {
  if (!isOpen) return null

  const rows = plans.map((plan) => {
    const sum = (pick: (m: ComparedPlan['months'][number]) => number) =>
      plan.months.reduce((total, m) => total + (Number(pick(m)) || 0), 0)
    const production = sum((m) => m.productionPlan)
    const cost = Number(plan.planCost) || 0
    return {
      plan,
      demand: sum((m) => m.forecastedDemand),
      production,
      averageStock: plan.months.length ? Math.round(sum((m) => m.endingInventory) / plan.months.length) : 0,
      cost,
      costPerUnit: production > 0 ? cost / production : 0,
    }
  })
  const unitCosts = rows.map((r) => r.costPerUnit).filter((c) => c > 0)
  const lowestUnitCost = unitCosts.length > 1 ? Math.min(...unitCosts) : null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3" onClick={onClose}>
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="px-3 py-2 flex items-center justify-between sticky top-0 z-10 bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <BarChart3 className="h-4 w-4" />
            <h2 className="text-base font-semibold">Compare plans</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="p-3">
          <DataGrid emptyText="No aggregate plans yet.">
            <thead>
              <tr>
                <th>Plan</th>
                <th>Strategy</th>
                <th className="text-right">Demand</th>
                <th className="text-right">Production</th>
                <th className="text-right">Average stock</th>
                <th className="text-right">Overtime cost</th>
                <th className="text-right">Total cost</th>
                <th className="text-right">Cost per unit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.plan.id} className={r.plan.id === currentPlanId ? 'bg-blue-50' : ''}>
                  <td>
                    <div className="font-medium text-gray-900">{r.plan.planNumber}</div>
                    <div className="text-xs text-gray-500">{r.plan.planName}</div>
                  </td>
                  <td className="capitalize">{r.plan.planningStrategy || '-'}</td>
                  <td className="text-right">{r.demand.toLocaleString()}</td>
                  <td className="text-right">{r.production.toLocaleString()}</td>
                  <td className="text-right">{r.averageStock.toLocaleString()}</td>
                  <td className="text-right">{compactMoney(Number(r.plan.planOvertimeCost) || 0, r.plan.currency)}</td>
                  <td className="text-right font-medium text-gray-900">{compactMoney(r.cost, r.plan.currency)}</td>
                  <td className={`text-right ${r.costPerUnit === lowestUnitCost ? 'font-semibold text-green-700' : ''}`}>
                    {r.costPerUnit > 0 ? compactMoney(r.costPerUnit, r.plan.currency) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
        <div className="border-t border-gray-200 px-3 py-2 flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}
