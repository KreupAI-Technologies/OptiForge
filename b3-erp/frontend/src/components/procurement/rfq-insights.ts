import type { ProcurementRFQ, VendorQuote } from '@/services/procurement-rfq.service'

/**
 * Figures for the RFQ/RFP management screen, derived from the company's RFQ
 * documents (their invited vendors, received quotes and award) — no
 * reference numbers.
 */
export type RfqLike = Pick<
  ProcurementRFQ,
  | 'status'
  | 'department'
  | 'createdDate'
  | 'responseDeadline'
  | 'estimatedBudget'
  | 'invitedVendors'
  | 'quotes'
  | 'awardedVendorId'
  | 'awardedVendorName'
  | 'awardedQuoteId'
  | 'awardedAt'
  | 'createdAt'
  | 'updatedAt'
>

const DAY = 86_400_000
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ACTIVE = new Set(['Sent', 'Responses Received', 'Under Evaluation'])

const time = (v?: string | null): number | null => {
  if (!v) return null
  const t = new Date(v).getTime()
  return Number.isFinite(t) ? t : null
}
const round1 = (n: number) => Math.round(n * 10) / 10
const avg = (xs: number[]) => (xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : null)
const created = (r: RfqLike) => time(r.createdDate) ?? time(r.createdAt)
/** Deadline counts to the end of its day. */
const deadlineEnd = (r: RfqLike) => {
  const t = time(r.responseDeadline)
  return t === null ? null : t + DAY - 1
}

export const receivedQuotes = (r: RfqLike): VendorQuote[] =>
  (r.quotes ?? []).filter((q) => q.status !== 'Pending')

export const awardedQuote = (r: RfqLike): VendorQuote | undefined =>
  (r.quotes ?? []).find((q) => (r.awardedQuoteId ? q.id === r.awardedQuoteId : q.status === 'Selected'))

/** Budget minus awarded quote, for awarded RFQs where both are known. */
function awardSavings(rows: RfqLike[]) {
  return rows
    .filter((r) => r.status === 'Awarded' && Number(r.estimatedBudget) > 0)
    .map((r) => {
      const q = awardedQuote(r)
      if (!q) return null
      const budget = Number(r.estimatedBudget)
      const saved = budget - (Number(q.totalAmount) || 0)
      return { budget, saved, pct: (saved / budget) * 100 }
    })
    .filter((x): x is { budget: number; saved: number; pct: number } => x !== null)
}

export function rfqKpis(rows: RfqLike[], today = new Date()) {
  const now = today.getTime()
  const active = rows.filter((r) => ACTIVE.has(r.status))
  const sent = rows.filter((r) => r.status !== 'Draft')
  const invited = sent.reduce((s, r) => s + (r.invitedVendors?.length ?? 0), 0)
  const responded = sent.reduce((s, r) => s + receivedQuotes(r).length, 0)
  const cycle = rows
    .map((r) => {
      const a = time(r.awardedAt)
      const c = created(r)
      return a !== null && c !== null && a >= c ? (a - c) / DAY : null
    })
    .filter((d): d is number => d !== null)
  const savings = awardSavings(rows)
  return {
    total: rows.length,
    active: active.length,
    closingSoon: active.filter((r) => {
      const d = deadlineEnd(r)
      return d !== null && d >= now && d - now <= 7 * DAY
    }).length,
    openValue: active.reduce((s, r) => s + (Number(r.estimatedBudget) || 0), 0),
    responseRate: invited ? Math.round((responded / invited) * 100) : null,
    invited,
    responded,
    avgCycleDays: avg(cycle),
    awarded: rows.filter((r) => r.status === 'Awarded').length,
    savings: savings.reduce((s, x) => s + x.saved, 0),
    savingsBasis: savings.length,
  }
}

