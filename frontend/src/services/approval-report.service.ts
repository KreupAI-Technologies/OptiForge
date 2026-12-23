import apiClient from '@/lib/api-client'

type Rate = number | null

/** GET api/workflow/analytics/approval-report: worked out from recorded approvals and their steps. */
export interface ApprovalReport {
  days: number
  from: string
  to: string
  summary: {
    total: number
    completed: number
    onTime: number
    approaching: number
    breached: number
    complianceRate: Rate
    averageApprovalHours: number | null
    averageResponseHours: number | null
  }
  /** Approvals open now, however long ago they were raised. */
  waiting: { open: number; approaching: number; overdue: number }
  byType: Array<{
    approvalType: string
    total: number
    onTime: number
    approaching: number
    breached: number
    averageHours: number | null
    complianceRate: Rate
  }>
  trend: Array<{
    from: string
    to: string
    total: number
    onTime: number
    approaching: number
    breached: number
    complianceRate: Rate
  }>
  approvers: Array<{
    approverId: string
    approverName: string
    role: string | null
    tasks: number
    onTime: number
    averageResponseHours: number | null
    complianceRate: Rate
  }>
  delays: Array<{
    approvalType: string
    stage: string
    delayCount: number
    stillWaiting: number
    averageDelayHours: number
    maxDelayHours: number
    comments: string[]
  }>
  activity: Array<{
    type: 'created' | 'approved' | 'rejected' | 'cancelled' | 'breached'
    approvalId: string
    approvalType: string
    description: string | null
    actor: string | null
    at: string
  }>
}

/** Approvals raised in the last `days` days (1 to 366). */
export async function getApprovalReport(days: number): Promise<ApprovalReport> {
  const res = await apiClient.get<{ data: ApprovalReport }>('/api/workflow/analytics/approval-report', {
    params: { days },
  })
  return res.data.data
}

const ACRONYMS = new Set(['boq', 'bom', 'qc', 'po', 'pr', 'ncr', 'cfo', 'ceo', 'coo', 'hr'])

/** `client_drawing` as "Client drawing", `qc_inspector` as "QC inspector". */
export function approvalLabel(code: string | null | undefined): string {
  if (!code) return '–'
  return code
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word, i) => {
      if (ACRONYMS.has(word.toLowerCase())) return word.toUpperCase()
      return i === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word
    })
    .join(' ')
}

export const hoursText = (hours: number | null | undefined): string => (hours === null || hours === undefined ? '–' : `${hours}h`)
export const rateText = (rate: Rate | undefined): string => (rate === null || rate === undefined ? '–' : `${rate}%`)

/** Green from 95%, yellow from 90%, red below; grey when there is nothing to rate. */
export function rateTone(rate: Rate): 'green' | 'yellow' | 'red' | 'gray' {
  if (rate === null) return 'gray'
  return rate >= 95 ? 'green' : rate >= 90 ? 'yellow' : 'red'
}
