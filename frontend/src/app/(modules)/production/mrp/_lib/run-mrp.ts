import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';

/**
 * Creates an MRP run and executes it: the backend explodes the BOMs of open
 * work orders in the horizon, nets against free stock and writes requirements,
 * planned orders and shortages. Returns the completed run.
 */
export async function runMrp(
  planningHorizonDays = 90,
  parameters?: { includeSafetyStock: boolean; includeLeadTimeOffset: boolean },
): Promise<any> {
  const run = await ProductionPlanningWiring.createMrpRun({ planningHorizonDays, ...(parameters ? { parameters } : {}) });
  return ProductionPlanningWiring.executeMrpRun(String(run.id));
}

export function describeRun(run: any): string {
  return `MRP run ${run?.runNumber ?? ''} finished: ${run?.itemsProcessed ?? 0} components, ${run?.plannedOrdersCreated ?? 0} planned orders, ${run?.actionMessagesGenerated ?? 0} shortages.`;
}
