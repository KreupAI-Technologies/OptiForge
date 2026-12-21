import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { CycleCountPlan } from '../../src/modules/inventory/entities/cycle-count-plan.entity';
import { StockBalance } from '../../src/modules/inventory/entities/stock-balance.entity';
import {
  AdjustmentStatus,
  AdjustmentType,
  StockAdjustment,
  StockAdjustmentLine,
} from '../../src/modules/inventory/entities/stock-adjustment.entity';
import { StockEntryType } from '../../src/modules/inventory/entities/stock-entry.entity';
import {
  StockTransfer,
  StockTransferLine,
  TransferStatus,
  TransferType,
} from '../../src/modules/inventory/entities/stock-transfer.entity';
import { CycleCountService } from '../../src/modules/inventory/services/cycle-count.service';
import { StockAdjustmentService } from '../../src/modules/inventory/services/stock-adjustment.service';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import {
  StockTransferService,
  TRANSIT_WAREHOUSE_ID,
} from '../../src/modules/inventory/services/stock-transfer.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * GAP-23 inventory workflows on the real migrated schema: an approved
 * adjustment posts through StockEntryService (and queues its journal), a
 * transfer moves stock source -> in transit -> destination, and a cycle
 * count's variance becomes an adjustment that, once approved and posted,
 * brings stock to the counted quantity. Set TENANT_TEST_DATABASE_URL to run.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'inventory_workflows_it';
const A = '00000000-0000-4000-8000-0000000000c1';
const WH = 'WH-MAIN';
const WH2 = 'WH-SITE';
const as = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'u1', username: 'u1', isSystemAdmin: false }, fn);
/** A second user: whoever raised an adjustment can't approve it. */
const approver = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'u2', username: 'u2', isSystemAdmin: false }, fn);

