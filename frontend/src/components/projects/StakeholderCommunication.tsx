'use client'

import { projectManagementService } from '@/services/ProjectManagementService'
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell'

interface StakeholderRow {
  key: string
  name: string
  role: string
  responsibility: string
  project: string
}

/** Stakeholders named on project charters, plus each charter's sponsor and client. */
export function charterStakeholders(charters: any[]): StakeholderRow[] {
  const out: StakeholderRow[] = []
  for (const c of Array.isArray(charters) ? charters : []) {
    const project = c?.projectName || c?.projectCode || c?.charterNumber || 'Charter'
    const add = (name: unknown, role: string, responsibility = '') => {
      const n = String(name ?? '').trim()
      if (n) out.push({ key: `${c?.id}-${out.length}`, name: n, role, responsibility, project })
    }
    add(c?.sponsor, 'Sponsor')
    add(c?.client, 'Client')
    for (const s of Array.isArray(c?.stakeholders) ? c.stakeholders : []) {
      add(s?.name, String(s?.role ?? ''), String(s?.responsibility ?? ''))
    }
  }
  return out
}

export default function StakeholderCommunication() {
  const { data, loading, error, retry } = useLoader<any[]>(() => projectManagementService.listCharter())
  const rows = charterStakeholders(data ?? [])
  const people = new Set(rows.map((r) => (r.name ?? '').toLowerCase()))
  const projects = new Set(rows.map((r) => r.project))

  return (
    <LiveTabShell
      title="Stakeholder Hub"
      description="Who has authority or interest in each project, taken from the project charters."
      href="/projects/planning/charter"
      hrefLabel="Edit charters"
      loading={loading}
      error={error}
      empty={rows.length === 0}
      emptyText="No stakeholders yet. Add them on a project charter."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <StatCard label="Stakeholders" value={people.size} />
        <StatCard label="Projects with charters" value={projects.size} tone="text-blue-600" />
        <StatCard label="Sponsors" value={rows.filter((r) => r.role === 'Sponsor').length} tone="text-purple-600" />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Project</th>
              <th className="px-3 py-2">Responsibility</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="px-3 py-2 font-medium text-gray-900">{r.name}</td>
                <td className="px-3 py-2">{r.role || '—'}</td>
                <td className="px-3 py-2">{r.project}</td>
                <td className="px-3 py-2">{r.responsibility || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </LiveTabShell>
  )
}
