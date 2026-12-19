import {
  byDepartment,
  processEfficiency,
  quoteComparison,
  responseTimes,
  rfqKpis,
  rfqTrend,
  savingsSummary,
  supplierParticipation,
  type RfqLike,
} from './rfq-insights'
import type { VendorQuote } from '@/services/procurement-rfq.service'

const quote = (over: Partial<VendorQuote>): VendorQuote =>
  ({
    id: 'Q1', rfqId: 'R1', vendorId: 'V1', vendorCode: 'V1', vendorName: 'Acme', status: 'Received',
    currency: 'INR', subtotal: 0, discountPercentage: 0, discountAmount: 0, taxAmount: 0, shippingCost: 0,
    totalAmount: 900, items: [], receivedAt: '2026-12-04T10:00:00', ...over,
  }) as VendorQuote

const rfq = (over: Partial<RfqLike>): RfqLike => ({
  status: 'Sent',
  department: 'Production',
  createdDate: '2026-12-01T00:00:00',
  responseDeadline: '2026-12-18',
  estimatedBudget: 1000,
  invitedVendors: [
    { vendorId: 'V1', vendorCode: 'V1', vendorName: 'Acme', email: '', sentAt: '2026-12-02T10:00:00' },
    { vendorId: 'V2', vendorCode: 'V2', vendorName: 'Bolt', email: '' },
  ],
  quotes: [],
  createdAt: '2026-12-01T00:00:00',
  updatedAt: '2026-12-01T00:00:00',
  ...over,
})
const today = new Date('2026-12-15T10:00:00')

const rows: RfqLike[] = [
  rfq({ quotes: [quote({})] }),
  rfq({
    status: 'Awarded',
    awardedVendorId: 'V2',
    awardedVendorName: 'Bolt',
    awardedQuoteId: 'Q2',
    awardedAt: '2026-12-11T00:00:00',
    quotes: [
      quote({ receivedAt: '2026-12-20T00:00:00' }),
      quote({ id: 'Q2', vendorId: 'V2', vendorName: 'Bolt', totalAmount: 800, status: 'Selected', receivedAt: '2026-12-03T10:00:00', items: [{ leadTimeDays: 12 } as any] }),
    ],
  }),
  rfq({ status: 'Cancelled', department: 'Maintenance', updatedAt: '2026-11-20T00:00:00', createdDate: '2026-11-01T00:00:00' }),
  rfq({ status: 'Draft', invitedVendors: [], estimatedBudget: 0 }),
]

it('kpis from RFQs and their quotes', () => {
  const k = rfqKpis(rows, today)
  expect(k.total).toBe(4)
  expect(k.active).toBe(1)
  expect(k.closingSoon).toBe(1)
  expect(k.openValue).toBe(1000)
  expect(k.invited).toBe(6)
  expect(k.responded).toBe(3)
  expect(k.responseRate).toBe(50)
  expect(k.avgCycleDays).toBe(10)
  expect(k.savings).toBe(200)
})

it('trend, departments and suppliers', () => {
  const t = rfqTrend(rows, today)
  expect(t[5]).toMatchObject({ created: 3, awarded: 1, cancelled: 0 })
  expect(t[4]).toMatchObject({ created: 1, cancelled: 1 })
  expect(byDepartment(rows)[0]).toEqual({ department: 'Production', count: 3, value: 2000 })
  const s = supplierParticipation(rows)
  expect(s.find((x) => x.supplier === 'Bolt')).toMatchObject({ invited: 3, quoted: 1, won: 1, winRate: 100 })
  expect(s.find((x) => x.supplier === 'Acme')).toMatchObject({ quoted: 2, won: 0, winRate: 0 })
})

it('response times, savings, efficiency and comparison', () => {
  const r = responseTimes(rows)
  expect(r.quotes).toBe(3)
  expect(r.onTimeRate).toBe(67) // the quote received on 20 Dec missed the 18 Dec deadline
  expect(savingsSummary(rows)).toMatchObject({ total: 200, avgPct: 20, basis: 1 })
  expect(processEfficiency(rows)).toMatchObject({ closed: 2, awardRate: 50, cancellationRate: 50 })
  const cmp = quoteComparison(rows[1])
  expect(cmp.map((c) => [c.vendorName, c.total, c.awarded, c.leadTimeDays])).toEqual([
    ['Bolt', 800, true, 12],
    ['Acme', 900, false, null],
  ])
  expect(cmp[0].vsBudgetPct).toBe(-20)
})
