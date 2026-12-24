import { setOptionLists } from '@/lib/option-lists';
import { estimateFreight, shipmentBody, shipmentToForm } from './shipment-form';

const form = {
  referenceType: 'Sales Order', referenceNumber: 'SO-1', trackingNumber: '', carrierService: 'Air Express',
  vehicleNumber: 'MH01AB1234', vehicleType: '14 Feet', driverName: 'Ravi', driverPhone: '99', driverLicense: '',
  fromWarehouse: 'WH-1', fromAddress: 'Plot 4', fromCity: 'Pune', fromState: 'MH', fromPincode: '411001', fromContactPerson: '', fromContactPhone: '',
  toCustomer: 'Taj', toAddress: 'Colaba', toCity: 'Mumbai', toState: 'MH', toPincode: '400001', toContactPerson: '', toContactPhone: '',
  priority: 'urgent' as const, scheduledPickupDate: '2026-12-20', scheduledPickupTime: '09:00', expectedDeliveryDate: '2026-12-21', expectedDeliveryTime: '17:00',
  shipmentType: 'Domestic', serviceType: 'Door to Door', paymentTerms: 'Prepaid', insuranceRequired: true, insuranceValue: 50000,
  freightCharges: 1000, insuranceCharges: 250, loadingCharges: 100, unloadingCharges: 50, packagingCharges: 0, otherCharges: 0,
  specialInstructions: '', remarks: 'Fragile',
};

describe('shipmentBody', () => {
  it('maps the form onto the shipments API', () => {
    setOptionLists([{
      key: 'units', name: 'Units', module: 'Shared', locked: false, source: null, defaultValue: 'Nos',
      values: [{ value: 'Kg', label: 'Kg', isActive: true }, { value: 'Nos', label: 'Nos', isActive: true }],
    }]);
    const b = shipmentBody(form, [
      { itemId: 'i1', itemCode: 'OVN', itemName: 'Oven', quantity: 2, weight: 40, volume: 0.5, packageType: 'Crates', remarks: '' },
      { itemCode: '', itemName: '', quantity: 0, weight: 0, volume: 0, packageType: 'Boxes', remarks: '' },
    ], { transportCompanyId: 'tc1', warehouseName: 'Main', salesOrderId: 'so-uuid' });
    expect(b).toMatchObject({
      shipmentType: 'Outbound', priority: 'Urgent', shipmentMode: 'Air', salesOrderId: 'so-uuid', transportCompanyId: 'tc1',
      originName: 'Main', destinationName: 'Taj', totalPackages: 2, totalWeight: 80, declaredValue: 50000,
      freightCharges: 1000, handlingCharges: 150, trackingNumber: undefined,
    });
    expect(b.items).toHaveLength(1);
    expect(b.items[0]).toMatchObject({ itemId: 'i1', orderedQuantity: 2, unit: 'Nos', itemDescription: 'Crates' });
    expect(b.notes).toContain('Vehicle MH01AB1234 (14 Feet)');
  });
});

describe('estimateFreight', () => {
  const on = new Date('2026-12-20');
  const rates = [
    { rateCode: 'GEN', serviceType: 'standard', destination: '', baseRate: 500, perKgRate: 10, fuelSurcharge: 10, minWeight: 0, maxWeight: 1000, effectiveFrom: '2026-01-01', effectiveTo: null, isActive: true },
    { rateCode: 'MUM', serviceType: 'standard', destination: 'Mumbai', baseRate: 300, perKgRate: 8, fuelSurcharge: 0, minWeight: 0, maxWeight: 1000, effectiveFrom: '2026-01-01', effectiveTo: null, isActive: true },
    { rateCode: 'OLD', serviceType: 'standard', destination: 'Mumbai', baseRate: 1, perKgRate: 1, fuelSurcharge: 0, minWeight: 0, maxWeight: 0, effectiveFrom: '2025-01-01', effectiveTo: '2025-12-31', isActive: true },
  ];
  it('prefers the destination line', () => {
    expect(estimateFreight(rates, { weightKg: 100, destinationCity: 'mumbai', on })).toEqual({ amount: 1100, rateCode: 'MUM' });
  });
  it('falls back to a general line and adds fuel', () => {
    expect(estimateFreight(rates, { weightKg: 100, destinationCity: 'Delhi', on })).toEqual({ amount: 1650, rateCode: 'GEN' });
  });
  it('has no estimate outside the weight bands', () => {
    expect(estimateFreight(rates, { weightKg: 5000, destinationCity: 'Delhi', on })).toBeNull();
  });
});

describe('shipmentToForm', () => {
  it('reads back what shipmentBody wrote', () => {
    const items = [{ itemId: 'i1', itemCode: 'OVN', itemName: 'Oven', quantity: 2, weight: 40, volume: 0.5, packageType: 'Crates', remarks: 'Top load' }];
    const body = shipmentBody(form, items, { transportCompanyId: 'tc1', warehouseName: 'Main', salesOrderId: 'so-uuid' });
    const back = shipmentToForm({ ...body, originId: 'WH-1', transportCompanyName: 'Blue Dart' } as never);
    expect(back.form).toMatchObject({
      referenceType: 'Sales Order', referenceNumber: 'SO-1', carrier: 'Blue Dart', carrierService: 'Air Express',
      vehicleNumber: 'MH01AB1234', vehicleType: '14 Feet', driverName: 'Ravi', driverPhone: '99', driverLicense: '',
      fromWarehouse: 'WH-1', toCustomer: 'Taj', priority: 'urgent',
      scheduledPickupDate: '2026-12-20', scheduledPickupTime: '09:00', expectedDeliveryDate: '2026-12-21', expectedDeliveryTime: '17:00',
      shipmentType: 'Domestic', serviceType: 'Door to Door', paymentTerms: 'Prepaid',
      insuranceRequired: true, insuranceValue: 50000, freightCharges: 1000, loadingCharges: 150, remarks: 'Fragile',
    });
    expect(back.items).toEqual(items);
    expect(back.refs).toEqual({ transportCompanyId: 'tc1', salesOrderId: 'so-uuid' });
    // Saving the read-back form writes the same notes again, not twice.
    expect(shipmentBody(back.form, back.items, back.refs).notes).toBe(body.notes);
  });

  it('keeps a driver licence apart from the phone', () => {
    const back = shipmentToForm({ notes: 'Driver Ravi, licence KA123' });
    expect(back.form).toMatchObject({ driverName: 'Ravi', driverPhone: '', driverLicense: 'KA123' });
  });
});
