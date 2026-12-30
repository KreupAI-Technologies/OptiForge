import { resourceLoads } from './resource-load';

const booking = (resourceId: string, allocatedHours: number, startTime: string, status = 'planned') => ({
  resourceType: 'machine', resourceId, resourceName: resourceId, allocatedHours, startTime, status, workOrderId: 'WO-1',
});

describe('resourceLoads', () => {
  it('compares the booked hours with the working hours of the period', () => {
    const rows = resourceLoads(
      [booking('Laser', 8, '2026-12-01T08:00'), booking('Laser', 8, '2026-12-02T08:00'), booking('Press', 2, '2026-12-01T08:00'), booking('Press', 50, '2026-12-01T08:00', 'cancelled')],
      [{ workingHoursPerDay: '8' }]
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ resourceName: 'Laser', totalCapacity: 16, allocatedCapacity: 16, utilizationPercent: 100, status: 'overloaded', workOrders: ['WO-1'] });
    expect(rows[1]).toMatchObject({ allocatedCapacity: 2, availableCapacity: 14, status: 'underutilized' });
  });

  it('counts every day a booking runs over', () => {
    const long = { ...booking('Laser', 12, '2026-12-01T08:00'), endTime: '2026-12-02T12:00' };
    expect(resourceLoads([long], [{ workingHoursPerDay: 8 }])[0]).toMatchObject({ totalCapacity: 16, utilizationPercent: 75, status: 'optimal' });
  });

  it('shows no capacity without work centers', () => {
    expect(resourceLoads([booking('Laser', 8, '2026-12-01')], [])[0]).toMatchObject({ totalCapacity: 0, utilizationPercent: 0 });
  });
});
