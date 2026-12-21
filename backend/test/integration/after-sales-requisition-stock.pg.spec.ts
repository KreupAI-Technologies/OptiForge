import 'reflect-metadata';
import { execSync } from 'child_process';
import { BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { PartsMovement } from '../../src/modules/after-sales-service/entities/parts-movement.entity';
import { SparePart } from '../../src/modules/after-sales-service/entities/spare-part.entity';
import { PartsMovementService } from '../../src/modules/after-sales-service/services/parts-movement.service';
import {
  PartsRequisitionService,
  REQUISITION_STOCK_REFERENCE,
} from '../../src/modules/after-sales-service/services/parts-requisition.service';
import { SparePartStockService } from '../../src/modules/after-sales-service/services/spare-part-stock.service';
import { Item } from '../../src/modules/core/entities/item.entity';
import { StockEntryType } from '../../src/modules/inventory/entities/stock-entry.entity';
import { StockLocation } from '../../src/modules/inventory/entities/stock-location.entity';
import {
  Warehouse,
  WarehouseStatus,
  WarehouseType,
} from '../../src/modules/inventory/entities/warehouse.entity';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * Issuing an after-sales parts requisition posts a real Material Issue in
 * the inventory stock ledger for the items the spare parts are linked to
 * (GAP-23): unlinked parts are refused, short stock fails and moves nothing,
 * a second issue moves nothing, and the catalog shows inventory on-hand.
 * TypeORM tables live in the public schema, the Prisma stock tables in their
 * own schema. Set TENANT_TEST_DATABASE_URL to run it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const CO = '0c0c0c0c-0000-4000-8000-0000000000a5';
const SCHEMA = 'as_req_stock';
const as = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: CO, userId: 'u1', username: 'store', isSystemAdmin: false }, fn);

