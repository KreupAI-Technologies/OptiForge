import type { PurchaseRequisition } from '@/services/purchase-requisition.service'

/**
 * Figures for the requisition workflow screen, all derived from the
 * company's requisitions as the API returns them (no reference numbers).
 *
 * Dates used: requestDate (raised), approvedAt / rejectedAt (decided),
 * convertedAt (first PO created from it). The API keeps no separate
 * "submitted" timestamp, so decision time runs from the request date.
 */
export type PrLike = Pick<
  PurchaseRequisition,
  | 'status'
  | 'priority'
  | 'requestDate'
  | 'requiredDate'
  | 'estimatedTotal'
  | 'department'
  | 'requestedBy'
  | 'requestedByName'
  | 'approvedAt'
  | 'rejectedAt'
  | 'convertedAt'
  | 'createdAt'
>

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const time = (v?: string | Date | null): number | null => {
  if (!v) return null
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : null
}
const raised = (r: PrLike) => time(r.requestDate) ?? time(r.createdAt)
const decidedAt = (r: PrLike) => time(r.approvedAt) ?? time(r.rejectedAt)
const round1 = (n: number) => Math.round(n * 10) / 10
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
const days = (from: number | null, to: number | null) =>
  from !== null && to !== null && to >= from ? (to - from) / DAY : null

const isApprovedOrLater = (r: PrLike) => r.status === 'Approved' || r.status === 'Converted to PO'

export function requisitionKpis(rows: PrLike[], today = new Date()) {
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).getTime()
  const pending = rows.filter((r) => r.status === 'Pending Approval')
  const approved = rows.filter(isApprovedOrLater)
  const rejected = rows.filter((r) => r.status === 'Rejected')
  const decided = approved.length + rejected.length
  const cycle = rows
    .map((r) => days(raised(r), decidedAt(r)))
    .filter((d): d is number => d !== null)
  const approvedThisMonth = approved.filter((r) => (time(r.approvedAt) ?? 0) >= monthStart)
  return {
    total: rows.length,
    raisedThisMonth: rows.filter((r) => (raised(r) ?? 0) >= monthStart).length,
    pending: pending.length,
    urgentPending: pending.filter((r) => r.priority === 'Urgent').length,
    overduePending: pending.filter((r) => {
      const due = time(r.requiredDate)
      return due !== null && due < today.getTime()
    }).length,
    approved: approved.length,
    rejected: rejected.length,
    approvalRate: decided ? Math.round((approved.length / decided) * 100) : null,
    avgDecisionDays: avg(cycle),
    approvedValueThisMonth: approvedThisMonth.reduce((s, r) => s + (Number(r.estimatedTotal) || 0), 0),
    pendingValue: pending.reduce((s, r) => s + (Number(r.estimatedTotal) || 0), 0),
  }
}

/** Last `months` calendar months: raised, approved and rejected in each. */
export function requisitionTrend(rows: PrLike[], today = new Date(), months = 6) {
  const out: { month: string; key: string; submitted: number; approved: number; rejected: number }[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1)
    out.push({
      month: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      key: `${d.getFullYear()}-${d.getMonth()}`,
      submitted: 0,
      approved: 0,
      rejected: 0,
    })
  }
  const bucket = (t: number | null) => {
    if (t === null) return undefined
    const d = new Date(t)
    return out.find((m) => m.key === `${d.getFullYear()}-${d.getMonth()}`)
  }
  for (const r of rows) {
    const s = bucket(raised(r))
    if (s && r.status !== 'Draft') s.submitted++
    const a = bucket(time(r.approvedAt))
    if (a) a.approved++
    const j = bucket(time(r.rejectedAt))
    if (j) j.rejected++
  }
  return out
}

export function statusDistribution(rows: PrLike[]) {
  const order: { name: string; status: PurchaseRequisition['status']; color: string }[] = [
    { name: 'Draft', status: 'Draft', color: '#6B7280' },
    { name: 'Pending', status: 'Pending Approval', color: '#F59E0B' },
    { name: 'Approved', status: 'Approved', color: '#10B981' },
    { name: 'Ordered', status: 'Converted to PO', color: '#3B82F6' },
    { name: 'Rejected', status: 'Rejected', color: '#EF4444' },
    { name: 'Cancelled', status: 'Cancelled', color: '#9CA3AF' },
  ]
  return order
    .map((o) => ({ name: o.name, color: o.color, value: rows.filter((r) => r.status === o.status).length }))
    .filter((o) => o.value > 0)
}

/** Average days spent in each step, over requisitions that completed it. */
export function stageTimes(rows: PrLike[]) {
  const decision = rows.map((r) => days(raised(r), decidedAt(r))).filter((d): d is number => d !== null)
  const toPo = rows
    .map((r) => days(time(r.approvedAt), time(r.convertedAt)))
    .filter((d): d is number => d !== null)
  return [
    { stage: 'Raised to decision', days: avg(decision), count: decision.length },
    { stage: 'Approved to PO', days: avg(toPo), count: toPo.length },
  ]
}

