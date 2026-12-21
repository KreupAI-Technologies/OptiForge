import { shipmentChargesTotal } from '../../../src/modules/logistics/services/shipment.service';

describe('shipmentChargesTotal', () => {
  it('adds the booking charges, reading decimal strings', () => {
    expect(
      shipmentChargesTotal({
        freightCharges: 1000,
        insuranceCharges: '250.50' as any,
        handlingCharges: 150,
      }),
    ).toBe(1400.5);
    expect(shipmentChargesTotal({})).toBe(0);
  });
});
