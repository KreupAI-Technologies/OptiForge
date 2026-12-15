import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  StockEntry,
  StockEntryLine,
} from '../../src/modules/inventory/entities/stock-entry.entity';
import { DemandPlan } from '../../src/modules/production/entities/demand-plan.entity';
import { SimulationScenario } from '../../src/modules/production/entities/simulation-scenario.entity';
import { WorkOrderItem } from '../../src/modules/production/entities/work-order-item.entity';
import { WorkOrder } from '../../src/modules/production/entities/work-order.entity';
import { DemandPlanService } from '../../src/modules/production/services/demand-plan.service';
import { SimulationScenarioService } from '../../src/modules/production/services/simulation-scenario.service';

/**
 * Demand-plan forecasts from real stock outflow and what-if simulations from
 * a deterministic capacity model (both used Math.random before).
 * Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('Production planning models on a real PostgreSQL', () => {
  let ds: DataSource;
  let plans: DemandPlanService;
  let sims: SimulationScenarioService;
  let entryNo = 0;

  const ITEM = '11111111-1111-1111-1111-111111111111';
  const NEW_ITEM = '22222222-2222-2222-2222-222222222222';
  const planStart = new Date(Date.UTC(2027, 0, 1));

  /** One issue of `qty` in the month `monthsBefore` months before the plan start. */
  const issue = async (
    itemId: string,
    qty: number,
    monthsBefore: number,
    status = 'Posted',
    type = 'Sales Issue',
  ) => {
    const d = new Date(Date.UTC(2027, -monthsBefore, 10));
    const id = `00000000-0000-0000-0000-${String(++entryNo).padStart(12, '0')}`;
    await ds.query(
      `INSERT INTO stock_entries (id, "entryNumber", "entryType", "postingDate", status) VALUES ($1, $2, $3, $4, $5)`,
      [id, `SE-${entryNo}`, type, d, status],
    );
    await ds.query(
      `INSERT INTO stock_entry_lines ("stockEntryId", "itemId", quantity) VALUES ($1, $2, $3)`,
      [id, itemId, qty],
    );
  };

  const plan = (p: Partial<DemandPlan>) =>
    ds.getRepository(DemandPlan).save({
      companyId: 'c1',
      planNumber: `DP-${++entryNo}`,
      name: 'Plan',
      forecastMethod: 'regression',
      planningHorizonMonths: 3,
      startDate: planStart,
      endDate: new Date(Date.UTC(2027, 2, 31)),
      confidenceLevel: 95,
      createdBy: 'planner',
      demandItems: [
        {
          itemId: ITEM,
          itemCode: 'FG-1',
          itemName: 'Range',
          forecastQuantity: 1,
          actualQuantity: 0,
          variance: 0,
          period: '2027-01',
        },
        {
          itemId: NEW_ITEM,
          itemCode: 'FG-2',
          itemName: 'New',
          forecastQuantity: 7,
          actualQuantity: 0,
          variance: 0,
          period: '2027-01',
        },
      ],
      ...p,
    } as any);

  const scenario = (p: Partial<SimulationScenario> = {}) =>
    ds.getRepository(SimulationScenario).save({
      companyId: 'c1',
      scenarioNumber: `SIM-${++entryNo}`,
      name: 'What if',
      simulationType: 'what_if',
      timeHorizonDays: 30,
      createdBy: 'planner',
      baselineScenario: {
        demandForecast: [
          { period: 'W1', quantity: 100 },
          { period: 'W2', quantity: 100 },
        ],
        capacity: [
          { resourceId: 'cnc', availableHours: 300 },
          { resourceId: 'weld', availableHours: 100 },
        ],
        inventory: [{ itemId: ITEM, quantity: 0 }],
        workforce: [],
        hoursPerUnit: 2,
      },
      inputParameters: {
        demandChange: 20,
        capacityChange: 0,
        productMixChange: [],
        resourceAdditions: [],
        processImprovements: [],
        costFactors: [{ factor: 'material', changePercent: 10 }],
      },
      ...p,
    } as any);

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        DemandPlan,
        SimulationScenario,
        WorkOrder,
        WorkOrderItem,
        StockEntry,
        StockEntryLine,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    // Fixtures fill only what the models read.
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT conname, conrelid::regclass AS t FROM pg_constraint
               WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
      END LOOP;
      FOR r IN SELECT table_name, column_name FROM information_schema.columns
               WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_default IS NULL
                 AND table_name IN ('work_orders', 'stock_entries', 'stock_entry_lines') AND column_name <> 'id' LOOP
        EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP NOT NULL', r.table_name, r.column_name);
      END LOOP; END $$;`);
    plans = new DemandPlanService(ds.getRepository(DemandPlan), ds);
    sims = new SimulationScenarioService(ds.getRepository(SimulationScenario), ds);

    // FG-1: demand rising 10 a month over the last 6 months (10 … 60), plus
    // records that must not count: a draft, a receipt, and stock after the plan start.
    for (let k = 6; k >= 1; k--) {
      await issue(ITEM, (7 - k) * 10, k);
    }
    await issue(ITEM, 999, 2, 'Draft');
    await issue(ITEM, 999, 2, 'Posted', 'Purchase Receipt');
    await issue(ITEM, 999, -1);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('forecasts from real outflow and saves the accuracy on the plan', async () => {
    const p = await plan({});
    const out = await plans.runForecast(p.id);
    const fg1 = out.items.find((i: any) => i.itemCode === 'FG-1');
    expect(fg1.historyMonths).toBe(6);
    expect(fg1.forecastResults.map((r: any) => r.forecast)).toEqual([70, 80, 90]);
    expect(fg1.forecastResults[0].period).toBe('2027-01');
    expect(fg1.accuracy.rmse).toBe(0);

    // An item with no history is reported, not invented.
    const fg2 = out.items.find((i: any) => i.itemCode === 'FG-2');
    expect(fg2.forecastResults).toEqual([]);
    expect(fg2.error).toMatch(/at least 4 months/);

    expect(out.forecastResults.map((r: any) => r.forecastedDemand)).toEqual([70, 80, 90]);
    const saved = await ds.getRepository(DemandPlan).findOneByOrFail({ id: p.id });
    expect(saved.forecastAccuracy).toEqual([{ period: '2027-01 FG-1', mape: 0, bias: 0, rmse: 0 }]);

    // Same data, same answer.
    expect(await plans.runForecast(p.id)).toEqual(out);
  });

  it('keeps a manual plan as entered', async () => {
    const p = await plan({ forecastMethod: 'manual' } as any);
    const out = await plans.runForecast(p.id);
    expect(out.items.find((i: any) => i.itemCode === 'FG-2').forecastResults).toEqual([
      { period: '2027-01', forecast: 7 },
    ]);
  });

  it('refuses a simulation without the inputs it needs', async () => {
    const s = await scenario({
      baselineScenario: { demandForecast: [], capacity: [], inventory: [], workforce: [] },
    } as any);
    await expect(sims.runSimulation(s.id, 'u')).rejects.toBeInstanceOf(BadRequestException);
    await expect(sims.runSimulation(s.id, 'u')).rejects.toThrow(/hoursPerUnit/);
    await expect(sims.runSimulation(s.id, 'u')).rejects.toThrow(/costPerUnit/);
  });

  it('simulates deterministically from the baseline and work-order history', async () => {
    // Two completed work orders: 100 units for 50,000 (60% material), one late.
    const recent = new Date(Date.now() - 10 * 86_400_000);
    for (const [late, i] of [
      [false, 1],
      [true, 2],
    ] as const) {
      await ds.query(
        `INSERT INTO work_orders ("workOrderNumber", status, "producedQuantity", "actualTotalCost",
            "actualMaterialCost", "actualLaborCost", "actualOverheadCost",
            "actualStartDate", "actualEndDate", "plannedEndDate", "completedAt")
         VALUES ($1, 'Completed', 50, 25000, 15000, 7500, 2500, '2026-12-01', '2026-12-05', $2, $3)`,
        [`WO-${i}`, late ? '2026-12-03' : '2026-12-05', recent],
      );
    }
    const s = await scenario();
    const out = await sims.runSimulation(s.id, 'body-name');
    const k = out.simulationResults!.kpis;
    // Demand 240 units × 2 h = 480 h against 400 h of capacity.
    expect(k.utilization).toBe(120);
    expect(k.throughput).toBe(200);
    expect(k.leadTime).toBe(4.8); // 4 days × 1.2
    expect(k.onTimeDelivery).toBeCloseTo(41.67, 2); // 50% × 400/480
    // 200 units × 500 = 100,000; material (60%) +10% → 106,000
    expect(k.totalCost).toBe(106000);
    expect(out.simulationResults!.bottlenecks.map((b) => b.resourceId).sort()).toEqual([
      'cnc',
      'weld',
    ]);
    expect(out.simulationResults!.inventoryProjections.map((p) => p.stockouts)).toEqual([1, 1]);
    expect(out.recommendations!.some((r) => r.area === 'capacity')).toBe(true);
    const thr = out.comparisonWithBaseline!.find((c) => c.metric === 'utilization')!;
    expect(thr.baseline).toBe(100);
    expect(thr.simulated).toBe(120);
    expect(out.status).toBe('completed');

    const again = await sims.runSimulation(s.id, 'x');
    expect(again.simulationResults).toEqual(out.simulationResults);
  });
});
