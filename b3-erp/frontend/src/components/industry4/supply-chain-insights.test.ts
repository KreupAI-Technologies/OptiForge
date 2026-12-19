import { leadTimeOrders, supplyFlow } from './supply-chain-insights';

const now = new Date('2026-12-19T00:00:00Z');

describe('supply chain insights', () => {
  const pos = [
    { id: 'p1', poNumber: 'PO-1', status: 'Fully Received', poDate: '2026-11-01', deliveryDate: '2026-11-15', approvedAt: '2026-11-02', vendorName: 'Acme', totalAmount: 1000, items: [{ itemName: 'Steel', orderedQuantity: 10 }, { itemName: 'Bolts', orderedQuantity: 5 }] },
    { id: 'p2', poNumber: 'PO-2', status: 'Partially Received', poDate: '2026-12-01', deliveryDate: '2026-12-10', approvedAt: '2026-12-01', vendorName: 'Acme', totalAmount: 500, items: [] },
    { id: 'p3', poNumber: 'PO-3', status: 'Approved', poDate: '2026-12-15', deliveryDate: '2026-12-30', approvedAt: '2026-12-15', vendorName: 'Bolt Co', totalAmount: 200, items: [] },
    { id: 'p4', poNumber: 'PO-4', status: 'Draft', poDate: '2026-12-15', deliveryDate: '2026-12-30', vendorName: 'Bolt Co', totalAmount: 900 },
  ];
  const grns = [
    { purchaseOrderId: 'p1', status: 'Posted', grnDate: '2026-11-12' },
    { purchaseOrderId: 'p1', status: 'Accepted', grnDate: '2026-11-18' },
    { poNumber: 'PO-2', status: 'Accepted', grnDate: '2026-12-08' },
    { purchaseOrderId: 'p3', status: 'Cancelled', grnDate: '2026-12-16' },
  ];

  it('lead times: committed POs only, receipts from GRNs, lateness vs delivery date', () => {
    const orders = leadTimeOrders(pos, grns, now);
    expect(orders.map((o) => o.poNumber)).toEqual(['PO-2', 'PO-1', 'PO-3']);
    const [p2, p1, p3] = orders;
    expect(p1).toMatchObject({ status: 'delivered', leadTimeDays: 14, actualLeadTimeDays: 17, variance: 3, actualDelivery: '2026-11-18', quantity: 15, item: 'Steel +1 more', priority: 'low' });
    expect(p2).toMatchObject({ status: 'delayed', variance: 9, priority: 'high' });
    expect(p2.milestones.find((m) => m.id === 'first-receipt')).toMatchObject({ status: 'completed', actualDate: '2026-12-08' });
    expect(p3).toMatchObject({ status: 'processing', variance: 0, priority: 'low' });
    expect(p3.milestones.find((m) => m.id === 'first-receipt')!.status).toBe('current');
  });

  it('flow: open POs by supplier with late count, open shipments with lateness', () => {
    const v = supplyFlow(
      pos,
      [
        { id: 's1', shipmentNumber: 'SHP-1', status: 'In Transit', expectedDeliveryDate: '2026-12-18', customerName: 'Hotel', city: 'Pune' },
        { id: 's2', shipmentNumber: 'SHP-2', status: 'Pending', expectedDeliveryDate: '2026-12-22', customerName: 'Cafe' },
        { id: 's3', shipmentNumber: 'SHP-3', status: 'Delivered', expectedDeliveryDate: '2026-12-01' },
      ],
      now,
    );
    expect(v.inbound).toEqual([
      expect.objectContaining({ vendor: 'Acme', openOrders: 1, openValue: 500, late: 1, nextDue: null }),
      expect.objectContaining({ vendor: 'Bolt Co', openOrders: 1, openValue: 200, late: 0, nextDue: '2026-12-30' }),
    ]);
    expect(v.outbound.map((s) => [s.number, s.late])).toEqual([['SHP-1', true], ['SHP-2', false]]);
    expect(v.totals).toEqual({ openPOs: 2, openValue: 700, latePOs: 1, inTransit: 1, lateShipments: 1 });
    expect(v.outboundByStatus).toContainEqual({ status: 'Delivered', count: 1 });
  });
});
