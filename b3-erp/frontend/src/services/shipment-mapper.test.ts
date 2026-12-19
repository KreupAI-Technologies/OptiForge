import { mapApiShipment, toApiShipment } from './shipment.service';

describe('logistics shipment mapping', () => {
  it('maps an API shipment onto the screen model', () => {
    const s = mapApiShipment({
      id: 's1', shipmentNumber: 'SHP-00001', status: 'Confirmed', priority: 'High',
      salesOrderId: 'o1', referenceNumber: 'SO-1', destinationName: 'Acme', destinationCity: 'Pune',
      plannedDeliveryDate: '2026-12-24T00:00:00.000Z', totalWeight: '0',
      items: [{ id: 'i1', itemId: 'p1', itemCode: 'P-1', itemName: 'Sink', shippedQuantity: '2', unit: 'Nos', weight: '5' }],
      createdAt: '2026-12-19T08:00:00.000Z', updatedAt: 'u',
    });
    expect(s).toMatchObject({
      status: 'Pending', priority: 'High', orderId: 'o1', orderNumber: 'SO-1', customerName: 'Acme',
      city: 'Pune', expectedDeliveryDate: '2026-12-24', shipmentDate: '2026-12-19', totalItems: 2, totalWeight: 10,
    });
  });

  it('sends the quick form as an outbound customer shipment without invented items', () => {
    const body = toApiShipment({
      customerId: '', customerName: 'Acme', deliveryAddress: 'Pune, MH', city: 'Pune', state: 'MH',
      postalCode: '', country: 'India', expectedDeliveryDate: '2026-12-24', orderNumber: 'SO-1',
      totalWeight: 40, items: [],
    });
    expect(body).toMatchObject({
      shipmentType: 'Outbound', destinationType: 'Customer', destinationName: 'Acme',
      referenceNumber: 'SO-1', totalWeight: 40, items: [], destinationId: undefined,
    });
  });
});
