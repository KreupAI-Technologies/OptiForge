/** What the planner types for a month, and what the server works out from it. */
export interface PlanPeriod {
  period: string;
  demand: number;
  production: number;
  inventory: number;
  regularTimeCapacity?: number;
  overtimeCapacity?: number;
  [figure: string]: unknown;
}

/** Costs and staffing the monthly figures are worked out with. */
export interface PlanRates {
  /** Units one worker makes in a month of regular time. */
  unitsPerWorker?: number;
  /** People on the team before the first month. */
  startingWorkers?: number;
  regularCostPerUnit?: number;
  overtimeCostPerUnit?: number;
  subcontractCostPerUnit?: number;
  /** Keeping one unit in stock for a month. */
  holdingCostPerUnit?: number;
  hiringCostPerWorker?: number;
  layoffCostPerWorker?: number;
}

export interface PlannedPeriod extends PlanPeriod {
  beginningInventory: number;
  regularTimeProduction: number;
  overtimeProduction: number;
  subcontractingProduction: number;
  requiredWorkers: number;
  hiredWorkers: number;
  laidOffWorkers: number;
  productionCost: number;
  inventoryCost: number;
  overtimeCost: number;
  subcontractingCost: number;
  hiringCost: number;
  layoffCost: number;
  totalCost: number;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
const money = (n: number) => Math.round(n * 100) / 100;

/**
 * Splits each month's production over regular time, overtime and
 * subcontracting (in that order, up to the capacity given), staffs the
 * regular time, and costs it. A month without a regular capacity is taken to
 * fit in regular time.
 */
export function planPeriods(periods: PlanPeriod[], rates: PlanRates): PlannedPeriod[] {
  const perWorker = num(rates.unitsPerWorker);
  let workers = num(rates.startingWorkers);
  let stock: number | null = null;
  return periods.map((p) => {
    const demand = num(p.demand);
    const production = num(p.production);
    const inventory = Number(p.inventory) || 0;
    const opening: number = stock ?? inventory - production + demand;
    stock = inventory;

    const regularCapacity = num(p.regularTimeCapacity);
    const regular = regularCapacity > 0 ? Math.min(production, regularCapacity) : production;
    const overtime = Math.min(production - regular, num(p.overtimeCapacity));
    const subcontracted = production - regular - overtime;

    const required = perWorker > 0 ? Math.ceil(regular / perWorker) : 0;
    const hired = perWorker > 0 ? Math.max(0, required - workers) : 0;
    const laidOff = perWorker > 0 ? Math.max(0, workers - required) : 0;
    if (perWorker > 0) workers = required;

    const productionCost = money(regular * num(rates.regularCostPerUnit));
    const inventoryCost = money(Math.max(0, inventory) * num(rates.holdingCostPerUnit));
    const overtimeCost = money(overtime * num(rates.overtimeCostPerUnit));
    const subcontractingCost = money(subcontracted * num(rates.subcontractCostPerUnit));
    const hiringCost = money(hired * num(rates.hiringCostPerWorker));
    const layoffCost = money(laidOff * num(rates.layoffCostPerWorker));
    return {
      ...p,
      demand,
      production,
      inventory,
      beginningInventory: opening,
      regularTimeProduction: regular,
      overtimeProduction: overtime,
      subcontractingProduction: subcontracted,
      requiredWorkers: required,
      hiredWorkers: hired,
      laidOffWorkers: laidOff,
      productionCost,
      inventoryCost,
      overtimeCost,
      subcontractingCost,
      hiringCost,
      layoffCost,
      totalCost: money(
        productionCost +
          inventoryCost +
          overtimeCost +
          subcontractingCost +
          hiringCost +
          layoffCost,
      ),
    };
  });
}

/** The plan's own totals, from its months. */
export function planTotals(periods: PlannedPeriod[]) {
  const sum = (key: keyof PlannedPeriod) =>
    money(periods.reduce((total, p) => total + (Number(p[key]) || 0), 0));
  return {
    totalDemand: sum('demand'),
    totalProduction: sum('production'),
    endingInventory: periods.length ? periods[periods.length - 1].inventory : 0,
    costs: {
      regularLaborCost: sum('productionCost'),
      overtimeCost: sum('overtimeCost'),
      inventoryHoldingCost: sum('inventoryCost'),
      backlogCost: 0,
      hiringCost: sum('hiringCost'),
      firingCost: sum('layoffCost'),
      subcontractingCost: sum('subcontractingCost'),
      totalCost: sum('totalCost'),
    },
  };
}

/** What stands out in the months of a plan; empty when nothing does. */
export function planRemarks(
  periods: Partial<PlannedPeriod>[],
): { action: string; impact: string }[] {
  const named = (pick: (p: Partial<PlannedPeriod>) => boolean) =>
    periods
      .filter(pick)
      .map((p) => p.period)
      .join(', ');
  const out: { action: string; impact: string }[] = [];
  const short = named((p) => Number(p.inventory) < 0);
  if (short) out.push({ action: `Plan more production in ${short}`, impact: 'Stock runs out' });
  const outside = named((p) => Number(p.subcontractingProduction) > 0);
  if (outside)
    out.push({
      action: `Make stock ahead of ${outside}`,
      impact: 'Production is over regular and overtime capacity and goes to a subcontractor',
    });
  const extra = named((p) => Number(p.overtimeProduction) > 0);
  if (extra)
    out.push({ action: `Check the overtime in ${extra}`, impact: 'Regular capacity is used up' });
  return out;
}
