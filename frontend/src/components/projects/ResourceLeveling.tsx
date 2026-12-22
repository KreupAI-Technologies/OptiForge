'use client'

import { projectManagementService } from '@/services/ProjectManagementService'
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell'

interface Allocation {
  id: string
  resourceName: string
  projectName?: string
  startDate?: string
  endDate?: string
  allocation: number
}

interface ResourceLoad {
  name: string
  current: number
  peak: number
  projects: string[]
}

const day = (s?: string) => (s ? new Date(`${String(s).slice(0, 10)}T00:00:00`).getTime() : NaN)

/** Peak booked load per resource: the highest sum of overlapping allocations. */
export function resourceLoads(rows: Allocation[], today = new Date()): ResourceLoad[] {
  const byName = new Map<string, Allocation[]>()
  for (const r of rows) {
    const name = (r.resourceName || '').trim()
    if (!name) continue
    byName.set(name, [...(byName.get(name) ?? []), r])
  }
  const now = new Date(today.toISOString().slice(0, 10) + 'T00:00:00').getTime()
  return [...byName.entries()].map(([name, list]) => {
    const covers = (a: Allocation, t: number) =>
      (Number.isNaN(day(a.startDate)) || day(a.startDate) <= t) && (Number.isNaN(day(a.endDate)) || day(a.endDate) >= t)
    const sumAt = (t: number) => list.filter((a) => covers(a, t)).reduce((s, a) => s + (Number(a.allocation) || 0), 0)
    const starts = list.map((a) => day(a.startDate)).filter((t) => !Number.isNaN(t))
    const peak = Math.max(sumAt(now), ...starts.map(sumAt), 0)
    return {
      name,
      current: sumAt(now),
      peak,
      projects: [...new Set(list.map((a) => a.projectName).filter(Boolean) as string[])],
    }
  })
}

export default function ResourceLeveling() {
  const { data, loading, error, retry } = useLoader<Allocation[]>(
    () => projectManagementService.getPmResourceAllocationsSafe() as Promise<Allocation[]>,
  )
  const loads = resourceLoads(data ?? []).sort((a, b) => b.peak - a.peak)
  const over = loads.filter((l) => l.peak > 100)

  return (
    <LiveTabShell
      title="Resource Leveling"
      description="Booked load per resource from project resource allocations. Over 100% means overlapping bookings."
      href="/project-management/resource-conflicts"
      hrefLabel="Resolve conflicts"
      loading={loading}
      error={error}
      empty={loads.length === 0}
      emptyText="No resource allocations recorded yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Resources booked" value={loads.length} />
        <StatCard label="Over-allocated (peak)" value={over.length} tone={over.length ? 'text-red-600' : 'text-green-600'} />
        <StatCard label="Busy today" value={loads.filter((l) => l.current > 0).length} tone="text-blue-600" />
      </div>
      <div className="space-y-2 rounded-lg bg-white p-3 shadow-sm">
        {loads.map((l) => (
          <div key={l.name}>
            <div className="flex justify-between text-sm">
              <span className="font-medium text-gray-900">{l.name}</span>
              <span className={l.peak > 100 ? 'text-red-600' : 'text-gray-600'}>
                today {l.current}% · peak {l.peak}%
              </span>
            </div>
            <div className="mt-1 h-2 rounded bg-gray-100">
              <div
                className={`h-2 rounded ${l.peak > 100 ? 'bg-red-500' : l.peak > 80 ? 'bg-amber-500' : 'bg-green-500'}`}
                style={{ width: `${Math.min(l.peak, 100)}%` }}
              />
            </div>
            {(l.projects ?? []).length > 0 && <p className="mt-0.5 text-xs text-gray-500">{(l.projects ?? []).join(', ')}</p>}
          </div>
        ))}
      </div>
    </LiveTabShell>
  )
}
