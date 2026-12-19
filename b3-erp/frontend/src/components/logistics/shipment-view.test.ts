import { toShipmentView } from './shipment-view';

const base = { id: 's1', shipmentNumber: 'SHP-00001', status: 'In Transit', createdAt: '2026-12-01T08:00:00Z' };

describe('toShipmentView', () => {
  it('leaves fields the record lacks empty instead of inventing them', () => {
    const v = toShipmentView(base);
    expect(v.carrier).toBe('Not assigned');
    expect(v.vehicleNumber).toBe('');
    expect(v.driverPhone).toBe('');
    expect(v.trackingNumber).toBe('');
    expect(v.items).toEqual([]);
    expect(v.toLocation.contactPhone).toBe('');
    expect(v.createdBy).toBe('—');
    expect(v.status).toBe('in_transit');
  });

  it('maps the stored shipment', () => {
    const v = toShipmentView({
      ...base,
      status: 'Delivered',
      priority: 'Urgent',
      salesOrderId: 'so1',
      referenceNumber: 'SO-77',
      transportCompanyName: 'Blue Dart',
      vehicleNumber: 'KA01AB1234',
      driverName: 'Ravi K',
      originCountry: 'India',
      destinationCountry: 'UAE',
      freightCharges: '1000',
      insuranceCharges: 200,
      handlingCharges: 50,
      deliveredToName: 'Store',
      items: [{ itemCode: 'A', itemName: 'Panel', shippedQuantity: '2', unit: 'PCS', weight: 10, volume: 0.5 }],
    });
    expect(v).toMatchObject({
      orderType: 'sales_order',
      orderNumber: 'SO-77',
      priority: 'urgent',
      status: 'delivered',
      carrier: 'Blue Dart',
      shipmentType: 'international',
      freightCharges: 1000,
      otherCharges: 50,
      totalCharges: 1250,
      podReceived: true,
      totalWeight: 10,
    });
    expect(v.items[0]).toMatchObject({ quantity: 2, uom: 'PCS' });
  });

  it('keeps failed and returned shipments distinct', () => {
    expect(toShipmentView({ ...base, status: 'Failed' }).status).toBe('failed');
    expect(toShipmentView({ ...base, status: 'Returned' }).status).toBe('returned');
  });
});
