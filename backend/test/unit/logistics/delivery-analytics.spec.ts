import {
  deliveryAnalytics,
  deliveryMetrics,
  laneRating,
} from '../../../src/modules/logistics/services/delivery-analytics';

const now = new Date('2026-12-19T12:00:00Z');
const ship = (o: Record<string, unknown>) =>
  ({ id: String(Math.random()), status: 'Delivered', ...o }) as any;

describe('delivery analytics', () => {
  it('measures on-time, transit, distance and cost', () => {
    const m = deliveryMetrics([
      ship({
        dispatchedDate: '2026-12-10T08:00:00Z',
        plannedDeliveryDate: '2026-12-11',
        actualDeliveryDate: '2026-12-11T08:00:00Z',
        actualDistance: 200,
        totalAmount: 5000,
      }),
      ship({
        dispatchedDate: '2026-12-10T08:00:00Z',
        plannedDeliveryDate: '2026-12-11',
        actualDeliveryDate: '2026-12-13T08:00:00Z',
        estimatedDistance: 100,
        freightCharges: 1000,
      }),
      ship({ status: 'Failed' }),
      ship({ status: 'In Transit' }),
    ]);
    expect(m).toMatchObject({
      shipments: 4,
      delivered: 2,
      failed: 1,
      inTransit: 1,
      measured: 2,
      onTime: 1,
      late: 1,
      onTimeRate: 50,
    });
    expect(m.avgTransitHours).toBe(48);
    expect(m.totalDistance).toBe(300);
    expect(m.avgDistance).toBe(150);
    expect(m.totalCost).toBe(6000);
    expect(m.costPerShipment).toBe(1500);
  });

  it('reports no rate when nothing was measured', () => {
    const m = deliveryMetrics([ship({ status: 'In Transit' })]);
    expect(m.onTimeRate).toBeNull();
    expect(laneRating(m)).toBe('unmeasured');
  });

  it('splits current vs previous period, lanes, filters and leaves out drafts/inbound', () => {
    const rows = [
      ship({
        dispatchedDate: '2026-12-15',
        originCity: 'Pune',
        destinationCity: 'Mumbai',
        destinationState: 'Maharashtra',
        shipmentMode: 'Road',
      }),
      ship({
        dispatchedDate: '2026-12-16',
        originCity: 'Pune',
        destinationCity: 'Mumbai',
        destinationState: 'Maharashtra',
        shipmentMode: 'Road',
      }),
      ship({
        dispatchedDate: '2026-12-17',
        originCity: 'Pune',
        destinationCity: 'Delhi',
        destinationState: 'Delhi',
        shipmentMode: 'Air',
      }),
      ship({
        dispatchedDate: '2026-11-05',
        originCity: 'Pune',
        destinationCity: 'Mumbai',
        destinationState: 'Maharashtra',
      }),
      ship({ status: 'Draft', dispatchedDate: '2026-12-15' }),
      ship({ shipmentType: 'Inbound', dispatchedDate: '2026-12-15' }),
    ];
    const r = deliveryAnalytics(rows, 30, {}, now);
    expect(r.current.shipments).toBe(3);
    expect(r.previous.shipments).toBe(1);
    expect(r.lanes[0]).toMatchObject({ lane: 'Pune → Mumbai', shipments: 2 });
    expect(r.trend).toHaveLength(6);
    expect(r.trend[5].shipments).toBe(3);
    expect(r.filters.modes).toEqual(['Air', 'Road']);
    expect(deliveryAnalytics(rows, 30, { mode: 'air' }, now).current.shipments).toBe(1);
    expect(deliveryAnalytics(rows, 30, { state: 'maharashtra' }, now).current.shipments).toBe(2);
  });
});
