import { carrierActivity, dockSummary, fleetSummary, freightBreakdown, freightByMonth } from './logistics-insights';

const charge = (over: Record<string, unknown>) => ({
  id: 'x', shipmentId: 's1', chargeType: 'Base Freight', chargeName: '', totalAmount: 0, isPaid: false, createdAt: '2026-12-01T00:00:00Z', ...over,
}) as any;

describe('logistics insights', () => {
  it('splits freight by type and per shipment', () => {
    const r = freightBreakdown([
      charge({ totalAmount: '300' }),
      charge({ chargeType: 'Fuel Surcharge', totalAmount: 100, isPaid: true }),
      charge({ shipmentId: 's2', totalAmount: 600 }),
    ]);
    expect(r.total).toBe(1000);
    expect(r.rows[0]).toEqual({ type: 'Base Freight', amount: 900, share: 90 });
    expect(r.shipments).toBe(2);
    expect(r.perShipment).toBe(500);
    expect(r.unpaid).toBe(900);
    expect(freightBreakdown([]).perShipment).toBe(0);
  });

  it('groups freight by month, oldest first', () => {
    const r = freightByMonth([
      charge({ totalAmount: 5, createdAt: '2026-12-03T00:00:00Z' }),
      charge({ totalAmount: 7, createdAt: '2026-11-03T00:00:00Z' }),
      charge({ totalAmount: 1, createdAt: '2026-12-09T00:00:00Z' }),
    ]);
    expect(r).toEqual([{ month: '2026-11', amount: 7 }, { month: '2026-12', amount: 6 }]);
  });

  it('summarises docks and the yard queue', () => {
    const d = dockSummary(
      [
        { id: '1', doorNo: 'D1', status: 'Available' } as any,
        { id: '2', doorNo: 'D2', status: 'occupied', currentVehicle: 'MH1' } as any,
      ],
      [
        { id: 'a', vehicleNo: 'A', status: 'waiting', waitTime: 30 } as any,
        { id: 'b', vehicleNo: 'B', status: 'checked-in', waitTime: '10' } as any,
        { id: 'c', vehicleNo: 'C', status: 'departed', waitTime: 99 } as any,
      ],
    );
    expect(d).toMatchObject({ doors: 2, available: 1, occupied: 1, utilisation: 50, inYard: 2, avgWait: 20 });
    expect(d.waiting.map((v) => v.vehicleNo)).toEqual(['A', 'B']);
  });

  it('counts the fleet by GPS state', () => {
    const s = fleetSummary([
      { moving: true, silent: false, trip: {}, latitude: 1, longitude: 2 } as any,
      { moving: false, silent: true, trip: {}, latitude: null, longitude: null } as any,
    ]);
    expect(s).toEqual({ vehicles: 2, moving: 1, onTrip: 2, silent: 1, noFix: 1 });
  });
});

describe('carrierActivity', () => {
  it('lists carrier and shipment milestones newest first', () => {
    const feed = carrierActivity(
      { createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' },
      [
        { id: 's', shipmentNumber: 'SHP-1', status: 'Delivered', destinationName: 'Site A', dispatchedDate: '2026-02-01T00:00:00Z', actualDeliveryDate: '2026-02-03T00:00:00Z' },
        { id: 't', shipmentNumber: 'SHP-2', status: 'Draft' },
      ],
    );
    expect(feed.map((e: { text: string }) => e.text)).toEqual(['SHP-1 delivered', 'SHP-1 dispatched to Site A', 'Carrier added']);
  });
});
