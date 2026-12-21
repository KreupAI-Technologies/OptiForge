import { scoreCarriers } from '../../../src/modules/logistics/services/carrier-scorecard';

describe('scoreCarriers', () => {
  const ship = (over: Record<string, unknown>) => ({
    id: String(Math.random()),
    transportCompanyId: 'c1',
    status: 'Delivered',
    plannedDeliveryDate: null,
    actualDeliveryDate: null,
    dispatchedDate: null,
    freightCharges: 0,
    ...over,
  });

  it('measures on-time against the planned day and skips drafts and cancelled', () => {
    const scores = scoreCarriers(
      [
        ship({ plannedDeliveryDate: '2026-12-10', actualDeliveryDate: '2026-12-10T18:00:00Z' }),
        ship({ plannedDeliveryDate: '2026-12-10', actualDeliveryDate: '2026-12-12T09:00:00Z' }),
        ship({ status: 'Delivered' }),
        ship({ status: 'In Transit' }),
        ship({ status: 'Failed' }),
        ship({ status: 'Draft' }),
        ship({ status: 'Cancelled' }),
      ],
      [],
    );
    const s = scores.get('c1')!;
    expect(s.shipments).toBe(5);
    expect(s.delivered).toBe(3);
    expect(s.measured).toBe(2);
    expect(s.onTime).toBe(1);
    expect(s.late).toBe(1);
    expect(s.onTimeRate).toBe(50);
    expect(s.active).toBe(1);
    expect(s.failed).toBe(1);
  });

  it('prices a shipment from its charge rows, else from its own freight field', () => {
    const scores = scoreCarriers(
      [ship({ id: 's1', freightCharges: 999 }), ship({ id: 's2', freightCharges: '250.50' })],
      [
        { shipmentId: 's1', transportCompanyId: 'c1', totalAmount: '400' },
        { shipmentId: 's1', transportCompanyId: null, totalAmount: 100 },
        { shipmentId: null, transportCompanyId: 'c2', totalAmount: 75 },
      ],
    );
    expect(scores.get('c1')!.freightCost).toBe(750.5);
    expect(scores.get('c1')!.avgCostPerShipment).toBe(375.25);
    expect(scores.get('c2')!.freightCost).toBe(75);
    expect(scores.get('c2')!.shipments).toBe(0);
  });

  it('averages transit days and reports null when nothing is measurable', () => {
    const scores = scoreCarriers(
      [
        ship({
          dispatchedDate: '2026-12-01T00:00:00Z',
          actualDeliveryDate: '2026-12-03T00:00:00Z',
        }),
        ship({
          dispatchedDate: '2026-12-01T00:00:00Z',
          actualDeliveryDate: '2026-12-02T00:00:00Z',
        }),
        ship({ transportCompanyId: 'c3', status: 'In Transit' }),
      ],
      [],
    );
    expect(scores.get('c1')!.avgTransitDays).toBe(1.5);
    expect(scores.get('c3')!.avgTransitDays).toBeNull();
    expect(scores.get('c3')!.onTimeRate).toBeNull();
  });
});
