import { deliverySummary, notifyMessage } from './project-notify';

const ships = [
  { shipmentNumber: 'SHP-2', status: 'Draft', totalPackages: '3', totalWeight: '40.5', destinationCity: 'Pune', destinationState: 'MH', plannedPickupDate: '2026-12-22T09:00:00Z', transportCompanyName: 'Blue Dart' },
  { shipmentNumber: 'SHP-1', status: 'Confirmed', totalPackages: 2, totalWeight: 10, plannedPickupDate: '2026-12-21T09:00:00Z', plannedDeliveryDate: '2026-12-23T00:00:00Z', transportCompanyName: 'Blue Dart' },
  { shipmentNumber: 'SHP-0', status: 'Cancelled', totalPackages: 99 },
];

describe('deliverySummary', () => {
  it('adds up open shipments only', () => {
    expect(deliverySummary(ships)).toEqual({
      shipments: ['SHP-2', 'SHP-1'],
      packages: 5,
      weightKg: 50.5,
      destination: 'Pune, MH',
      pickupDate: '2026-12-21T09:00:00Z',
      deliveryDate: '2026-12-23T00:00:00Z',
      deliveryWindow: '',
      carriers: ['Blue Dart'],
    });
  });

  it('prefers the coordinated site and date', () => {
    const d = deliverySummary(ships, { siteAddress: 'Plot 4, Hinjewadi', preferredDate: '2026-12-24', timeSlot: 'Morning' });
    expect(d).toMatchObject({ destination: 'Plot 4, Hinjewadi', deliveryDate: '2026-12-24', deliveryWindow: 'Morning' });
  });
});

describe('notifyMessage', () => {
  const project = { name: 'Kitchen', clientName: 'Taj', projectCode: 'PRJ-1' };
  it('writes a pickup request from the summary', () => {
    const m = notifyMessage('transporter', project, deliverySummary(ships), 'B3');
    expect(m.subject).toBe('Pickup request - Kitchen (PRJ-1)');
    expect(m.message).toContain('Shipments: SHP-2, SHP-1');
    expect(m.message).toContain('Packages: 5');
    expect(m.message).toContain('Total weight: 50.5 kg');
    expect(m.message).toContain('Logistics team, B3');
  });
  it('leaves out what is not recorded', () => {
    const m = notifyMessage('site', project, deliverySummary([]), '');
    expect(m.message).not.toMatch(/Packages|weight|Pickup|Destination/);
    expect(m.subject).toBe('Delivery to site - Kitchen (PRJ-1)');
  });
});