/** Last `months` calendar months: created, awarded and cancelled/expired. */
export function rfqTrend(rows: RfqLike[], today = new Date(), months = 6) {
  const out: { month: string; key: string; created: number; awarded: number; cancelled: number }[] = []
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1)
    out.push({
      month: `${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      key: `${d.getFullYear()}-${d.getMonth()}`,
      created: 0,
      awarded: 0,
      cancelled: 0,
    })
  }
  const bucket = (t: number | null) => {
    if (t === null) return undefined
    const d = new Date(t)
    return out.find((m) => m.key === `${d.getFullYear()}-${d.getMonth()}`)
  }
  for (const r of rows) {
    const c = bucket(created(r))
    if (c) c.created++
    const a = bucket(time(r.awardedAt))
    if (a) a.awarded++
    if (r.status === 'Cancelled' || r.status === 'Expired') {
      const x = bucket(time(r.updatedAt))
      if (x) x.cancelled++
    }
  }
  return out
}

/** RFQs by department, with their estimated budget. */
export function byDepartment(rows: RfqLike[]) {
  const map = new Map<string, { department: string; count: number; value: number }>()
  for (const r of rows) {
    const key = r.department?.trim() || 'Unassigned'
    const row = map.get(key) ?? { department: key, count: 0, value: 0 }
    row.count++
    row.value += Number(r.estimatedBudget) || 0
    map.set(key, row)
  }
  return [...map.values()].sort((a, b) => b.count - a.count || b.value - a.value)
}

/** Per vendor: RFQs invited to, quotes sent, RFQs won. */
export function supplierParticipation(rows: RfqLike[], limit = 8) {
  const map = new Map<string, { supplier: string; invited: number; quoted: number; won: number }>()
  const get = (id: string, name: string) => {
    const row = map.get(id) ?? { supplier: name || id, invited: 0, quoted: 0, won: 0 }
    map.set(id, row)
    return row
  }
  for (const r of rows) {
    if (r.status === 'Draft') continue
    for (const v of r.invitedVendors ?? []) get(v.vendorId, v.vendorName).invited++
    for (const q of receivedQuotes(r)) get(q.vendorId, q.vendorName).quoted++
    if (r.awardedVendorId) get(r.awardedVendorId, r.awardedVendorName ?? '').won++
  }
  return [...map.values()]
    .map((s) => ({ ...s, winRate: s.quoted ? Math.round((s.won / s.quoted) * 100) : null }))
    .sort((a, b) => b.quoted - a.quoted || b.invited - a.invited)
    .slice(0, limit)
}

/** Days from invitation (or RFQ date) to quote receipt; on time = by the deadline. */
export function responseTimes(rows: RfqLike[]) {
  const daysList: number[] = []
  let withDeadline = 0
  let onTime = 0
  for (const r of rows) {
    for (const q of receivedQuotes(r)) {
      const got = time(q.receivedAt) ?? time(q.quoteDate)
      if (got === null) continue
      const sentAt = time(r.invitedVendors?.find((v) => v.vendorId === q.vendorId)?.sentAt) ?? created(r)
      if (sentAt !== null && got >= sentAt) daysList.push((got - sentAt) / DAY)
      const dl = deadlineEnd(r)
      if (dl !== null) {
        withDeadline++
        if (got <= dl) onTime++
      }
    }
  }
  return {
    avgDays: avg(daysList),
    fastestDays: daysList.length ? round1(Math.min(...daysList)) : null,
    slowestDays: daysList.length ? round1(Math.max(...daysList)) : null,
    onTimeRate: withDeadline ? Math.round((onTime / withDeadline) * 100) : null,
    quotes: daysList.length,
  }
}

export function savingsSummary(rows: RfqLike[]) {
  const s = awardSavings(rows)
  return {
    total: s.reduce((a, x) => a + x.saved, 0),
    avgPct: s.length ? round1(s.reduce((a, x) => a + x.pct, 0) / s.length) : null,
    bestPct: s.length ? round1(Math.max(...s.map((x) => x.pct))) : null,
    basis: s.length,
  }
}

export function processEfficiency(rows: RfqLike[]) {
  const closed = rows.filter((r) => ['Awarded', 'Cancelled', 'Expired'].includes(r.status))
  const pct = (n: number) => (closed.length ? Math.round((n / closed.length) * 100) : null)
  const sent = rows.filter((r) => r.status !== 'Draft')
  const noResponse = sent.filter((r) => ACTIVE.has(r.status) || r.status === 'Awarded').filter((r) => receivedQuotes(r).length === 0)
  return {
    avgCycleDays: rfqKpis(rows).avgCycleDays,
    awardRate: pct(closed.filter((r) => r.status === 'Awarded').length),
    cancellationRate: pct(closed.filter((r) => r.status === 'Cancelled').length),
    expiryRate: pct(closed.filter((r) => r.status === 'Expired').length),
    closed: closed.length,
    awaitingFirstQuote: noResponse.length,
  }
}

/** Received quotes of one RFQ side by side, cheapest first. */
export function quoteComparison(r: RfqLike) {
  const budget = Number(r.estimatedBudget) || 0
  return receivedQuotes(r)
    .map((q) => {
      const lead = (q.items ?? []).map((i) => Number(i.leadTimeDays) || 0)
      const total = Number(q.totalAmount) || 0
      return {
        id: q.id,
        vendorName: q.vendorName,
        status: q.status,
        total,
        vsBudgetPct: budget ? round1(((total - budget) / budget) * 100) : null,
        leadTimeDays: lead.length ? Math.max(...lead) : null,
        paymentTerms: q.paymentTerms ?? '—',
        score: q.evaluationScore ?? null,
        awarded: r.awardedQuoteId ? r.awardedQuoteId === q.id : q.status === 'Selected',
      }
    })
    .sort((a, b) => a.total - b.total)
}
