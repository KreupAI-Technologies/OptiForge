import { SimulationScenario } from '../entities/simulation-scenario.entity';

/**
 * A deterministic rough-cut capacity model for what-if scenarios.
 *
 * Inputs are the scenario's own baseline (demand per period, capacity hours
 * per resource, opening inventory) and its change parameters, plus rates
 * measured from completed work orders. The same inputs always give the same
 * results; nothing is random.
 *
 * Model, per run:
 * - demand = Σ baseline demand × (1 + demandChange%)
 * - capacity = (Σ resource hours + added resources × average resource hours)
 *   × (1 + capacityChange%) × (1 + average process efficiency gain%)
 * - required hours = demand × hours per unit
 * - capacity never goes below zero (a -100% or worse change means none)
 * - inventory: per period, make what demand needs beyond stock on hand, up
 *   to that period's share of capacity; a shortfall is a stockout
 * - throughput = units produced in that period loop (capacity can't be
 *   carried from an idle period to a busy one)
 * - utilisation = required ÷ capacity, capped at 999% (also when there is
 *   no capacity at all but there is demand)
 * - lead time = historical lead time × max(1, utilisation), i.e. it
 *   stretches once the plant is overloaded
 * - on-time = historical on-time % × share of demand shipped in its period
 * - cost = units produced × cost per unit, then each cost factor's change
 *   applied to its share (material, labour, overhead from history)
 * - required hours are spread over resources in proportion to their hours,
 *   so this is a rough-cut check, not a finite schedule
 */

export interface HistoricalRates {
  /** Completed work orders the rates come from. */
  sampleSize: number;
  costPerUnit: number | null;
  costShares: { material: number; labor: number; overhead: number } | null;
  leadTimeDays: number | null;
  onTimePercent: number | null;
}

export interface ModelInputs {
  hoursPerUnit: number;
  costPerUnit: number;
  leadTimeDays: number;
  onTimePercent: number;
  costShares: { material: number; labor: number; overhead: number };
}

type Results = NonNullable<SimulationScenario['simulationResults']>;
type Baseline = NonNullable<SimulationScenario['baselineScenario']> & {
  hoursPerUnit?: number;
  costPerUnit?: number;
};
type Params = NonNullable<SimulationScenario['inputParameters']>;

const BOTTLENECK_AT = 85;
/** Utilisation shown when demand far exceeds capacity, or there is none. */
const MAX_UTILIZATION = 999;

function utilizationPct(load: number, capacity: number): number {
  if (load <= 0) {
    return 0;
  }
  if (capacity <= 0) {
    return MAX_UTILIZATION;
  }
  return Math.min(MAX_UTILIZATION, (load / capacity) * 100);
}

/** What is missing before the scenario can run; empty when it can. */
export function missingInputs(scenario: SimulationScenario, rates: HistoricalRates): string[] {
  const b = (scenario.baselineScenario ?? {}) as Partial<Baseline>;
  const out: string[] = [];
  if (!b.demandForecast?.length) {
    out.push('baselineScenario.demandForecast');
  }
  if (!b.capacity?.length || sumBy(b.capacity, 'availableHours') <= 0) {
    out.push('baselineScenario.capacity');
  }
  if (!(Number(b.hoursPerUnit) > 0)) {
    out.push('baselineScenario.hoursPerUnit');
  }
  if (!(Number(b.costPerUnit) > 0) && rates.costPerUnit === null) {
    out.push(
      'baselineScenario.costPerUnit (no completed work orders with cost to measure it from)',
    );
  }
  return out;
}

export function resolveInputs(scenario: SimulationScenario, rates: HistoricalRates): ModelInputs {
  const b = scenario.baselineScenario as Baseline;
  return {
    hoursPerUnit: Number(b.hoursPerUnit),
    costPerUnit: Number(b.costPerUnit) > 0 ? Number(b.costPerUnit) : (rates.costPerUnit as number),
    // Without history, assume the plan holds: lead time of one period, all on time.
    leadTimeDays: rates.leadTimeDays ?? 1,
    onTimePercent: rates.onTimePercent ?? 100,
    costShares: rates.costShares ?? { material: 0.6, labor: 0.25, overhead: 0.15 },
  };
}

interface RunOutput {
  results: Results;
  demand: number;
  capacity: number;
}

