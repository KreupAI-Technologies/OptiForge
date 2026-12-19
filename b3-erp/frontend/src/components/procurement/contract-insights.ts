/**
 * Charts and lists on the contract-management screen, computed from the
 * company's contracts (procurement/contracts) instead of sample figures.
 */
export interface ContractLike {
  id: string
  title: string
  type: string
  status: string
  value: number
  startDate: string
  endDate: string
  renewalDate?: string
  owner: string
  compliance: number
  risk: string
  autoRenew: boolean
}

const DAY = 86_400_000
const t = (d?: string) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).getTime() : NaN)
const TYPE_LABEL: Record<string, string> = {
  master: 'Master Agreement', purchase: 'Purchase', service: 'Service', framework: 'Framework', nda: 'NDA',
}
const STAGE_LABEL: Record<string, string> = {
  draft: 'Draft', negotiation: 'Negotiation', active: 'Active', expiring: 'Expiring', expired: 'Expired', terminated: 'Terminated',
}

/** Last six months: value live at month end, value started and value ended in the month. */
export function valueTrend(contracts: ContractLike[], today = new Date()) {
  const out = []
  for (let i = 5; i >= 0; i--) {
    const first = new Date(today.getFullYear(), today.getMonth() - i, 1).getTime()
    const last = new Date(today.getFullYear(), today.getMonth() - i + 1, 0).getTime()
    const live = contracts.filter((c) => !['draft', 'negotiation', 'terminated'].includes(c.status))
    out.push({
      month: new Date(first).toLocaleString(undefined, { month: 'short' }),
      active: live.filter((c) => t(c.startDate) <= last && !(t(c.endDate) < last)).reduce((s, c) => s + c.value, 0),
      new: live.filter((c) => t(c.startDate) >= first && t(c.startDate) <= last).reduce((s, c) => s + c.value, 0),
      expired: live.filter((c) => t(c.endDate) >= first && t(c.endDate) <= last).reduce((s, c) => s + c.value, 0),
    })
  }
  return out
}

export function byType(contracts: ContractLike[]) {
  const map = new Map<string, { type: string; count: number; value: number }>()
  for (const c of contracts) {
    const type = TYPE_LABEL[c.type] ?? c.type
    const row = map.get(type) ?? { type, count: 0, value: 0 }
    row.count++
    row.value += c.value
    map.set(type, row)
  }
  return [...map.values()]
}

/** Contracts per status, with the average term (start to end) in days. */
export function lifecycle(contracts: ContractLike[]) {
  return Object.entries(STAGE_LABEL)
    .map(([status, stage]) => {
      const list = contracts.filter((c) => c.status === status)
      const terms = list.map((c) => (t(c.endDate) - t(c.startDate)) / DAY).filter((d) => Number.isFinite(d) && d >= 0)
      return { stage, contracts: list.length, days: terms.length ? Math.round(terms.reduce((a, b) => a + b, 0) / terms.length) : 0 }
    })
    .filter((s) => s.contracts > 0)
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0)
const grade = (value: number, target: number) => (value >= target ? 'good' : value >= target - 10 ? 'warning' : 'critical')

export function compliance(contracts: ContractLike[], today = new Date()) {
  const live = contracts.filter((c) => c.status === 'active' || c.status === 'expiring')
  const now = today.getTime()
  const metrics = [
    { metric: 'Average Compliance Score', value: live.length ? Math.round(live.reduce((s, c) => s + c.compliance, 0) / live.length) : 0, target: 90 },
    { metric: 'Low or Medium Risk', value: pct(live.filter((c) => c.risk !== 'high').length, live.length), target: 85 },
    { metric: 'Renewal Date Recorded', value: pct(live.filter((c) => !!c.renewalDate || c.autoRenew).length, live.length), target: 100 },
    { metric: 'Not Ending in 30 Days', value: pct(live.filter((c) => !(t(c.endDate) - now <= 30 * DAY)).length, live.length), target: 90 },
  ]
  return metrics.map((m) => ({ ...m, status: live.length ? grade(m.value, m.target) : 'good' }))
}

/** Renewal decisions and contract end dates in the next 90 days (overdue ones too). */
export function deadlines(contracts: ContractLike[], today = new Date()) {
  const now = today.getTime()
  const out: { id: string; contractId: string; title: string; dueDate: string; status: 'pending' | 'overdue' | 'completed'; value?: number; responsible: string }[] = []
  for (const c of contracts) {
    if (!['active', 'expiring'].includes(c.status)) continue
    const add = (date: string | undefined, title: string) => {
      const due = t(date)
      if (!Number.isFinite(due) || due - now > 90 * DAY) return
      out.push({ id: `${c.id}-${title}`, contractId: c.id, title: `${title}: ${c.title}`, dueDate: date!.slice(0, 10), status: due < now ? 'overdue' : 'pending', value: c.value || undefined, responsible: c.owner })
    }
    add(c.renewalDate, 'Renewal decision')
    add(c.endDate, 'Contract ends')
  }
  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}