describePg('After-sales requisition issue through the stock ledger', () => {
  let ds: DataSource;
  let prisma: PrismaService;
  let raw: PrismaClient;
  let entries: StockEntryService;
  let stock: SparePartStockService;
  let movements: PartsMovementService;
  let requisitions: PartsRequisitionService;
  let main: Warehouse;
  let site: Warehouse;
  let motorItem: Item;
  let sealItem: Item;
  let motor: SparePart;
  let seal: SparePart;
  let loose: SparePart;

  const receive = async (item: Item, qty: number, rate: number, wh: Warehouse) => {
    const e = await as(() =>
      entries.create({
        entryType: StockEntryType.MATERIAL_RECEIPT,
        postingDate: '2026-12-17',
        lines: [
          {
            itemId: item.id,
            itemCode: item.itemCode,
            itemName: item.itemName,
            quantity: qty,
            rate,
            uom: 'PCS',
            toLocationId: wh.id,
          },
        ],
      } as any),
    );
    await as(() => entries.submit(e.id));
    await as(() => entries.post(e.id));
  };
  const balance = async (item: Item, wh: Warehouse) =>
    Number(
      (await raw.stockBalance.findFirst({ where: { itemId: item.id, warehouseId: wh.id } }))
        ?.availableQuantity ?? 0,
    );

  beforeAll(async () => {
    const url = `${baseUrl}${baseUrl!.includes('?') ? '&' : '?'}schema=${SCHEMA}`;
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.$disconnect();
    execSync('npx prisma db push --skip-generate', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'ignore',
    });
    process.env.DATABASE_URL = url;
    prisma = new PrismaService();
    raw = new PrismaClient({ datasourceUrl: url });
    entries = new StockEntryService(
      prisma,
      new StockValuationService(prisma),
      {} as any,
      { logAction() {} } as any,
    );

    ds = new DataSource({
      type: 'postgres',
      url: baseUrl,
      entities: [SparePart, PartsMovement, Item, Warehouse, StockLocation],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
    stock = new SparePartStockService(
      prisma,
      ds.getRepository(SparePart),
      ds.getRepository(Item),
      ds.getRepository(Warehouse),
    );
    movements = new PartsMovementService(ds.getRepository(PartsMovement));
    requisitions = new PartsRequisitionService(
      ds.getRepository(PartsMovement),
      movements,
      entries,
      stock,
    );

    const whs = ds.getRepository(Warehouse);
    main = await whs.save({
      warehouseCode: 'WH-MAIN',
      warehouseName: 'Main store',
      warehouseType: WarehouseType.MAIN,
      status: WarehouseStatus.ACTIVE,
      companyId: CO,
    } as any);
    site = await whs.save({
      warehouseCode: 'WH-VAN',
      warehouseName: 'Service van',
      warehouseType: WarehouseType.BRANCH,
      status: WarehouseStatus.ACTIVE,
      companyId: CO,
    } as any);
    const items = ds.getRepository(Item);
    motorItem = await items.save({
      itemCode: 'ITM-MTR',
      itemName: 'Fan motor 0.5kW',
      baseUOM: 'PCS',
      companyId: CO,
    } as any);
    sealItem = await items.save({
      itemCode: 'ITM-SEAL',
      itemName: 'Door seal',
      baseUOM: 'PCS',
      companyId: CO,
    } as any);
    const parts = ds.getRepository(SparePart);
    motor = await parts.save({ partNumber: 'MTR-1', name: 'Fan motor', price: 2500 } as any);
    seal = await parts.save({ partNumber: 'SEAL-2', name: 'Door seal', price: 400 } as any);
    loose = await parts.save({ partNumber: 'KNOB-9', name: 'Knob', price: 50 } as any);

    await receive(motorItem, 5, 1800, main);
    await receive(motorItem, 4, 1800, site);
    await receive(sealItem, 1, 300, main);
  }, 240000);

  afterAll(async () => {
    await ds?.destroy();
    await prisma?.$disconnect();
    await raw?.$disconnect();
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.$disconnect();
  });

  it('links parts to inventory items and shows inventory on-hand in the catalog', async () => {
    await expect(as(() => stock.link(motor.id, { itemCode: 'NOPE' }))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const linked = await as(() => stock.link(motor.id, { itemCode: 'ITM-MTR' }));
    expect(linked).toMatchObject({
      itemId: motorItem.id,
      itemCode: 'ITM-MTR',
      stockLevel: 9,
      stockSource: 'inventory',
    });
    await as(() => stock.link(seal.id, { itemId: sealItem.id }));

    const catalog = await as(async () =>
      stock.withStock(await ds.getRepository(SparePart).find({ order: { partNumber: 'ASC' } })),
    );
    expect(catalog.map((p) => [p.partNumber, p.stockLevel, p.stockSource])).toEqual([
      ['KNOB-9', null, 'unlinked'],
      ['MTR-1', 9, 'inventory'],
      ['SEAL-2', 1, 'inventory'],
    ]);
  });

  it('issues from the default main warehouse through a posted Material Issue, once', async () => {
    const req = await as(() =>
      requisitions.raise(
        {
          items: [
            { partId: motor.id, quantity: 2 },
            { partId: seal.id, quantity: 1 },
          ],
          serviceRequestId: 'SR-42',
        },
        'tech.ravi',
      ),
    );
    expect(req.items.map((i: any) => i.currentStock)).toEqual([9, 1]);
    await as(() => requisitions.approve(req.id, 'svc.manager'));

    const issued = await as(() => requisitions.issue(req.id, 'store'));
    expect(issued).toMatchObject({ status: 'delivered', warehouseCode: 'WH-MAIN' });
    expect(issued.stockEntryNumber).toMatch(/^MI-/);
    expect(await balance(motorItem, main)).toBe(3);
    expect(await balance(motorItem, site)).toBe(4);
    expect(await balance(sealItem, main)).toBe(0);

    const entry = await raw.stockEntry.findFirstOrThrow({
      where: { referenceType: REQUISITION_STOCK_REFERENCE, referenceId: req.id },
      include: { lines: true },
    });
    expect(entry).toMatchObject({
      entryType: 'MATERIAL_ISSUE',
      isPosted: true,
      referenceNumber: req.requisitionNumber,
    });
    // Ledger: Dr stock consumption / Cr inventory at the issue value (2 x 1800 + 300).
    const outbox = await raw.ledgerPostingOutbox.findFirstOrThrow({
      where: { sourceId: entry.id },
    });
    const lines = (outbox.document as any).lines;
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'INVENTORY', credit: 3900 }),
        expect.objectContaining({ key: 'STOCK_CONSUMPTION', debit: 3900 }),
      ]),
    );

    const [consumption] = await movements.getConsumptions();
    expect(consumption).toMatchObject({
      requisitionReference: req.requisitionNumber,
      stockEntryNumber: entry.entryNumber,
      totalValue: 3900,
    });
    expect(consumption.items[0]).toMatchObject({
      partNumber: 'MTR-1',
      unitCost: 1800,
      stockBefore: 5,
      stockAfter: 3,
    });

    // Issuing again moves nothing and records no second consumption.
    const again = await as(() => requisitions.issue(req.id, 'store'));
    expect(again.stockEntryId).toBe(entry.id);
    expect(await balance(motorItem, main)).toBe(3);
    expect(await raw.stockEntry.count({ where: { referenceId: req.id } })).toBe(1);
    expect(await movements.getConsumptions()).toHaveLength(1);
  });

  it('refuses short stock cleanly and issues from a named warehouse', async () => {
    const req = await as(() =>
      requisitions.raise({ items: [{ partId: motor.id, quantity: 4 }] }, 'tech.ravi'),
    );
    await as(() => requisitions.approve(req.id));
    await expect(as(() => requisitions.issue(req.id))).rejects.toThrow(
      /Not enough stock in warehouse WH-MAIN/,
    );
    const after = await movements.get('requisition', req.id);
    expect(after.status).toBe('approved');
    expect(after.issueToken).toBeUndefined();
    expect(await balance(motorItem, main)).toBe(3);
    expect(await raw.stockEntry.count({ where: { referenceId: req.id } })).toBe(0);

    const issued = await as(() => requisitions.issue(req.id, 'store', undefined, 'WH-VAN'));
    expect(issued).toMatchObject({ status: 'delivered', warehouseCode: 'WH-VAN' });
    expect(await balance(motorItem, site)).toBe(0);
    expect(await balance(motorItem, main)).toBe(3);
  });

  it('rejects parts that are not linked to an inventory item', async () => {
    const req = await as(() =>
      requisitions.raise({
        items: [
          { partId: motor.id, quantity: 1 },
          { partId: loose.id, quantity: 1 },
        ],
      }),
    );
    await as(() => requisitions.approve(req.id));
    await expect(as(() => requisitions.issue(req.id))).rejects.toThrow(
      /Link these spare parts to an inventory item before issuing: KNOB-9/,
    );
    expect((await movements.get('requisition', req.id)).status).toBe('approved');
    expect(await balance(motorItem, main)).toBe(3);
  });

  it('asks for a warehouse when the company has no single main store', async () => {
    await ds.getRepository(Warehouse).save({
      warehouseCode: 'WH-2',
      warehouseName: 'Second main',
      warehouseType: WarehouseType.MAIN,
      status: WarehouseStatus.ACTIVE,
      companyId: CO,
    } as any);
    const req = await as(() => requisitions.raise({ items: [{ partId: motor.id, quantity: 1 }] }));
    await as(() => requisitions.approve(req.id));
    await expect(as(() => requisitions.issue(req.id))).rejects.toThrow(/Choose the warehouse/);
    // A warehouse named on the requisition is used.
    const named = await as(() =>
      requisitions.raise({ items: [{ partId: motor.id, quantity: 1 }], warehouseId: main.id }),
    );
    await as(() => requisitions.approve(named.id));
    expect(await as(() => requisitions.issue(named.id))).toMatchObject({
      status: 'delivered',
      warehouseCode: 'WH-MAIN',
    });
    expect(await balance(motorItem, main)).toBe(2);
  });
});
