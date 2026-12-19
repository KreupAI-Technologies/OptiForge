import { byType, compliance, deadlines, lifecycle, valueTrend, type ContractLike } from './contract-insights'

const c = (over: Partial<ContractLike>): ContractLike => ({
  id: 'C1', title: 'Steel supply', type: 'purchase', status: 'active', value: 1000,
  startDate: '2026-01-01', endDate: '2027-12-31', owner: 'Anil', compliance: 90, risk: 'low', autoRenew: false, ...over,
})
const today = new Date('2026-12-15T10:00:00')

it('trend counts live value at month end and new/ended value in the month', () => {
  const rows = valueTrend([c({}), c({ id: 'C2', value: 500, startDate: '2026-11-10', endDate: '2026-12-05' })], today)
  expect(rows).toHaveLength(6)
  const nov = rows[4]
  const dec = rows[5]
  expect(nov.new).toBe(500)
  expect(nov.active).toBe(1500)
  expect(dec.expired).toBe(500)
  expect(dec.active).toBe(1000)
})

it('groups by type and status', () => {
  const list = [c({}), c({ id: 'C2', type: 'nda', status: 'draft', value: 0 })]
  expect(byType(list)).toEqual([
    { type: 'Purchase', count: 1, value: 1000 },
    { type: 'NDA', count: 1, value: 0 },
  ])
  expect(lifecycle(list).map((s) => [s.stage, s.contracts])).toEqual([['Draft', 1], ['Active', 1]])
})

it('lists renewal and end dates due within 90 days, overdue ones flagged', () => {
  const list = [c({ renewalDate: '2026-12-01', endDate: '2027-01-31' }), c({ id: 'C3', endDate: '2028-01-01' })]
  expect(deadlines(list, today).map((d) => [d.title.split(':')[0], d.status])).toEqual([
    ['Renewal decision', 'overdue'],
    ['Contract ends', 'pending'],
  ])
})

it('compliance metrics come from live contracts', () => {
  const m = compliance([c({ risk: 'high', compliance: 70 }), c({ id: 'C2', renewalDate: '2027-06-01' })], today)
  expect(m.find((x) => x.metric === 'Average Compliance Score')!.value).toBe(80)
  expect(m.find((x) => x.metric === 'Low or Medium Risk')!.value).toBe(50)
  expect(m.find((x) => x.metric === 'Renewal Date Recorded')!.value).toBe(50)
})
