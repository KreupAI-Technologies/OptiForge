import {
  capacityBottlenecks,
  capacitySummary,
  forecastSeries,
  surgeIndicators,
  toCapacityResources,
} from './capacity-insights';

const records = [
  { id: 'old', resourceId: 'm1', resourceName: 'Press', resourceType: 'machine', recordDate: '2026-12-01', baseCapacity: '100', currentCapacity: '100', currentDemand: '50', utilizationRate: '50', status: 'underutilized' },
  {
    id: 'new', resourceId: 'm1', resourceName: 'Press', resourceType: 'machine', recordDate: '2026-12-18',
    baseCapacity: '100', currentCapacity: '100', currentDemand: '95', utilizationRate: '95', status: 'strained',
    surgeCapacity: '20', flexibilityIndex: '0.6',
    demandForecast: [{ period: '2027-01', forecastedDemand: 130, capacityGap: 30, confidence: 80 }],
    flexibilityOptions: [
      { type: 'overtime', additionalCapacity: 15, leadTime: 1, cost: 1500, availability: 'available', constraints: ['Union cap'] },
      { type: 'subcontract', additionalCapacity: 40, leadTime: 7, cost: 8000, availability: 'limited' },
    ],
    bottlenecks: [{ process: 'Die change', severity: 'severe', impact: '2h/day', resolution: 'SMED' }],
  },
  { id: 'lab', resourceName: 'Welders', resourceType: 'labor', recordDate: '2026-12-18', baseCapacity: 50, currentCapacity: 50, currentDemand: 20, utilizationRate: 40, status: 'underutilized', isActive: true,
    demandForecast: [{ period: '2027-01', forecastedDemand: 30, capacityGap: 0, confidence: 70 }] },
  { id: 'off', resourceName: 'Old line', resourceType: 'machine', currentCapacity: 10, currentDemand: 50, isActive: false },
];

describe('capacity insights', () => {
  it('keeps the latest active record per resource', () => {
    const resources = toCapacityResources(records);
    expect(resources.map((r) => r.id)).toEqual(['new', 'lab']);
    expect(resources[0]).toEqual(expect.objectContaining({ maxCapacity: 120, flexibilityScore: 60, constraints: ['Union cap'] }));
    const s = capacitySummary(resources);
    expect(s.utilization).toBe(76.7);
    expect(s.atRisk).toBe(1);
    expect(s.surgeAvailable).toBe(20);
  });

  it('sums forecasts per period and flags shortfalls with the option that covers them', () => {
    expect(forecastSeries(records)).toEqual([
      { period: '2027-01', demand: 160, capacity: 150, surgeCapacity: 170, gap: 30, resources: 2 },
    ]);
    const surges = surgeIndicators(records);
    expect(surges).toHaveLength(1);
    expect(surges[0]).toEqual(expect.objectContaining({ resourceName: 'Press', surgeLevel: 'critical', gap: 30, estimatedCost: 8000 }));
    expect(surges[0].action).toMatch(/^subcontract \(\+40/);
  });

  it('lists recorded bottlenecks', () => {
    expect(capacityBottlenecks(records)).toEqual([expect.objectContaining({ resourceName: 'Press', severity: 'severe' })]);
  });
});
