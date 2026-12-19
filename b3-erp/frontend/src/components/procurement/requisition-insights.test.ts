import {
  performance,
  requisitionKpis,
  requisitionTrend,
  spendByDepartment,
  stageTimes,
  statusDistribution,
  topRequesters,
  type PrLike,
} from './requisition-insights'

const pr = (over: Partial<PrLike>): PrLike => ({
  status: 'Pending Approval',
  priority: 'Medium',
  requestDate: '2026-12-01T00:00:00',
  requiredDate: '2026-12-20',
  estimatedTotal: 1000,
  department: 'Production',
  requestedBy: 'u1',
  requestedByName: 'Anil',
  createdAt: '2026-12-01T09:00:00',
  ...over,
})
const today = new Date('2026-12-15T10:00:00')

const rows: PrLike[] = [
  pr({ priority: 'Urgent', requiredDate: '2026-12-10' }),
  pr({ status: 'Approved', approvedAt: '2026-12-03T00:00:00', estimatedTotal: 5000 }),
  pr({
    status: 'Converted to PO',
    requestDate: '2026-11-01T00:00:00',
    approvedAt: '2026-11-05T00:00:00',
    convertedAt: '2026-11-06T00:00:00',
    estimatedTotal: 2000,
    department: 'Maintenance',
    requestedBy: 'u2',
    requestedByName: 'Bina',
  }),
  pr({ status: 'Rejected', rejectedAt: '2026-12-02T00:00:00', estimatedTotal: 700 }),
  pr({ status: 'Draft', estimatedTotal: 9999 }),
]

it('kpis come from the rows', () => {
  const k = requisitionKpis(rows, today)
  expect(k.total).toBe(5)
  expect(k.pending).toBe(1)
  expect(k.urgentPending).toBe(1)
  expect(k.overduePending).toBe(1)
  expect(k.approved).toBe(2)
  expect(k.rejected).toBe(1)
  expect(k.approvalRate).toBe(67)
  expect(k.approvedValueThisMonth).toBe(5000)
  expect(k.avgDecisionDays).toBe(2.3) // 2, 4, 1 days
})

it('trend buckets raised, approved and rejected by month', () => {
  const t = requisitionTrend(rows, today)
  expect(t).toHaveLength(6)
  const dec = t[5]
  const nov = t[4]
  expect(dec.submitted).toBe(3) // draft not counted
  expect(dec.approved).toBe(1)
  expect(dec.rejected).toBe(1)
  expect(nov.submitted).toBe(1)
  expect(nov.approved).toBe(1)
})

it('status, stages, departments and requesters', () => {
  expect(statusDistribution(rows).map((s) => [s.name, s.value])).toEqual([
    ['Draft', 1], ['Pending', 1], ['Approved', 1], ['Ordered', 1], ['Rejected', 1],
  ])
  const st = stageTimes(rows)
  expect(st[1]).toEqual({ stage: 'Approved to PO', days: 1, count: 1 })
  expect(spendByDepartment(rows)).toEqual([
    { department: 'Production', amount: 6000, requisitions: 2 },
    { department: 'Maintenance', amount: 2000, requisitions: 1 },
  ])
  const top = topRequesters(rows)
  expect(top[0]).toMatchObject({ name: 'Anil', count: 3, value: 6700 })
  expect(top[1]).toMatchObject({ name: 'Bina', count: 1, avgDecisionDays: 4 })
})

it('performance is null with nothing decided', () => {
  expect(performance([pr({})]).map((p) => p.value)).toEqual([null, null, null])
  const p = performance(rows)
  expect(p[2].value).toBe(50)
})

describe('requisitionTimeline', () => {
  const { requisitionTimeline, daysInProcess } = jest.requireActual('./requisition-insights')
  const pr: any = {
    requestDate: '2026-12-01', createdAt: '2026-12-01T09:00:00Z', requestedByName: 'Asha',
    infoRequestedAt: '2026-12-02T10:00:00Z', infoRequestedBy: 'Ravi', infoRequestMessage: 'Need quotes',
    approvedAt: '2026-12-04T10:00:00Z', approvedByName: 'Ravi',
    purchaseOrders: [{ poId: 'p', poNumber: 'PO-1', createdAt: '2026-12-05T10:00:00Z' }],
  }

  it('lists recorded steps oldest first', () => {
    expect(requisitionTimeline(pr).map((e: any) => e.kind)).toEqual(['raised', 'info', 'approved', 'ordered'])
    expect(requisitionTimeline(pr)[1].note).toBe('Need quotes')
  })

  it('counts days to the decision, or to today while open', () => {
    expect(daysInProcess(pr)).toBe(3)
    expect(daysInProcess({ requestDate: '2026-12-01' } as any, new Date('2026-12-11T00:00:00Z'))).toBe(10)
  })
})