function run(
  baseline: Baseline,
  params: Partial<Params>,
  inputs: ModelInputs,
  horizonDays: number,
): RunOutput {
  const demandChange = pct(params.demandChange);
  const capacityChange = pct(params.capacityChange);
  const gains = (params.processImprovements ?? []).map((p) => Number(p.efficiencyGain) || 0);
  const efficiency = Math.max(
    0,
    1 + (gains.length ? gains.reduce((a, g) => a + g, 0) / gains.length : 0) / 100,
  );

  const resources = baseline.capacity ?? [];
  const baseHours = sumBy(resources, 'availableHours');
  const avgResourceHours = resources.length ? baseHours / resources.length : 0;
  const addedUnits = (params.resourceAdditions ?? []).reduce(
    (a, r) => a + (Number(r.quantity) || 0),
    0,
  );
  const capacityScale = Math.max(0, 1 + capacityChange) * efficiency;
  const capacity = (baseHours + addedUnits * avgResourceHours) * capacityScale;

  const periods = baseline.demandForecast ?? [];
  const periodDemand = periods.map((p) =>
    Math.max(0, (Number(p.quantity) || 0) * (1 + demandChange)),
  );
  const demand = periodDemand.reduce((a, d) => a + d, 0);
  const required = demand * inputs.hoursPerUnit;
  const unitsCapacity = capacity / inputs.hoursPerUnit;
  const utilization = utilizationPct(required, capacity);
  const perPeriodUnits = periods.length ? unitsCapacity / periods.length : 0;

  // Inventory: opening stock, then produce up to capacity and ship demand each
  // period. Throughput, service and cost come from this loop, so they never
  // claim output that a period's capacity could not make.
  let onHand = sumBy(baseline.inventory ?? [], 'quantity');
  const openingInventory = onHand;
  let throughput = 0;
  let shipped = 0;
  const inventoryProjections = periods.map((p, i) => {
    const start = onHand;
    // Make what the period needs beyond stock on hand, up to capacity.
    const produced = Math.min(perPeriodUnits, Math.max(0, periodDemand[i] - onHand));
    throughput += produced;
    const available = onHand + produced;
    shipped += Math.min(available, periodDemand[i]);
    onHand = available - periodDemand[i];
    const stockout = onHand < 0 ? 1 : 0;
    if (onHand < 0) {
      onHand = 0;
    }
    return { period: p.period, averageInventory: round((start + onHand) / 2), stockouts: stockout };
  });
  const serviceRatio = demand > 0 ? Math.min(1, shipped / demand) : 1;

  // Cost by category, each scaled by its matching cost factor.
  const factor = (name: string) =>
    1 +
    pct(
      (params.costFactors ?? []).find((c) => c.factor?.toLowerCase().startsWith(name))
        ?.changePercent,
    );
  const base = throughput * inputs.costPerUnit;
  const categories = [
    { category: 'material', share: inputs.costShares.material },
    { category: 'labor', share: inputs.costShares.labor },
    { category: 'overhead', share: inputs.costShares.overhead },
  ].map((c) => ({
    category: c.category,
    baselineCost: round(base * c.share),
    simulatedCost: round(base * c.share * factor(c.category)),
  }));
  const totalCost = categories.reduce((a, c) => a + c.simulatedCost, 0);

  // Per resource: required hours spread in proportion to each resource's capacity.
  const resourceUtilization = resources.map((r) => {
    const hours = (Number(r.availableHours) || 0) * capacityScale;
    const share = baseHours > 0 ? (Number(r.availableHours) || 0) / baseHours : 0;
    const load = required * share * (capacity > 0 ? (baseHours * capacityScale) / capacity : 1);
    return {
      resourceId: r.resourceId,
      utilization: round(utilizationPct(load, hours)),
      idleTime: round(Math.max(0, hours - load)),
      overtimeRequired: round(Math.max(0, load - hours)),
    };
  });
  const avgInventory = inventoryProjections.length
    ? inventoryProjections.reduce((a, p) => a + p.averageInventory, 0) / inventoryProjections.length
    : openingInventory;
  const annualisedThroughput = horizonDays > 0 ? throughput * (365 / horizonDays) : throughput;

  return {
    demand,
    capacity,
    results: {
      kpis: {
        throughput: round(throughput),
        leadTime: round(inputs.leadTimeDays * Math.max(1, utilization / 100)),
        utilization: round(utilization),
        onTimeDelivery: round(inputs.onTimePercent * serviceRatio),
        inventoryTurns: avgInventory > 0 ? round(annualisedThroughput / avgInventory) : 0,
        totalCost: round(totalCost),
      },
      bottlenecks: resourceUtilization
        .filter((r) => r.utilization >= BOTTLENECK_AT)
        .map((r) => ({
          resourceId: r.resourceId,
          resourceName: r.resourceId,
          utilizationRate: r.utilization,
          // Orders (periods) that can't be met in full once this resource is over 100%.
          impactedOrders:
            r.utilization > 100 ? inventoryProjections.filter((p) => p.stockouts > 0).length : 0,
        })),
      resourceUtilization,
      inventoryProjections,
      costBreakdown: categories.map((c) => ({
        ...c,
        variance: round(c.simulatedCost - c.baselineCost),
      })),
    },
  };
}

