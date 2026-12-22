'use client'

import { projectManagementService, type Project } from '@/services/ProjectManagementService'
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell'

/** Budget against spend for every project, rolled up to the portfolio. */
export default function FinancialRollup() {
  const { data, loading, error, retry } = useLoader<Project[]>(() => projectManagementService.getProjects())
  const rows = (data ?? []).map((p) => {
    const budget = Number(p.budgetAllocated) || 0
    const spent = Number(p.budgetSpent) || 0
    return { ...p, budget, spent, variance: budget - spent, used: budget > 0 ? (spent / budget) * 100 : 0 }
  })
  const budget = rows.reduce((s, r) => s + (Number(r.budget) || 0), 0)
  const spent = rows.reduce((s, r) => s + (Number(r.spent) || 0), 0)
  const over = rows.filter((r) => r.budget > 0 && r.spent > r.budget)

  return (
    <LiveTabShell
      title="Financial Rollup"
      description="Allocated budget and actual spend per project, consolidated across the portfolio."
      href="/project-management/financials"
      hrefLabel="Open project financials"
      loading={loading}
      error={error}
      empty={rows.length === 0}
      emptyText="No projects yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Portfolio budget" value={money(budget)} />
        <StatCard label="Spent" value={money(spent)} tone="text-blue-600" />
        <StatCard label="Remaining" value={money(budget - spent)} tone={budget - spent < 0 ? 'text-red-600' : 'text-green-600'} />
        <StatCard label="Projects over budget" value={over.length} tone={over.length ? 'text-red-600' : 'text-gray-900'} />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Project</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Budget</th>
              <th className="px-3 py-2 text-right">Spent</th>
              <th className="px-3 py-2 text-right">Variance</th>
              <th className="px-3 py-2 text-right">Used</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {[...rows].sort((a, b) => b.used - a.used).map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-medium text-gray-900">{r.name}</td>
                <td className="px-3 py-2">{r.status}</td>
                <td className="px-3 py-2 text-right">{money(r.budget)}</td>
                <td className="px-3 py-2 text-right">{money(r.spent)}</td>
                <td className={`px-3 py-2 text-right ${r.variance < 0 ? 'text-red-600' : ''}`}>{money(r.variance)}</td>
                <td className="px-3 py-2 text-right">{r.budget > 0 ? `${Number(r.used ?? 0).toFixed(0)}%` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </LiveTabShell>
  )
}
