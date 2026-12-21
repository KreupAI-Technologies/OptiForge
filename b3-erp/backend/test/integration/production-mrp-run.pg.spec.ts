import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { MRPRun } from '../../src/modules/production/entities/mrp-run.entity';
import { WorkOrder } from '../../src/modules/production/entities/work-order.entity';
import { WorkOrderItem } from '../../src/modules/production/entities/work-order-item.entity';
import { BOM } from '../../src/modules/production/entities/bom.entity';
import { BOMItem } from '../../src/modules/production/entities/bom-item.entity';
import { MaterialRequirement } from '../../src/modules/production/entities/material-requirement.entity';
import { PlannedOrder } from '../../src/modules/production/entities/planned-order.entity';
import { ShortageRecord } from '../../src/modules/production/entities/shortage-record.entity';
import { StockBalance } from '../../src/modules/inventory/entities/stock-balance.entity';
import { MRPRunService } from '../../src/modules/production/services/mrp-run.service';
import { DocumentSequence } from '../../src/common/numbering/document-sequence.entity';

/**
 * An MRP run explodes open work orders through their BOMs, nets free stock and
 * writes requirements, purchase planned orders and shortages (GAP-23; the run
 * used to be a status flip only). Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

describePg('MRP run on a real PostgreSQL', () => {
  let ds: DataSource;
  let svc: MRPRunService;

  const FG = '11111111-1111-1111-1111-111111111111';
  const STEEL = '22222222-2222-2222-2222-222222222222';
  const SCREW = '33333333-3333-3333-3333-333333333333';
  const BOM_ID = '44444444-4444-4444-4444-444444444444';

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [
        DocumentSequence,
        MRPRun,
        WorkOrder,
        WorkOrderItem,
        BOM,
        BOMItem,
        MaterialRequirement,
        PlannedOrder,
        ShortageRecord,
        StockBalance,
      ],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    // Fixtures fill only what the run reads.
    await ds.query(`DO $$ DECLARE r record; BEGIN
      FOR r IN SELECT conname, conrelid::regclass AS t FROM pg_constraint
               WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
      END LOOP;
      FOR r IN SELECT table_name, column_name FROM information_schema.columns
               WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_default IS NULL
                 AND column_name <> 'id'
                 AND (table_name IN ('work_orders', 'boms', 'bom_items', 'stock_balances') OR column_name = 'company_id') LOOP
        EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP NOT NULL', r.table_name, r.column_name);
      END LOOP; END $$;`);
    svc = new MRPRunService(ds.getRepository(MRPRun), ds);

    await ds.getRepository(BOM).save({
      id: BOM_ID,
      bomCode: 'BOM-FG',
      bomName: 'FG',
      itemId: FG,
      itemCode: 'FG',
      itemName: 'Range',
      quantity: 1,
    } as any);
    await ds.getRepository(BOMItem).save([
      {
        bomId: BOM_ID,
        itemId: STEEL,
        itemCode: 'STEEL',
        itemName: 'Steel sheet',
        uom: 'KG',
        quantity: 3,
        netQuantity: 3,
        unitCost: 10,
      },
      {
        bomId: BOM_ID,
        itemId: SCREW,
        itemCode: 'SCREW',
        itemName: 'Screw',
        uom: 'PCS',
        quantity: 8,
        netQuantity: 8,
        unitCost: 0.5,
      },
    ] as any);
    const soon = new Date(Date.now() + 5 * 86400000);
    await ds.getRepository(WorkOrder).save([
      {
        workOrderNumber: 'WO-1',
        workOrderName: 'A',
        itemId: FG,
        itemCode: 'FG',
        itemName: 'Range',
        bomId: BOM_ID,
        status: 'Released',
        plannedQuantity: 10,
        producedQuantity: 2,
        plannedStartDate: soon,
        plannedEndDate: soon,
      },
      {
        workOrderNumber: 'WO-2',
        workOrderName: 'B',
        itemId: FG,
        itemCode: 'FG',
        itemName: 'Range',
        bomId: BOM_ID,
        status: 'Completed',
        plannedQuantity: 99,
        producedQuantity: 99,
        plannedStartDate: soon,
        plannedEndDate: soon,
      },
    ] as any);
    await ds.getRepository(StockBalance).save([
      {
        itemId: STEEL,
        itemCode: 'STEEL',
        availableQuantity: 30,
        reservedQuantity: 0,
        freeQuantity: 30,
      },
      {
        itemId: SCREW,
        itemCode: 'SCREW',
        availableQuantity: 50,
        reservedQuantity: 10,
        freeQuantity: 40,
      },
    ] as any);
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('computes requirements from open work orders and writes planned orders and shortages', async () => {
    const run = await svc.create({});
    expect(run.runNumber).toMatch(/^MRP-\d{4}-\d{4}$/);
    const done = await svc.execute(run.id);
    expect(done.status).toBe('completed');

    const reqs = await ds.getRepository(MaterialRequirement).find({ where: { mrpRunId: run.id } });
    const steel = reqs.find((r) => r.itemCode === 'STEEL')!;
    const screw = reqs.find((r) => r.itemCode === 'SCREW')!;
    // Only WO-1 counts (8 still to make): 24 kg steel, 64 screws.
    expect(Number(steel.grossRequirement)).toBe(24);
    expect(Number(steel.netRequirement)).toBe(0);
    expect(Number(screw.grossRequirement)).toBe(64);
    expect(Number(screw.netRequirement)).toBe(24);

    const orders = await ds.getRepository(PlannedOrder).find({ where: { mrpRunId: run.id } });
    expect(orders).toHaveLength(1);
    expect(orders[0].itemCode).toBe('SCREW');
    expect(Number(orders[0].quantity)).toBe(24);

    const shortages = await ds.getRepository(ShortageRecord).find({ where: { mrpRunId: run.id } });
    expect(shortages).toHaveLength(1);
    expect(Number(shortages[0].shortageQuantity)).toBe(24);
  });

  it('replaces the unfirmed output of an earlier run', async () => {
    const run = await svc.create({});
    await svc.execute(run.id);
    expect(await ds.getRepository(PlannedOrder).count({ where: { status: 'planned' } })).toBe(1);
    expect(await ds.getRepository(MaterialRequirement).count()).toBe(2);
  });

  it('nets firmed planned orders so a rerun does not suggest them again', async () => {
    const screwOrder = await ds
      .getRepository(PlannedOrder)
      .findOneOrFail({ where: { itemCode: 'SCREW', status: 'planned' } });
    await ds.getRepository(PlannedOrder).update(screwOrder.id, { status: 'firmed' });

    const run = await svc.create({});
    await svc.execute(run.id);
    const screw = await ds
      .getRepository(MaterialRequirement)
      .findOneOrFail({ where: { mrpRunId: run.id, itemCode: 'SCREW' } });
    expect(Number(screw.scheduledReceipts)).toBe(24);
    expect(Number(screw.netRequirement)).toBe(0);
    expect(await ds.getRepository(PlannedOrder).count({ where: { mrpRunId: run.id } })).toBe(0);
    expect(await ds.getRepository(ShortageRecord).count({ where: { mrpRunId: run.id } })).toBe(0);
    expect(await ds.getRepository(PlannedOrder).count({ where: { itemCode: 'SCREW' } })).toBe(1);
  });

  it('suggests production for manufactured parts and nothing for customer-provided material', async () => {
    const PANEL = '55555555-5555-5555-5555-555555555555';
    const GLASS = '66666666-6666-6666-6666-666666666666';
    await ds.getRepository(BOMItem).save([
      {
        bomId: BOM_ID,
        itemId: PANEL,
        itemCode: 'PANEL',
        itemName: 'Side panel',
        uom: 'PCS',
        quantity: 2,
        netQuantity: 2,
        supplyType: 'Manufacture',
      },
      {
        bomId: BOM_ID,
        itemId: GLASS,
        itemCode: 'GLASS',
        itemName: 'Door glass',
        uom: 'PCS',
        quantity: 1,
        netQuantity: 1,
        supplyType: 'Customer Provided',
      },
    ] as any);

    const run = await svc.create({});
    await svc.execute(run.id);
    const orders = await ds.getRepository(PlannedOrder).find({ where: { mrpRunId: run.id } });
    expect(orders.map((o) => [o.itemCode, o.orderType, Number(o.quantity)])).toEqual([
      ['PANEL', 'production', 16],
    ]);
    const shortages = await ds
      .getRepository(ShortageRecord)
      .find({ where: { mrpRunId: run.id }, order: { itemCode: 'ASC' } });
    expect(shortages.map((x) => x.itemCode)).toEqual(['GLASS', 'PANEL']);
  });

  it('does not let firmed supply due after the need date cover it: shortage plus reschedule-in', async () => {
    const firmed = await ds
      .getRepository(PlannedOrder)
      .findOneOrFail({ where: { itemCode: 'SCREW', status: 'firmed' } });
    await ds
      .getRepository(PlannedOrder)
      .update(firmed.id, { dueDate: new Date(Date.now() + 60 * 86400000) });

    const run = await svc.create({});
    const done = await svc.execute(run.id);
    const screw = await ds
      .getRepository(MaterialRequirement)
      .findOneOrFail({ where: { mrpRunId: run.id, itemCode: 'SCREW' } });
    expect(screw.supplyType).toBe('purchase');
    expect(Number(screw.netRequirement)).toBe(24);
    expect(Number(screw.plannedOrderRelease)).toBe(0); // the late order is pulled in, not bought again
    expect(
      await ds
        .getRepository(PlannedOrder)
        .count({ where: { mrpRunId: run.id, itemCode: 'SCREW' } }),
    ).toBe(0);
    const shortage = await ds
      .getRepository(ShortageRecord)
      .findOneOrFail({ where: { mrpRunId: run.id, itemCode: 'SCREW' } });
    expect(Number(shortage.shortageQuantity)).toBe(24);
    expect(shortage.resolutionNotes).toMatch(/^Reschedule in: 24 PCS/);
    expect(done.summary?.totalReschedulingActions).toBe(1);

    const glass = await ds
      .getRepository(MaterialRequirement)
      .findOneOrFail({ where: { mrpRunId: run.id, itemCode: 'GLASS' } });
    expect(glass.supplyType).toBe('customer_provided');
    expect(Number(glass.plannedOrderRelease)).toBe(0);
  });
});
