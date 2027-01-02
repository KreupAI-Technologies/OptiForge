import { consumptionFigures } from '../../src/modules/project-management/services/material-consumption.service';

describe('consumptionFigures', () => {
  it.each([
    [90, 'Within Budget', 10],
    [100, 'Within Budget', 0],
    [110, 'Over Budget', -10],
    [111, 'Critical', -11],
  ])('planned 100, consumed %s is %s', (consumedQty, status, variancePercent) => {
    expect(consumptionFigures({ plannedQty: 100, consumedQty, unitCost: 2.5 })).toEqual({
      variance: 100 - consumedQty,
      variancePercent,
      totalCost: consumedQty * 2.5,
      status,
    });
  });

  it('marks use without a plan as critical', () => {
    expect(consumptionFigures({ consumedQty: 1 }).status).toBe('Critical');
  });
});