/** Requisition value by department, excluding drafts, cancelled and rejected. */
export function spendByDepartment(rows: PrLike[]) {
  const map = new Map<string, { department: string; amount: number; requisitions: number }>()
  for (const r of rows) {
    if (r.status === 'Draft' || r.status === 'Cancelled' || r.status === 'Rejected') continue
    const key = r.department?.trim() || 'Unassigned'
    const row = map.get(key) ?? { department: key, amount: 0, requisitions: 0 }
    row.amount += Number(r.estimatedTotal) || 0
    row.requisitions++
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount)
}

export function topRequesters(rows: PrLike[], limit = 5) {
  const map = new Map<
    string,
    { name: string; department: string; count: number; value: number; decisionDays: number[] }
  >()
  for (const r of rows) {
    if (r.status === 'Draft') continue
    const key = r.requestedBy || r.requestedByName || 'Unknown'
    const row = map.get(key) ?? {
      name: r.requestedByName || r.requestedBy || 'Unknown',
      department: r.department || '—',
      count: 0,
      value: 0,
      decisionDays: [],
    }
    row.count++
    row.value += Number(r.estimatedTotal) || 0
    const d = days(raised(r), decidedAt(r))
    if (d !== null) row.decisionDays.push(d)
    map.set(key, row)
  }
  return [...map.values()]
    .sort((a, b) => b.value - a.value || b.count - a.count)
    .slice(0, limit)
    .map(({ decisionDays, ...rest }) => ({ ...rest, avgDecisionDays: avg(decisionDays) }))
}

/**
 * Share of decided requisitions that were decided on or before the date they
 * were needed by, and share of approved requisitions that became a PO.
 */
export function performance(rows: PrLike[]) {
  const decided = rows.filter((r) => decidedAt(r) !== null)
  const withDue = decided.filter((r) => time(r.requiredDate) !== null)
  const onTime = withDue.filter((r) => (decidedAt(r) as number) <= (time(r.requiredDate) as number) + DAY - 1)
  const approved = rows.filter(isApprovedOrLater)
  const ordered = approved.filter((r) => r.status === 'Converted to PO')
  const kpi = requisitionKpis(rows)
  return [
    { label: 'Approval rate', value: kpi.approvalRate, basis: `${kpi.approved + kpi.rejected} decided` },
    {
      label: 'Decided by required date',
      value: withDue.length ? Math.round((onTime.length / withDue.length) * 100) : null,
      basis: `${withDue.length} with a required date`,
    },
    {
      label: 'Approved converted to PO',
      value: approved.length ? Math.round((ordered.length / approved.length) * 100) : null,
      basis: `${approved.length} approved`,
    },
  ]
}

export type TimelineKind = 'raised' | 'info' | 'approved' | 'rejected' | 'ordered'
export interface TimelineEvent {
  kind: TimelineKind
  at: string
  action: string
  user: string
  note?: string
}

/**
 * The requisition's history as the record stores it: raised, information
 * requested, approved or rejected, and each purchase order made from it.
 * Oldest first. Steps the record has no timestamp for are left out.
 */
export function requisitionTimeline(r: PurchaseRequisition): TimelineEvent[] {
  const events: TimelineEvent[] = []
  const raisedAt = r.createdAt || r.requestDate
  if (raisedAt) {
    events.push({ kind: 'raised', at: raisedAt, action: 'Requisition raised', user: r.requestedByName || r.requestedBy || '—', note: r.justification })
  }
  if (r.infoRequestedAt) {
    events.push({ kind: 'info', at: r.infoRequestedAt, action: 'Information requested', user: r.infoRequestedBy || '—', note: r.infoRequestMessage })
  }
  if (r.approvedAt) {
    events.push({ kind: 'approved', at: r.approvedAt, action: 'Approved', user: r.approvedByName || r.approvedBy || '—', note: r.approvalNotes })
  }
  if (r.rejectedAt) {
    events.push({ kind: 'rejected', at: r.rejectedAt, action: 'Rejected', user: r.rejectedByName || r.rejectedBy || '—', note: r.rejectionReason })
  }
  for (const po of r.purchaseOrders ?? []) {
    if (po.createdAt) events.push({ kind: 'ordered', at: po.createdAt, action: `Purchase order ${po.poNumber} created`, user: '—' })
  }
  return events.sort((a, b) => (time(a.at) ?? 0) - (time(b.at) ?? 0))
}

/** Whole days from raising to the decision (or to today while still open). */
export function daysInProcess(r: PurchaseRequisition, today = new Date()): number | null {
  const from = time(r.requestDate) ?? time(r.createdAt)
  const to = time(r.approvedAt) ?? time(r.rejectedAt) ?? today.getTime()
  const d = days(from, to)
  return d === null ? null : Math.floor(d)
}
