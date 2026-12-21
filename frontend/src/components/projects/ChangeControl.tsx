'use client'

import { changeOrdersService, type ChangeOrderRecord } from '@/services/project-change-orders.service'
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell'

const OPEN = ['Draft', 'Submitted']

/** Change requests across every project, read from project-management/change-orders. */
export default function ChangeControl() {
  const { data, loading, error, retry } = useLoader<ChangeOrderRecord[]>(() => changeOrdersService.list())
  const rows = data ?? []
  const count = (s: string) => rows.filter((r) => r.status === s).length
  const approved = rows.filter((r) => ['Approved', 'In Progress', 'Completed'].includes(r.status))
  const costImpact = approved.reduce((sum, r) => sum + (Number(r.impactOnCost) || 0), 0)
  const daysImpact = approved.reduce((sum, r) => sum + (Number(r.impactOnSchedule) || 0), 0)
  const open = rows.filter((r) => OPEN.includes(r.status))

  return (
    <LiveTabShell
      title="Change Control"
      description="Change orders across all projects. Approving one moves the project budget and end date."
      href="/project-management/change-orders"
      hrefLabel="Manage change orders"
      loading={loading}
      error={error}
      empty={rows.length === 0}
      emptyText="No change orders have been raised yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Total" value={rows.length} />
        <StatCard label="Awaiting approval" value={count('Submitted')} tone="text-amber-600" />
        <StatCard label="Approved / in progress" value={count('Approved') + count('In Progress')} tone="text-blue-600" />
        <StatCard label="Approved cost impact" value={money(costImpact)} tone="text-purple-600" />
        <StatCard label="Approved schedule impact" value={`${daysImpact} d`} tone="text-orange-600" />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Number</th>
              <th className="px-3 py-2">Project</th>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2 text-right">Cost impact</th>
              <th className="px-3 py-2 text-right">Days</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(open.length ? open : rows).slice(0, 25).map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-medium text-gray-900">{r.changeOrderNumber}</td>
                <td className="px-3 py-2">{r.projectName}</td>
                <td className="px-3 py-2">{r.title}</td>
                <td className="px-3 py-2">{r.status}</td>
                <td className="px-3 py-2 text-right">{money(Number(r.impactOnCost) || 0)}</td>
                <td className="px-3 py-2 text-right">{Number(r.impactOnSchedule) || 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="px-3 py-2 text-xs text-gray-500">
          {open.length ? 'Showing open change orders (draft or submitted).' : 'No open change orders; showing the latest.'}
        </p>
      </div>
    </LiveTabShell>
  )
}
