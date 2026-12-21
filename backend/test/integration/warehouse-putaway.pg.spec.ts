import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  FinancialPeriod,
  FinancialYear,
  PeriodStatus,
  PeriodType,
} from '../../src/modules/finance/entities/financial-period.entity';
import { GeneralLedger } from '../../src/modules/finance/entities/general-ledger.entity';
import {
  JournalEntry,
  JournalEntryLine,
} from '../../src/modules/finance/entities/journal-entry.entity';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import {
  LocationType,
  StockLocation,
} from '../../src/modules/inventory/entities/stock-location.entity';
import { Warehouse } from '../../src/modules/inventory/entities/warehouse.entity';
import {
  WarehouseBinStock,
  WarehouseTask,
  WarehouseTaskStatus,
  WarehouseTaskType,
} from '../../src/modules/inventory/entities/warehouse-task.entity';
import {
  STOCK_MOVEMENT_POSTED_EVENT,
  StockMovementPostedEvent,
} from '../../src/modules/inventory/outbox/stock-movement-outbox.entity';
import { StockMovementOutboxService } from '../../src/modules/inventory/outbox/stock-movement-outbox.service';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { WarehouseTaskService } from '../../src/modules/inventory/services/warehouse-task.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { GoodsReceipt } from '../../src/modules/procurement/entities/goods-receipt.entity';
import { GoodsReceiptItem } from '../../src/modules/procurement/entities/goods-receipt-item.entity';
import { PurchaseInvoice } from '../../src/modules/procurement/entities/purchase-invoice.entity';
import { GoodsReceiptService } from '../../src/modules/procurement/services/goods-receipt.service';

