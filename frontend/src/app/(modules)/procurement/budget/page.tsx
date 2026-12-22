'use client'

import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import {
  AlertTriangle, BarChart3, CheckCircle, DollarSign, Download, Edit, Info, Plus, RefreshCw, Target, Trash2, TrendingUp, XCircle,
} from 'lucide-react'
import { procurementOperationsService, ProcurementBudget } from '@/services/procurement-operations.service'
import { exportToCsv } from '@/lib/export'

/**
 * Procurement budgets per department (and optionally per category) and fiscal
 * year. Approved purchase orders commit against their department's budget;
 * closing an order moves what was received to "spent" (see the backend
 * budget-commitment.ts). Committed and spent are maintained by the system;
 * here the budget amount is set.
 */

const num = (v: unknown) => Number(v) || 0
const currentYear = String(new Date().getFullYear())
const inr = (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v)

interface Row {
  id: string
  name: string
  budgetType: string
  fiscalYear: string
  budget: number
  spent: number
  committed: number
  available: number
  utilization: number
}

interface Alert {
  type: 'danger' | 'warning' | 'success' | 'info'
  department: string
  message: string
}

function toRow(b: ProcurementBudget): Row {
  const budget = num(b.budget)
  const spent = num(b.spent)
  const committed = num(b.committed)
  const available = budget - spent - committed
  return {
    id: b.id,
    name: b.name,
    budgetType: b.budgetType || 'department',
    fiscalYear: b.fiscalYear || '',
    budget,
    spent,
    committed,
    available,
    utilization: budget > 0 ? percentOf(spent + committed, budget) : 0,
  }
}

