import { bidsByItem, rfqEvents } from './rfq-tab'

const rfq: any = {
  id: 'r1', rfqNumber: 'RFQ-1', title: 'Pumps', status: 'Under Evaluation', currency: 'INR',
  createdDate: '2026-12-01', requestedByName: 'Buyer',
  items: [{ id: 'l1', itemCode: 'P-1', itemName: 'Pump', quantity: 2, unit: 'nos' }],
  invitedVendors: [{ vendorId: 'v1', vendorName: 'Acme', sentAt: '2026-12-02T10:00:00Z' }],
  quotes: [
    { id: 'q1', vendorId: 'v1', vendorName: 'Acme', status: 'Received', currency: 'INR', totalAmount: 200, receivedAt: '2026-12-03T10:00:00Z',
      items: [{ rfqItemId: 'l1', itemCode: 'P-1', unitPrice: 100, leadTimeDays: 7, totalPrice: 200 }] },
    { id: 'q2', vendorId: 'v2', vendorName: 'Beta', status: 'Pending', items: [] },
  ],
}

it('compares received quotes per line', () => {
  expect(bidsByItem(rfq)).toEqual([
    { itemCode: 'P-1', itemName: 'Pump', quantity: 2, unit: 'nos', bids: [{ vendorName: 'Acme', unitPrice: 100, leadTimeDays: 7, totalPrice: 200 }] },
  ])
})

it('builds the history newest first', () => {
  expect(rfqEvents([rfq]).map((e) => e.action)).toEqual(['Quote received', 'Sent to vendor', 'Created'])
})
