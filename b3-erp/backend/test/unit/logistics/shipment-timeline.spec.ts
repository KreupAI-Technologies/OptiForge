import { buildShipmentTimeline } from '../../../src/modules/logistics/services/shipment-timeline';

const ship = (o: Record<string, unknown> = {}) => ({
  status: 'Draft',
  createdAt: '2026-12-01T08:00:00Z',
  originName: 'Plant 1',
  destinationName: 'Site A',
  ...o,
});

describe('buildShipmentTimeline', () => {
  it('marks only what was recorded for a new shipment', () => {
    const t = buildShipmentTimeline(ship({ estimatedDeliveryDate: '2026-12-05' }), []);
    expect(t.milestones.map((m) => [m.key, m.reached])).toEqual([
      ['created', true],
      ['dispatched', false],
      ['in_transit', false],
      ['delivered', false],
    ]);
    const delivered = t.milestones[3];
    expect(delivered.expected).toBe(true);
    expect(delivered.at).toBe('2026-12-05T00:00:00.000Z');
    expect(t.currentLocation).toBeNull();
  });

  it('does not infer milestones from the status alone', () => {
    const t = buildShipmentTimeline(ship({ status: 'In Transit' }), []);
    expect(t.milestones.find((m) => m.key === 'in_transit')!.reached).toBe(false);
  });

  it('uses events, oldest first, and the latest located one as current location', () => {
    const t = buildShipmentTimeline(ship({ status: 'Delivered' }), [
      { eventType: 'Delivered', eventTimestamp: '2026-12-03T10:00:00Z', locationName: 'Site A' },
      {
        eventType: 'Dispatched',
        eventTimestamp: '2026-12-02T09:00:00Z',
        locationName: 'Plant 1',
        vehicleNumber: 'KA01AB1234',
        driverName: 'Ravi',
      },
      {
        eventType: 'Checkpoint Reached',
        eventTimestamp: '2026-12-02T15:00:00Z',
        locationName: 'Hosur toll',
      },
      { eventType: 'Delayed', eventTimestamp: '2026-12-02T16:00:00Z', isException: true },
    ]);
    expect(t.events.map((e) => e.eventType)).toEqual([
      'Dispatched',
      'Checkpoint Reached',
      'Delayed',
      'Delivered',
    ]);
    expect(t.milestones.map((m) => m.reached)).toEqual([true, true, true, true]);
    expect(t.milestones[1].detail).toBe('KA01AB1234 · Ravi');
    expect(t.milestones[2].location).toBe('Hosur toll');
    expect(t.currentLocation).toBe('Site A');
    expect(t.lastUpdate).toBe('2026-12-03T10:00:00.000Z');
    expect(t.openExceptions).toBe(1);
  });

  it('falls back to dates stored on the shipment', () => {
    const t = buildShipmentTimeline(
      ship({
        status: 'Delivered',
        dispatchedDate: '2026-12-02T09:00:00Z',
        actualDeliveryDate: '2026-12-03T10:00:00Z',
      }),
      [],
    );
    expect(t.milestones[1]).toMatchObject({ reached: true, location: 'Plant 1' });
    expect(t.milestones[3]).toMatchObject({
      reached: true,
      expected: false,
      location: 'Site A',
      at: '2026-12-03T10:00:00.000Z',
    });
  });

  it('ends with cancellation instead of delivery', () => {
    const t = buildShipmentTimeline(
      ship({ status: 'Cancelled', cancellationReason: 'Order withdrawn' }),
      [],
    );
    expect(t.milestones[3]).toMatchObject({
      key: 'cancelled',
      reached: true,
      detail: 'Order withdrawn',
    });
  });

  it('ignores resolved exceptions and bad timestamps', () => {
    const t = buildShipmentTimeline(ship(), [
      {
        eventType: 'Delayed',
        eventTimestamp: '2026-12-02T16:00:00Z',
        isException: true,
        isResolved: true,
      },
      { eventType: 'Location Update', eventTimestamp: 'not a date' },
    ]);
    expect(t.openExceptions).toBe(0);
    expect(t.events).toHaveLength(1);
  });
});
