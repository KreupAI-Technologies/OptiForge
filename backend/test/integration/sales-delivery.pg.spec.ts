import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { StockEntryType } from '../../src/modules/inventory/entities/stock-entry.entity';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import { DeliveryNoteService } from '../../src/modules/sales/services/delivery-note.service';
import { OrderService } from '../../src/modules/sales/services/order.service';

/**
 * GAP-23 Sales: delivery notes issue goods from a warehouse (Sales Issue at
 * the valuation rate), track partial deliveries on the order lines, and move
 * the order to shipped and delivered.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'sales_delivery_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const WH = 'WH-MAIN';
const as = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'store', username: 'store', isSystemAdmin: false }, fn);

describePg('Sales delivery notes', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let stock: StockEntryService;
  let orders: OrderService;
  let notes: DeliveryNoteService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const receive = (itemId: string, quantity: number, rate: number) =>
    as(async () => {
      const e = await stock.create({
        entryType: StockEntryType.MATERIAL_RECEIPT,
        toWarehouseId: WH,
        lines: [
          {
            itemId,
            itemCode: itemId,
            itemName: itemId,
            quantity,
            rate,
            uom: 'Nos',
            toLocationId: WH,
          },
        ],
      } as any);
      await stock.submit(e.id);
      await stock.post(e.id);
    });

  const order = (status: OrderStatus = OrderStatus.READY_FOR_DISPATCH) =>
    as(() =>
      prisma.salesOrder.create({
        data: {
          orderNumber: `SO-D-${++n}`,
          customerId: '11111111-1111-4111-8111-111111111111',
          customerName: 'Harbour Grill',
          status,
          companyId: A,
          shippingAddress: {
            addressLine1: '1 Quay Rd',
            city: 'Kochi',
            state: 'Kerala',
            postalCode: '682001',
          },
          items: {
            create: [
              {
                lineNumber: 1,
                itemId: 'ITEM-OVEN',
                itemCode: 'OV-1',
                itemName: 'Combi oven',
                quantity: 3,
                uom: 'Nos',
                unitPrice: 5000,
                lineTotal: 15000,
              },
              {
                lineNumber: 2,
                itemName: 'Installation service',
                itemCode: 'SVC',
                quantity: 1,
                uom: 'Job',
                unitPrice: 800,
                lineTotal: 800,
              },
            ],
          },
        } as any,
        include: { items: { orderBy: { lineNumber: 'asc' } } },
      }),
    );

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
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [
      A,
      A,
    ]);

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    stock = new StockEntryService(
      prisma,
      new StockValuationService(prisma),
      {} as any,
      { logAction() {} } as any,
    );
    orders = new OrderService(prisma, { emit: async () => undefined } as any, undefined, ds);
    notes = new DeliveryNoteService(prisma, orders, stock);
    await receive('ITEM-OVEN', 5, 3000);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('partial then full delivery: stock issued, order shipped then delivered', async () => {
    const so = await order();
    const [oven, svc] = so.items;
    expect((await as(() => notes.deliverableOrders())).map((o) => o.id)).toContain(so.id);

    const first = await as(() =>
      notes.create({
        orderId: so.id,
        warehouseId: WH,
        carrier: 'BlueDart',
        lines: [{ orderItemId: oven.id, quantity: 2 }],
      }),
    );
    expect(first).toMatchObject({
      status: 'draft',
      city: 'Kochi',
      orderNumber: so.orderNumber,
      totalDeliveredQty: 2,
    });
    expect(first.deliveryNoteNumber).toMatch(/^DN-\d{4}-00001$/);

    // The draft holds 2 of 3, so only 1 is left for another note.
    await expect(
      as(() =>
        notes.create({
          orderId: so.id,
          warehouseId: WH,
          lines: [{ orderItemId: oven.id, quantity: 2 }],
        }),
      ),
    ).rejects.toThrow(/only 1/);

    const issued = await as(() => notes.issue(first.id));
    expect(issued).toMatchObject({ status: 'issued', issuedBy: 'store' });
    expect(issued.stockEntryNumber).toBeTruthy();
    const bal = await as(() =>
      prisma.stockBalance.findFirst({ where: { itemId: 'ITEM-OVEN', warehouseId: WH } }),
    );
    expect(Number(bal?.availableQuantity)).toBe(3);
    const entry = await as(() =>
      prisma.stockEntry.findFirst({
        where: { id: issued.stockEntryId! },
        include: { lines: true },
      }),
    );
    expect(entry?.isPosted).toBe(true);
    expect(Number(entry?.lines[0].rate)).toBe(3000);
    await expect(as(() => notes.issue(first.id))).rejects.toThrow(/Only a draft/);

    let current = await orders.findOne(so.id);
    expect(current.status).toBe(OrderStatus.READY_FOR_DISPATCH); // not all issued yet

    const second = await as(() =>
      notes.create({
        orderId: so.id,
        warehouseId: WH,
        lines: [
          { orderItemId: oven.id, quantity: 1 },
          { orderItemId: svc.id, quantity: 1 },
        ],
      }),
    );
    await as(() => notes.issue(second.id));
    current = await orders.findOne(so.id);
    expect(current.status).toBe(OrderStatus.SHIPPED);
    const items = await as(() =>
      prisma.salesOrderItem.findMany({ where: { orderId: so.id }, orderBy: { lineNumber: 'asc' } }),
    );
    expect(items.map((i) => [Number(i.deliveredQuantity), Number(i.pendingQuantity)])).toEqual([
      [3, 0],
      [1, 0],
    ]);

    await as(() => notes.acknowledge(first.id, { receivedBy: 'Chef Anil' }));
    expect((await orders.findOne(so.id)).status).toBe(OrderStatus.SHIPPED); // second still open
    await as(() => notes.dispute(second.id, 'Oven door dented'));
    expect((await as(() => notes.findOne(second.id))).disputeReason).toBe('Oven door dented');
    await as(() => notes.acknowledge(second.id, { receivedBy: 'Chef Anil' }));
    expect((await orders.findOne(so.id)).status).toBe(OrderStatus.DELIVERED);

    expect((await as(() => notes.deliverableOrders())).map((o) => o.id)).not.toContain(so.id);
  });

  it('short stock leaves the note in draft; drafts can be cancelled; draft orders refused', async () => {
    const so = await order(OrderStatus.APPROVED);
    const note = await as(() =>
      notes.create({
        orderId: so.id,
        warehouseId: 'WH-EMPTY',
        lines: [{ orderItemId: so.items[0].id, quantity: 1 }],
      }),
    );
    await expect(as(() => notes.issue(note.id))).rejects.toThrow(/Insufficient stock/);
    const after = await as(() => notes.findOne(note.id));
    expect(after.status).toBe('draft');
    expect(
      Number(
        (await as(() => prisma.salesOrderItem.findFirst({ where: { id: so.items[0].id } })))
          ?.deliveredQuantity,
      ),
    ).toBe(0);
    expect(await as(() => prisma.stockEntry.count({ where: { referenceId: note.id } }))).toBe(0);

    expect((await as(() => notes.cancel(note.id))).status).toBe('cancelled');
    await expect(as(() => notes.cancel(note.id))).rejects.toThrow(/Only a draft/);

    const draft = await order(OrderStatus.DRAFT);
    await expect(
      as(() =>
        notes.create({
          orderId: draft.id,
          warehouseId: WH,
          lines: [{ orderItemId: draft.items[0].id, quantity: 1 }],
        }),
      ),
    ).rejects.toThrow(/cannot be delivered/);
  });
});