export function simulate(scenario: SimulationScenario, inputs: ModelInputs) {
  const baseline = scenario.baselineScenario as Baseline;
  const horizon = Number(scenario.timeHorizonDays) || 30;
  const params = scenario.inputParameters ?? {};
  const sim = run(baseline, params, inputs, horizon);
  const base = run(baseline, {}, inputs, horizon);

  const higherIsBetter: Record<string, boolean> = {
    throughput: true,
    leadTime: false,
    utilization: true,
    onTimeDelivery: true,
    inventoryTurns: true,
    totalCost: false,
  };
  const comparison = Object.keys(higherIsBetter).map((metric) => {
    const b = (base.results.kpis as any)[metric] as number;
    const s = (sim.results.kpis as any)[metric] as number;
    const change = round(s - b);
    const better = higherIsBetter[metric] ? change > 0 : change < 0;
    return {
      metric,
      baseline: b,
      simulated: s,
      change,
      changePercent: b ? round((change / b) * 100) : 0,
      impact: change === 0 ? 'neutral' : better ? 'positive' : 'negative',
    };
  });

  const recommendations: NonNullable<SimulationScenario['recommendations']> = [];
  const util = sim.results.kpis.utilization;
  if (util > 100) {
    const shortHours = round(sim.demand * inputs.hoursPerUnit - sim.capacity);
    recommendations.push({
      priority: 1,
      area: 'capacity',
      recommendation: `Demand needs ${shortHours} more hours than the scenario provides; add capacity or overtime, or move demand.`,
      expectedBenefit: `On-time delivery back toward ${round(inputs.onTimePercent)}%`,
      implementationCost: round(
        shortHours * (inputs.costPerUnit / inputs.hoursPerUnit) * inputs.costShares.labor,
      ),
      roi: 0,
    });
  } else if (util < 60) {
    recommendations.push({
      priority: 2,
      area: 'capacity',
      recommendation: `Utilisation is ${util}%; capacity could be reduced or more demand taken on.`,
      expectedBenefit: 'Lower idle cost',
      implementationCost: 0,
      roi: 0,
    });
  }
  const stockouts = sim.results.inventoryProjections.filter((p) => p.stockouts > 0).length;
  if (stockouts) {
    recommendations.push({
      priority: 1,
      area: 'inventory',
      recommendation: `${stockouts} period(s) run out of stock; build ahead or raise opening inventory.`,
      expectedBenefit: 'Fewer late orders',
      implementationCost: 0,
      roi: 0,
    });
  }

  // Sensitivity: ±10 points on demand and capacity around the scenario's values.
  const sensitivity = (['demandChange', 'capacityChange'] as const).map((parameter) => {
    const baseValue = Number((params as any)[parameter]) || 0;
    const at = (v: number) =>
      run(baseline, { ...params, [parameter]: v }, inputs, horizon).results.kpis;
    const low = at(baseValue - 10);
    const high = at(baseValue + 10);
    return {
      parameter,
      lowValue: baseValue - 10,
      baseValue,
      highValue: baseValue + 10,
      impactOnKPI: (['throughput', 'utilization', 'onTimeDelivery', 'totalCost'] as const).map(
        (kpi) => ({
          kpi,
          lowImpact: round(low[kpi] - sim.results.kpis[kpi]),
          highImpact: round(high[kpi] - sim.results.kpis[kpi]),
        }),
      ),
    };
  });

  return { results: sim.results, comparison, recommendations, sensitivity };
}

function pct(v: unknown): number {
  return (Number(v) || 0) / 100;
}

function sumBy<T>(rows: T[], key: keyof T): number {
  return rows.reduce((a, r) => a + (Number(r[key]) || 0), 0);
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}
