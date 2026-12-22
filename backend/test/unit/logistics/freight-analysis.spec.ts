import { freightAnalysis } from '../../../src/modules/logistics/services/freight-charge.service';

describe('freightAnalysis', () => {
  it('compares billed charges with their estimate, per charge type', () => {
    const charge = (chargeType: string, totalAmount: number, actualAmount: number) =>
      ({ chargeType, totalAmount, actualAmount }) as any;
    expect(
      freightAnalysis([charge('Fuel', 100, 150), charge('Fuel', 100, 100), charge('Toll', 50, 0)]),
    ).toEqual({
      totalEstimated: 200,
      totalActual: 250,
      variance: 50,
      variancePercentage: 25,
      topVariances: [{ category: 'Fuel', estimated: 200, actual: 250 }],
    });
  });

  it('answers zeros without billed charges', () => {
    expect(freightAnalysis([])).toMatchObject({ variance: 0, variancePercentage: 0 });
  });
});