export default function BudgetTracking() {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [fiscalYear, setFiscalYear] = useState('all')
  const [selectedType, setSelectedType] = useState<'all' | 'department' | 'category'>('all')
  const [showAllAlerts, setShowAllAlerts] = useState(false)
  const [editing, setEditing] = useState<Partial<Row> | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await procurementOperationsService.getBudgets()
      setRows(data.map(toRow))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load budgets')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const years = useMemo(() => Array.from(new Set(rows.map((r) => r.fiscalYear).filter(Boolean))).sort().reverse(), [rows])
  const shown = rows.filter(
    (r) => (fiscalYear === 'all' || r.fiscalYear === fiscalYear) && (selectedType === 'all' || r.budgetType === selectedType),
  )

  const totals = shown.reduce(
    (t, r) => ({ budget: t.budget + r.budget, spent: t.spent + r.spent, committed: t.committed + r.committed }),
    { budget: 0, spent: 0, committed: 0 },
  )
  const available = totals.budget - totals.spent - totals.committed
  const utilization = totals.budget > 0 ? percentOf(totals.spent + totals.committed, totals.budget) : 0

  const alerts: Alert[] = shown
    .map((r): Alert | null => {
      if (r.budget <= 0) return { type: 'info', department: r.name, message: 'No budget amount set yet' }
      if (r.available < 0) return { type: 'danger', department: r.name, message: `Over budget by ${inr(-r.available)}` }
      if (r.utilization >= 85) return { type: 'warning', department: r.name, message: `${r.utilization}% used or committed, ${inr(r.available)} left` }
      if (r.utilization > 0) return { type: 'success', department: r.name, message: `${r.utilization}% used or committed` }
      return null
    })
    .filter((a): a is Alert => a !== null)
    .sort((a, b) => ['danger', 'warning', 'info', 'success'].indexOf(a.type) - ['danger', 'warning', 'info', 'success'].indexOf(b.type))
  const visibleAlerts = showAllAlerts ? alerts : alerts.slice(0, 4)

  const handleDownload = () =>
    exportToCsv(
      'procurement-budgets',
      shown.map((r) => ({
        name: r.name,
        type: r.budgetType,
        fiscalYear: r.fiscalYear,
        budget: r.budget,
        committed: r.committed,
        spent: r.spent,
        available: r.available,
        utilizationPercent: r.utilization,
      })),
    )

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing) return
    const name = (editing.name || '').trim()
    const amount = num(editing.budget)
    if (!name) {
      setFormError('Enter the department or category name')
      return
    }
    if (amount < 0) {
      setFormError('The budget amount cannot be negative')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const payload = {
        name,
        budgetType: editing.budgetType || 'department',
        fiscalYear: editing.fiscalYear || currentYear,
        budget: amount,
      }
      if (editing.id) {
        await procurementOperationsService.updateBudget(editing.id, payload)
      } else {
        const dup = rows.find(
          (r) => (r.name ?? '').toLowerCase() === name.toLowerCase() && r.fiscalYear === payload.fiscalYear && r.budgetType === payload.budgetType,
        )
        if (dup) await procurementOperationsService.updateBudget(dup.id, payload)
        else await procurementOperationsService.createBudget(payload)
      }
      setEditing(null)
      await load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save the budget')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (r: Row) => {
    if (r.committed > 0) {
      setError(`${r.name} has ${inr(r.committed)} committed to open purchase orders; close or cancel them first.`)
      return
    }
    if (!window.confirm(`Delete the ${r.name} ${r.fiscalYear} budget? Its purchase orders will no longer be budget-checked.`)) return
    try {
      await procurementOperationsService.deleteBudget(r.id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete the budget')
    }
  }

  const barColor = (p: number) => (p < 70 ? 'bg-green-500' : p < 90 ? 'bg-amber-500' : 'bg-red-500')

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="bg-white rounded-lg shadow-sm p-3 mb-3">
        <div className="flex justify-between items-center mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Budget Tracking & Spend Analysis</h1>
            <p className="text-gray-600 mt-1">
              Approved purchase orders commit against their department&apos;s budget; closed orders count as spent.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg hover:bg-gray-50 disabled:opacity-60"
            >
              <RefreshCw className={`h-5 w-5 text-gray-600 ${loading ? 'animate-spin' : ''}`} />
              <span className="text-gray-700">Refresh</span>
            </button>
            <button onClick={handleDownload} className="inline-flex items-center gap-1.5 px-3 py-2 border rounded-lg hover:bg-gray-50">
              <Download className="h-5 w-5 text-gray-600" />
              <span className="text-gray-700">Download</span>
            </button>
            <button
              onClick={() => {
                setFormError(null)
                setEditing({ budgetType: 'department', fiscalYear: currentYear, budget: 0, name: '' })
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Set Budget
            </button>
          </div>
        </div>

        <div className="flex gap-2">
          <select value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} className="px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500">
            <option value="all">All fiscal years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value as 'all' | 'department' | 'category')}
            className="px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Departments and categories</option>
            <option value="department">Departments</option>
            <option value="category">Categories</option>
          </select>
        </div>
      </div>

      {loading && <div className="bg-blue-50 border border-blue-200 text-blue-700 rounded-lg p-3 mb-3 text-sm">Loading budget data...</div>}
      {error && !loading && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-3 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={load} className="underline">
            Retry
          </button>
        </div>
      )}
      {!loading && !error && rows.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-700 rounded-lg p-3 mb-3 text-sm">
          No budgets configured yet. Use &quot;Set Budget&quot; to create one per department; purchase orders of departments without a budget are not budget-checked.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {[
          { label: 'Total Budget', value: inr(totals.budget), icon: DollarSign, tone: 'bg-blue-100 text-blue-600' },
          { label: 'Committed (open POs)', value: inr(totals.committed), icon: Target, tone: 'bg-amber-100 text-amber-600' },
          { label: 'Spent (closed POs)', value: inr(totals.spent), icon: TrendingUp, tone: 'bg-purple-100 text-purple-600' },
          { label: `Available · ${utilization}% used`, value: inr(available), icon: CheckCircle, tone: 'bg-green-100 text-green-600' },
        ].map((c) => (
          <div key={c.label} className="bg-white p-3 rounded-lg shadow-sm">
            <div className={`inline-flex p-3 rounded-lg ${c.tone}`}>
              <c.icon className="h-6 w-6" />
            </div>
            <div className="mt-2 text-2xl font-bold text-gray-900">{c.value}</div>
            <div className="text-sm text-gray-600">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-3">
        <div className="lg:col-span-2 bg-white rounded-lg shadow-sm p-3">
          <h3 className="text-lg font-semibold mb-2 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            Budget vs committed vs spent
          </h3>
          {shown.length === 0 ? (
            <p className="text-sm text-gray-500">Nothing to chart yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={shown.map((r) => ({ name: r.fiscalYear ? `${r.name} ${r.fiscalYear}` : r.name, budget: r.budget, committed: r.committed, spent: r.spent }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip formatter={(v: number) => inr(v)} />
                <Legend />
                <Bar dataKey="budget" fill="#E5E7EB" name="Budget" />
                <Bar dataKey="committed" fill="#F59E0B" name="Committed" />
                <Bar dataKey="spent" fill="#3B82F6" name="Spent" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-lg shadow-sm p-3">
          <h3 className="text-lg font-semibold mb-2 flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            Budget Alerts
          </h3>
          {alerts.length === 0 && <p className="text-sm text-gray-500">No alerts.</p>}
          <div className="space-y-3">
            {visibleAlerts.map((alert, idx) => (
              <div
                key={idx}
                className={`p-3 rounded-lg border ${
                  alert.type === 'danger'
                    ? 'bg-red-50 border-red-200'
                    : alert.type === 'warning'
                      ? 'bg-amber-50 border-amber-200'
                      : alert.type === 'success'
                        ? 'bg-green-50 border-green-200'
                        : 'bg-blue-50 border-blue-200'
                }`}
              >
                <div className="flex items-start gap-3">
                  {alert.type === 'danger' && <XCircle className="h-5 w-5 text-red-600 mt-0.5" />}
                  {alert.type === 'warning' && <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />}
                  {alert.type === 'success' && <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" />}
                  {alert.type === 'info' && <Info className="h-5 w-5 text-blue-600 mt-0.5" />}
                  <div className="flex-1">
                    <div className="font-medium text-sm text-gray-900">{alert.department}</div>
                    <div className="text-xs text-gray-600 mt-1">{alert.message}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {alerts.length > 4 && (
            <button onClick={() => setShowAllAlerts((v) => !v)} className="w-full mt-4 text-sm text-blue-600 hover:text-blue-700 font-medium">
              {showAllAlerts ? 'Show fewer' : `View All Alerts (${alerts.length}) →`}
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm p-3 mb-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Budgets</h3>
          <Link href="/procurement/purchase-orders" className="text-sm text-blue-600 hover:underline">
            Purchase orders →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b text-left text-sm text-gray-600">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Fiscal year</th>
                <th className="py-2 pr-3 text-right">Budget</th>
                <th className="py-2 pr-3 text-right">Committed</th>
                <th className="py-2 pr-3 text-right">Spent</th>
                <th className="py-2 pr-3 text-right">Available</th>
                <th className="py-2 pr-3">Utilization</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b text-sm">
                  <td className="py-2 pr-3 font-medium text-gray-900">{r.name}</td>
                  <td className="py-2 pr-3 capitalize">{r.budgetType}</td>
                  <td className="py-2 pr-3">{r.fiscalYear || '—'}</td>
                  <td className="py-2 pr-3 text-right">{inr(r.budget)}</td>
                  <td className="py-2 pr-3 text-right">{inr(r.committed)}</td>
                  <td className="py-2 pr-3 text-right">{inr(r.spent)}</td>
                  <td className={`py-2 pr-3 text-right ${r.available < 0 ? 'text-red-600 font-semibold' : ''}`}>{inr(r.available)}</td>
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 rounded-full bg-gray-200">
                        <div className={`h-2 rounded-full ${barColor(r.utilization)}`} style={{ width: `${Math.min(r.utilization, 100)}%` }} />
                      </div>
                      <span>{r.utilization}%</span>
                    </div>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <button
                      onClick={() => {
                        setFormError(null)
                        setEditing(r)
                      }}
                      className="p-1 text-gray-600 hover:text-blue-600"
                      title="Edit budget"
                    >
                      <Edit className="h-4 w-4" />
                    </button>
                    <button onClick={() => remove(r)} className="p-1 text-gray-600 hover:text-red-600" title="Delete budget">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <form onSubmit={save} className="bg-white rounded-lg shadow-lg max-w-lg w-full mx-4">
            <div className="p-4 border-b">
              <h3 className="text-lg font-semibold">{editing.id ? `Edit ${editing.name} budget` : 'Set Budget'}</h3>
            </div>
            <div className="p-4 space-y-3">
              {formError && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-gray-700">Type</span>
                  <select
                    value={editing.budgetType || 'department'}
                    onChange={(e) => setEditing({ ...editing, budgetType: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg"
                  >
                    <option value="department">Department</option>
                    <option value="category">Category</option>
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-gray-700">Fiscal year</span>
                  <input
                    value={editing.fiscalYear || ''}
                    onChange={(e) => setEditing({ ...editing, fiscalYear: e.target.value })}
                    placeholder={currentYear}
                    className="w-full px-3 py-2 border rounded-lg"
                  />
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">
                  {editing.budgetType === 'category' ? 'Category' : 'Department'} *
                </span>
                <input
                  list="budget-names"
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. Production"
                  className="w-full px-3 py-2 border rounded-lg"
                />
                <datalist id="budget-names">
                  {Array.from(new Set(rows.map((r) => r.name))).map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
                <span className="mt-1 block text-xs text-gray-500">
                  A purchase order is checked against the department budget whose name matches its department.
                </span>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Budget amount (₹) *</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editing.budget ?? 0}
                  onChange={(e) => setEditing({ ...editing, budget: Number(e.target.value) })}
                  className="w-full px-3 py-2 border rounded-lg"
                />
              </label>
              {editing.id && (
                <p className="text-xs text-gray-500">
                  Committed {inr(num(editing.committed))} and spent {inr(num(editing.spent))} come from purchase orders and are not edited here.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-3 p-4 border-t">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 border rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save budget'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
