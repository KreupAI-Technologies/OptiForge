import { simulate, ModelInputs } from '../../../src/modules/production/services/simulation-model';

const inputs: ModelInputs = {
  hoursPerUnit: 1,
  costPerUnit: 10,
  leadTimeDays: 5,
  onTimePercent: 100,
  costShares: { material: 0.6, labor: 0.25, overhead: 0.15 },
};

const scenario = (demand: number[], params: Record<string, unknown> = {}): any => ({
  timeHorizonDays: 60,
  baselineScenario: {
    demandForecast: demand.map((quantity, i) => ({ period: `P${i + 1}`, quantity })),
    capacity: [{ resourceId: 'R1', availableHours: 200 }],
    inventory: [],
    hoursPerUnit: 1,
  },
  inputParameters: params,
});

describe('simulation model', () => {
  it('reports only what each period could make and ship', () => {
    // 200 hours over two periods = 100 units a period; demand [0, 200].
    const { results } = simulate(scenario([0, 200]), inputs);
    expect(results.kpis.throughput).toBe(100);
    expect(results.kpis.onTimeDelivery).toBe(50);
    expect(results.kpis.totalCost).toBe(1000);
    expect(results.inventoryProjections.map((p) => p.stockouts)).toEqual([0, 1]);
  });

  it('treats zero capacity with demand as an overload, never negative', () => {
    const out = simulate(scenario([100, 100], { capacityChange: -100 }), inputs);
    const k = out.results.kpis;
    expect(k.throughput).toBe(0);
    expect(k.utilization).toBe(999);
    expect(k.totalCost).toBe(0);
    expect(out.results.bottlenecks.map((b) => b.resourceId)).toEqual(['R1']);
    expect(out.recommendations.some((r) => /more hours/.test(r.recommendation))).toBe(true);
    // Sensitivity at -110% capacity is clamped, not negative.
    for (const s of out.sensitivity) {
      for (const i of s.impactOnKPI) {
        expect(k[i.kpi] + i.lowImpact).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
