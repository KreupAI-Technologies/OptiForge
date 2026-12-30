import { fleetNames, fleetPeriod, ratingOf, shipmentView, tripFigures } from './logistics-view';

const fleet = fleetNames([{ id: 'v1', registrationNumber: 'TN37AB1234' }], [{ id: 'd1', fullName: 'Karthik Raja' }]);

describe('logistics-view', () => {
  it('names the vehicle and driver of a shipment and adds up its lines', () => {
    const view = shipmentView(
      { vehicleId: 'v1', driverId: 'd1', originCity: 'Pune', originName: 'Store', items: [{ shippedQuantity: '3' }, { orderedQuantity: 2 }], totalPackages: 9 },
      fleet
    );
    expect(view).toMatchObject({ vehicle: 'TN37AB1234', driver: 'Karthik Raja', origin: 'Pune', itemCount: 2, quantity: 5, expectedOn: '' });
  });

  it('counts packages when no lines were entered', () => {
    expect(shipmentView({ totalPackages: 9 }, fleet)).toMatchObject({ itemCount: 9, vehicle: '' });
  });

  it('works out punctuality only from trips with both times', () => {
    const trips = [
      { id: 't1', status: 'Completed', plannedEndTime: '2026-12-01T10:00:00Z', actualEndTime: '2026-12-01T12:00:00Z', actualStartTime: '2026-12-01T06:00:00Z', actualDistance: '100' },
      { id: 't2', status: 'Completed', plannedEndTime: '2026-12-03T10:00:00Z', actualEndTime: '2026-12-03T09:00:00Z', actualStartTime: '2026-12-02T06:00:00Z', actualDistance: 300 },
      { id: 't3', status: 'Completed' },
      { id: 't4', status: 'Cancelled' },
    ];
    const f = tripFigures(trips, [{ tripId: 't1', totalAmount: '500' }, { tripId: 'other', totalAmount: 9 }]);
    expect(f).toMatchObject({ trips: 4, completed: 3, cancelled: 1, onTime: 1, late: 1, onTimeRate: 50, averageDelay: 2, revenue: 500, averageDistance: 200, activeDays: 3 });
    expect(fleetPeriod(trips)).toEqual({ days: 3, from: '2026-12-01', to: '2026-12-03' });
  });

  it('gives zeros, not NaN, without trips', () => {
    expect(Object.values(tripFigures([], [])).every((n) => n === 0)).toBe(true);
    expect(fleetPeriod([])).toEqual({ days: 0, from: '', to: '' });
    expect(ratingOf(90)).toBe('excellent');
    expect(ratingOf(20)).toBe('poor');
  });
});