describePg('Inventory workflows (adjustment, transfer, cycle count)', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let stock: StockEntryService;
  let adjustments: StockAdjustmentService;
  let transfers: StockTransferService;
  let counts: CycleCountService;
  let n = 0;
  const item = () => `INV-ITEM-${++n}`;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const receive = (itemId: string, qty: number, rate: number, wh = WH) =>
    as(async () => {
      const e = await stock.create({
        entryType: StockEntryType.MATERIAL_RECEIPT,
        postingDate: new Date().toISOString().slice(0, 10),
        lines: [
          {
            itemId,
            itemCode: itemId,
            itemName: itemId,
            quantity: qty,
            rate,
            uom: 'pcs',
            toLocationId: wh,
          },
        ],
      } as any);
      await stock.submit(e.id);
      return stock.post(e.id);
    });

  const balance = async (itemId: string, wh = WH) => {
    const rows = await ds.query(
      `SELECT "availableQuantity", "valuationRate" FROM stock_balances WHERE "itemId" = $1 AND "warehouseId" = $2 AND "companyId" = $3`,
      [itemId, wh, A],
    );
    return rows[0]
      ? { qty: Number(rows[0].availableQuantity), rate: Number(rows[0].valuationRate) }
      : null;
  };
  const journalQueued = async (entryId: string) =>
    (await ds.query(`SELECT * FROM ledger_posting_outbox WHERE "sourceId" = $1`, [entryId]))[0];

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);

    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Inv Co', $2)`, [
      A,
      'TAX-INV',
    ]);

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    stock = new StockEntryService(
      prisma,
      new StockValuationService(prisma),
      {} as any,
      { logAction() {} } as any,
    );
    adjustments = new StockAdjustmentService(
      ds.getRepository(StockAdjustment),
      ds.getRepository(StockAdjustmentLine),
      ds,
      ds.getRepository(StockBalance),
      stock,
    );
    transfers = new StockTransferService(
      ds.getRepository(StockTransfer),
      ds.getRepository(StockTransferLine),
      ds,
      stock,
    );
    counts = new CycleCountService(
      ds.getRepository(CycleCountPlan),
      ds.getRepository(StockBalance),
      ds,
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('posts an approved adjustment through a stock entry, once, and queues its journal', async () => {
    const up = item();
    const down = item();
    await receive(up, 10, 50);
    await receive(down, 10, 20);

    const adj = await as(() =>
      adjustments.create({
        adjustmentType: AdjustmentType.CORRECTION,
        adjustmentDate: new Date().toISOString().slice(0, 10),
        warehouseId: WH,
        reason: 'Recount',
        lines: [
          {
            lineNumber: 1,
            itemId: up,
            itemCode: up,
            itemName: up,
            systemQuantity: 10,
            physicalQuantity: 12,
            uom: 'pcs',
          },
          {
            lineNumber: 2,
            itemId: down,
            itemCode: down,
            itemName: down,
            systemQuantity: 10,
            physicalQuantity: 7,
            uom: 'pcs',
          },
        ],
      }),
    );
    expect(Number(adj.totalAdjustmentValue)).toBe(100 - 60);

    // Not before approval.
    await expect(as(() => adjustments.post(adj.id))).rejects.toBeInstanceOf(BadRequestException);
    await expect(approver(() => adjustments.approve(adj.id))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await as(() => adjustments.submit(adj.id));
    await expect(as(() => adjustments.approve(adj.id))).rejects.toThrow(
      /cannot approve a record that you raised/,
    );
    await approver(() => adjustments.approve(adj.id));
    const posted = await as(() => adjustments.post(adj.id));

    expect(posted.status).toBe(AdjustmentStatus.POSTED);
    expect(posted.stockEntryId).toBeTruthy();
    expect(await balance(up)).toEqual({ qty: 12, rate: 50 });
    expect(await balance(down)).toEqual({ qty: 7, rate: 20 });
    const journal = await journalQueued(posted.stockEntryId!);
    expect(journal).toBeTruthy();

    await expect(as(() => adjustments.post(adj.id))).rejects.toBeInstanceOf(BadRequestException);
    expect(await balance(up)).toEqual({ qty: 12, rate: 50 });
  });

  it('refuses a write-off larger than the stock and leaves the adjustment approved', async () => {
    const it1 = item();
    await receive(it1, 2, 10);
    const adj = await as(() =>
      adjustments.create({
        adjustmentType: AdjustmentType.WRITE_OFF,
        adjustmentDate: new Date().toISOString().slice(0, 10),
        warehouseId: WH,
        lines: [
          {
            lineNumber: 1,
            itemId: it1,
            itemCode: it1,
            itemName: it1,
            systemQuantity: 5,
            physicalQuantity: 0,
            uom: 'pcs',
          },
        ],
      }),
    );
    await as(() => adjustments.submit(adj.id));
    await approver(() => adjustments.approve(adj.id));
    await expect(as(() => adjustments.post(adj.id))).rejects.toBeInstanceOf(BadRequestException);
    const after = await as(() => adjustments.findOne(adj.id));
    expect(after.status).toBe(AdjustmentStatus.APPROVED);
    expect(after.isPosted).toBe(false);
    expect(await balance(it1)).toEqual({ qty: 2, rate: 10 });
  });

  it('moves a transfer source -> in transit -> destination, writing off the shortage', async () => {
    // Transfers name real warehouses (their names are copied onto the transfer).
    const [{ id: WH }] = await ds.query(
      `INSERT INTO core_warehouses ("companyId", "warehouseCode", "warehouseName") VALUES ($1, 'TR-MAIN', 'Main') RETURNING id`,
      [A],
    );
    const [{ id: WH2 }] = await ds.query(
      `INSERT INTO core_warehouses ("companyId", "warehouseCode", "warehouseName") VALUES ($1, 'TR-SITE', 'Site') RETURNING id`,
      [A],
    );
    const it1 = item();
    await receive(it1, 10, 30, WH);
    const t = await as(() =>
      transfers.create({
        transferType: TransferType.WAREHOUSE_TO_WAREHOUSE,
        transferDate: new Date().toISOString().slice(0, 10),
        fromWarehouseId: WH,
        fromWarehouseName: WH,
        toWarehouseId: WH2,
        toWarehouseName: WH2,
        lines: [
          {
            lineNumber: 1,
            itemId: it1,
            itemCode: it1,
            itemName: it1,
            requestedQuantity: 6,
            uom: 'pcs',
          },
        ],
      } as any),
    );
    await expect(as(() => transfers.dispatch(t.id))).rejects.toBeInstanceOf(BadRequestException);
    await as(() => transfers.submit(t.id));
    await as(() => transfers.approve(t.id));
    expect((t as any).lines).toHaveLength(1);
    const dispatched = await as(() => transfers.dispatch(t.id));

    expect(dispatched.status).toBe(TransferStatus.IN_TRANSIT);
    expect(await balance(it1, WH)).toEqual({ qty: 4, rate: 30 });
    expect(await balance(it1, TRANSIT_WAREHOUSE_ID)).toEqual({ qty: 6, rate: 30 });
    await expect(as(() => transfers.dispatch(t.id))).rejects.toBeInstanceOf(BadRequestException);
    await expect(as(() => transfers.cancel(t.id))).rejects.toBeInstanceOf(BadRequestException);

    const lineId = (dispatched as any).lines[0].id;
    const received = await as(() =>
      transfers.receive(t.id, { lines: [{ lineId, receivedQuantity: 5, damageQuantity: 0 }] }),
    );
    expect(received.status).toBe(TransferStatus.RECEIVED);
    expect(Number((received as any).lines[0].shortageQuantity)).toBe(1);
    expect(await balance(it1, WH2)).toEqual({ qty: 5, rate: 30 });
    expect(await balance(it1, TRANSIT_WAREHOUSE_ID)).toEqual({ qty: 0, rate: 30 });
    await expect(as(() => transfers.receive(t.id))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('turns a cycle count variance into an adjustment that brings stock to the count', async () => {
    const it1 = item();
    const it2 = item();
    await receive(it1, 10, 15);
    await receive(it2, 4, 8);
    // The plan generator picks up every balance in the warehouse; count only ours.
    const plan = await as(() =>
      counts.generatePlan({
        title: 'Weekly',
        scheduledDate: new Date(),
        warehouseId: WH,
        warehouseName: WH,
      }),
    );
    const full = await as(() => counts.findOne(plan.id));
    const ours = full.items.filter((i: any) => i.itemId === it1 || i.itemId === it2);
    expect(ours).toHaveLength(2);
    const results = full.items.map((i: any) => ({
      itemId: i.itemId,
      actualQty: i.itemId === it1 ? 8 : Number(i.systemQuantity),
    }));
    await as(() => counts.completeAndReconcile(plan.id, results));

    const done = await as(() => counts.findOne(plan.id));
    expect(done.status).toBe('reconciled');
    const adjId = (
      await ds.query(`SELECT "adjustmentId" FROM cycle_count_plans WHERE id = $1`, [plan.id])
    )[0].adjustmentId;
    const adj = await as(() => adjustments.findOne(adjId));
    expect(adj.status).toBe(AdjustmentStatus.SUBMITTED);
    expect(adj.lines).toHaveLength(1);
    expect(Number(adj.lines[0].adjustmentQuantity)).toBe(-2);
    expect(Number(adj.totalAdjustmentValue)).toBe(-30);

    await approver(() => adjustments.approve(adjId));
    await as(() => adjustments.post(adjId));
    expect(await balance(it1)).toEqual({ qty: 8, rate: 15 });
    expect(await balance(it2)).toEqual({ qty: 4, rate: 8 });
    await expect(as(() => counts.completeAndReconcile(plan.id, results))).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});