/**
 * GAP-23 putaway: a goods receipt lands in stock, gets a putaway task with a
 * suggested bin, and confirming the task moves the stock into the bin with a
 * transfer entry (no ledger value). Runs the real migrations into a database
 * of its own. Set TENANT_TEST_DATABASE_URL to run it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'warehouse_putaway_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const year = new Date().getFullYear();
const day = `${year}-06-15`;
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'u1', username: 'u1', isSystemAdmin: false }, fn);

describePg('Putaway after a goods receipt', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let movements: StockMovementOutboxService;
  let receipts: GoodsReceiptService;
  let tasks: WarehouseTaskService;
  const events: StockMovementPostedEvent[] = [];
  let wh: Warehouse;
  const loc: Record<string, StockLocation> = {};
  let n = 0;

  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const location = (code: string, p: Partial<StockLocation>) =>
    as(A, async () => {
      loc[code] = await ds.getRepository(StockLocation).save({
        warehouseId: wh.id,
        locationCode: code,
        locationName: code,
        locationType: LocationType.BIN,
        ...p,
      } as any);
    });

  /** Receives qty of an item through a GRN and posts it to stock. */
  const receive = async (itemId: string, qty: number) => {
    const grn = await as(A, async () => {
      const g = await ds.getRepository(GoodsReceipt).save({
        grnNumber: `GRN-${++n}`,
        grnDate: day as any,
        receiptDateTime: new Date(day),
        vendorId: 'v1',
        vendorName: 'Steel Co',
        vendorCode: 'V1',
        warehouseName: 'Main',
        receivedBy: 'u1',
        receivedByName: 'Store keeper',
        qualityCheckPassed: true,
        warehouseId: wh.id,
      } as any);
      await ds.getRepository(GoodsReceiptItem).save({
        goodsReceiptId: g.id,
        lineNumber: 1,
        itemId,
        itemCode: itemId,
        itemName: `Item ${itemId}`,
        uom: 'pcs',
        receivedQuantity: qty,
        acceptedQuantity: qty,
        unitPrice: 40,
        lineTotal: qty * 40,
        totalAmount: qty * 40,
      } as any);
      return g;
    });
    await as(A, () => receipts.postToInventory(grn.id));
    expect(await movements.processDue()).toBe(1);
    // The app's event bus delivers this after commit; the test does it by hand.
    const event = events.pop()!;
    expect(event).toMatchObject({ companyId: A, sourceType: 'Goods Receipt', sourceId: grn.id });
    await tasks.onMovementPosted(event);
    return grn;
  };

  const binQty = (locationId: string, itemId: string) =>
    as(A, async () =>
      Number(
        (await ds.getRepository(WarehouseBinStock).findOne({ where: { locationId, itemId } }))
          ?.quantity ?? 0,
      ),
    );
  const balance = (itemId: string) =>
    as(A, () => prisma.stockBalance.findFirst({ where: { itemId, warehouseId: wh.id } }));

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

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const stock = new StockEntryService(
      prisma,
      new StockValuationService(prisma),
      {} as any,
      { logAction() {} } as any,
    );
    const accounts = new PostingAccountsService(ds.getRepository(PostingAccount));
    const journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    const bus = {
      emit: (name: string, payload: StockMovementPostedEvent) => {
        if (name === STOCK_MOVEMENT_POSTED_EVENT) events.push(payload);
        return true;
      },
    };
    movements = new StockMovementOutboxService(prisma, stock, bus as any);
    jest.spyOn(movements, 'kick').mockImplementation(() => undefined);
    receipts = new GoodsReceiptService(
      ds.getRepository(GoodsReceipt),
      ds.getRepository(GoodsReceiptItem),
      ds.getRepository(PurchaseInvoice),
      { emitGoodsReceived: jest.fn() } as any,
      ds,
      new LedgerPostingService(accounts, journals),
    );
    tasks = new WarehouseTaskService(
      ds.getRepository(WarehouseTask),
      ds.getRepository(WarehouseBinStock),
      ds.getRepository(StockLocation),
      ds,
      prisma,
      stock,
    );

    for (const c of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        c,
        `Company ${c.slice(-2)}`,
        c,
      ]);
    }
    await as(A, async () => {
      const fy = await ds.getRepository(FinancialYear).save({
        yearCode: `FY${year}`,
        yearName: `FY ${year}`,
        startDate: `${year}-01-01` as any,
        endDate: `${year}-12-31` as any,
      } as any);
      await ds.getRepository(FinancialPeriod).save({
        financialYearId: fy.id,
        periodCode: 'P06',
        periodName: `June ${year}`,
        periodType: PeriodType.MONTH,
        periodNumber: 6,
        startDate: `${year}-06-01` as any,
        endDate: `${year}-06-30` as any,
        status: PeriodStatus.OPEN,
      } as any);
      wh = await ds.getRepository(Warehouse).save({
        warehouseCode: 'WH1',
        warehouseName: 'Main',
      } as any);
    });
    await location('RCV', { locationType: LocationType.RECEIVING });
    // Zone A: A-01 dedicated to another item, A-02 small, A-03 roomy.
    await location('A-01', {
      zone: 'A',
      isFixedLocation: true,
      fixedItemId: 'OTHER',
      putawaySequence: 1,
    });
    await location('A-02', { zone: 'A', maxCapacity: 5, putawaySequence: 2 });
    await location('A-03', { zone: 'A', maxCapacity: 100, putawaySequence: 3 });
    await location('B-01', { zone: 'B', maxCapacity: 1000, putawaySequence: 0 });
    await location('STG', { locationType: LocationType.STAGING });
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('GRN -> putaway task with a suggested bin -> confirm -> stock in the bin', async () => {
    const grn = await receive('STEEL', 10);
    const [task] = await as(A, () => tasks.findAll({ taskType: WarehouseTaskType.PUTAWAY }));
    expect(task).toMatchObject({
      status: WarehouseTaskStatus.OPEN,
      sourceType: 'Goods Receipt',
      sourceId: grn.id,
      itemId: 'STEEL',
      warehouseId: wh.id,
      fromLocationId: loc.RCV.id,
      // B-01 comes first by sequence: nothing of the item is stored yet.
      suggestedLocationId: loc['B-01'].id,
      suggestionReason: 'Free capacity in the warehouse',
    });
    expect(Number(task.quantity)).toBe(10);
    expect(await binQty(loc.RCV.id, 'STEEL')).toBe(10);

    // The event replayed, or the sync endpoint: still one task.
    await as(A, () => tasks.syncPutawayTasks());
    const receipt = await as(A, () =>
      prisma.stockEntry.findFirst({ where: { referenceId: grn.id } }),
    );
    await tasks.onMovementPosted({
      companyId: A,
      sourceType: 'Goods Receipt',
      sourceId: grn.id,
      stockEntryId: receipt!.id,
    });
    expect(await as(A, () => tasks.findAll({}))).toHaveLength(1);
    // Another company sees none of it.
    expect(await as(B, () => tasks.findAll({}))).toHaveLength(0);

    // Override: put it into A-03 instead. A-02 is too small and A-01 is dedicated.
    await expect(
      as(A, () => tasks.confirm(task.id, { locationId: loc['A-02'].id })),
    ).rejects.toThrow(/room for 5/);
    await expect(
      as(A, () => tasks.confirm(task.id, { locationId: loc['A-01'].id })),
    ).rejects.toThrow(/dedicated/);
    await as(A, () => tasks.assign(task.id, 'picker-1'));
    const done = await as(A, () => tasks.confirm(task.id, { locationId: loc['A-03'].id }));
    expect(done).toMatchObject({
      status: WarehouseTaskStatus.COMPLETED,
      toLocationId: loc['A-03'].id,
      assignedTo: 'picker-1',
    });
    expect(await binQty(loc['A-03'].id, 'STEEL')).toBe(10);
    expect(await binQty(loc.RCV.id, 'STEEL')).toBe(0);
    const a03 = await as(A, () =>
      ds.getRepository(StockLocation).findOneBy({ id: loc['A-03'].id }),
    );
    expect(Number(a03!.currentCapacity)).toBe(10);
    expect(Number(a03!.utilizationPercentage)).toBe(10);

    // The warehouse balance and its value are unchanged; the transfer posted no journal.
    const bal = await balance('STEEL');
    expect(Number(bal!.availableQuantity)).toBe(10);
    expect(Number(bal!.valuationRate)).toBe(40);
    const entry = await as(A, () =>
      prisma.stockEntry.findFirst({ where: { id: done.stockEntryId! }, include: { lines: true } }),
    );
    expect(entry).toMatchObject({ entryType: 'MATERIAL_TRANSFER', isPosted: true });
    expect(entry!.lines[0].toLocationId).toBe(`${wh.id}:${loc['A-03'].id}`);
    const [ledger] = await ds.query(
      `SELECT count(*)::int AS n FROM ledger_posting_outbox WHERE "sourceId" = $1`,
      [done.stockEntryId],
    );
    expect(ledger.n).toBe(0);

    // A second confirm is refused.
    await expect(as(A, () => tasks.confirm(task.id))).rejects.toThrow(/COMPLETED/);
  });

  it("suggests the bin that already holds the item, then the item's zone", async () => {
    await receive('STEEL', 20);
    const open = await as(A, () => tasks.findAll({ status: 'ACTIVE' }));
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      suggestedLocationId: loc['A-03'].id,
      suggestionReason: 'Already holds this item',
    });
    await as(A, () => tasks.confirm(open[0].id));
    expect(await binQty(loc['A-03'].id, 'STEEL')).toBe(30);

    // 80 more don't fit in A-03 (70 free): the zone has no other room, so B-01.
    await receive('STEEL', 80);
    const [next] = await as(A, () => tasks.findAll({ status: 'ACTIVE' }));
    expect(next.suggestedLocationId).toBe(loc['B-01'].id);

    // With room in zone A, the zone wins over B-01.
    await as(A, () =>
      ds.getRepository(StockLocation).update({ id: loc['A-02'].id }, { maxCapacity: 500 }),
    );
    const s = await as(A, () => tasks.suggestion(next.id));
    expect(s).toMatchObject({
      locationId: loc['A-02'].id,
      reason: "Free capacity in the item's zone (A)",
    });
    await as(A, () => tasks.confirm(next.id, { locationId: s!.locationId }));
    expect(await binQty(loc['A-02'].id, 'STEEL')).toBe(80);
  });

  it('a pick moves stock from its bin to the staging area', async () => {
    const pick = await as(A, () =>
      tasks.create({
        taskType: WarehouseTaskType.PICK,
        warehouseId: wh.id,
        itemId: 'STEEL',
        itemCode: 'STEEL',
        quantity: 25,
        uom: 'pcs',
      }),
    );
    // A-03 holds 30 and comes first; A-02 holds 80.
    expect(pick).toMatchObject({ fromLocationId: loc['A-03'].id, toLocationId: loc.STG.id });
    await as(A, () => tasks.confirm(pick.id));
    expect(await binQty(loc['A-03'].id, 'STEEL')).toBe(5);
    expect(await binQty(loc.STG.id, 'STEEL')).toBe(25);
    expect(Number((await balance('STEEL'))!.availableQuantity)).toBe(110);

    const tooMuch = await as(A, () =>
      tasks.create({
        taskType: WarehouseTaskType.PICK,
        warehouseId: wh.id,
        itemId: 'STEEL',
        quantity: 50,
        fromLocationId: loc['A-03'].id,
      }),
    );
    await expect(as(A, () => tasks.confirm(tooMuch.id))).rejects.toThrow(/holds 5/);
    await as(A, () => tasks.cancel(tooMuch.id, 'short'));
    await expect(as(A, () => tasks.confirm(tooMuch.id))).rejects.toThrow(/CANCELLED/);
  });
});
