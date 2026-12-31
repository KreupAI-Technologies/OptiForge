import {
  planPeriods,
  planRemarks,
  planTotals,
} from '../../../src/modules/production/services/aggregate-plan-engine';

const month = (period: string, demand: number, production: number, inventory: number) => ({
  period,
  demand,
  production,
  inventory,
  regularTimeCapacity: 100,
  overtimeCapacity: 20,
});
const rates = {
  unitsPerWorker: 10,
  startingWorkers: 8,
  regularCostPerUnit: 50,
  overtimeCostPerUnit: 80,
  subcontractCostPerUnit: 120,
  holdingCostPerUnit: 2,
  hiringCostPerWorker: 500,
  layoffCostPerWorker: 300,
};

describe('aggregate plan months', () => {
  const [a, b] = planPeriods([month('Jan', 100, 130, 40), month('Feb', 90, 60, 10)], rates);

  it('fills regular time first, then overtime, then subcontracting', () => {
    expect(a).toMatchObject({
      beginningInventory: 10,
      regularTimeProduction: 100,
      overtimeProduction: 20,
      subcontractingProduction: 10,
    });
    expect(b).toMatchObject({ beginningInventory: 40, regularTimeProduction: 60 });
  });

  it('staffs each month from the team of the month before', () => {
    expect(a).toMatchObject({ requiredWorkers: 10, hiredWorkers: 2, laidOffWorkers: 0 });
    expect(b).toMatchObject({ requiredWorkers: 6, hiredWorkers: 0, laidOffWorkers: 4 });
  });

  it('costs the months, and the plan adds them up', () => {
    expect(a.totalCost).toBe(5000 + 80 + 1600 + 1200 + 1000);
    expect(b.totalCost).toBe(3000 + 20 + 1200);
    const totals = planTotals([a, b]);
    expect(totals).toMatchObject({ totalDemand: 190, totalProduction: 190, endingInventory: 10 });
    expect(totals.costs).toMatchObject({
      overtimeCost: 1600,
      firingCost: 1200,
      totalCost: a.totalCost + b.totalCost,
    });
  });

  it('takes a month without a capacity as regular time, and a plan without staffing has no workers', () => {
    const [only] = planPeriods([{ period: 'Q1', demand: 5, production: 5, inventory: 0 }], {});
    expect(only).toMatchObject({
      regularTimeProduction: 5,
      subcontractingProduction: 0,
      requiredWorkers: 0,
      totalCost: 0,
    });
  });

  it('remarks only on what the months show', () => {
    expect(planRemarks([b])).toEqual([]);
    expect(planRemarks([a, { period: 'Mar', inventory: -4 }]).map((r) => r.action)).toEqual([
      'Plan more production in Mar',
      'Make stock ahead of Jan',
      'Check the overtime in Jan',
    ]);
  });
});
