import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  Invoice,
  InvoiceLine,
  InvoiceType,
} from '../../src/modules/finance/entities/invoice.entity';
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import { OrderService } from '../../src/modules/sales/services/order.service';
import { SalesReturnService } from '../../src/modules/sales/services/sales-return.service';

/**
 * GAP-23 Sales: returns run request -> approve -> receive -> inspect ->
 * complete, restock into a warehouse and credit the customer (or replace).
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'sales_returns_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const CUSTOMER = '11111111-1111-4111-8111-111111111111';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const clerk = <T>(fn: () => Promise<T>) => as('clerk', fn);
const manager = <T>(fn: () => Promise<T>) => as('manager', fn);

describePg('Sales returns', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let orders: OrderService;
  let returns: SalesReturnService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const shippedOrder = (status: OrderStatus = OrderStatus.DELIVERED) =>
    clerk(async () => {
      const row = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-R-${++n}`,
          customerId: CUSTOMER,
          customerName: 'Acme Kitchens',
          status,
          companyId: A,
          items: {
            create: [
              {
                lineNumber: 1,
                itemId: 'ITEM-HOOD',
                itemName: 'Range hood',
                itemCode: 'RH-1',
                quantity: 4,
                uom: 'Nos',
                unitPrice: 1000,
                discountPercent: 10,
                taxRate: 18,
                taxAmount: 648,
                lineTotal: 4248,
              },
              {
                lineNumber: 2,
                itemName: 'Install kit',
                itemCode: 'KIT',
                quantity: 2,
                uom: 'Nos',
                unitPrice: 50,
                taxRate: 0,
                lineTotal: 100,
              },
            ],
          },
        } as any,
        include: { items: { orderBy: { lineNumber: 'asc' } } },
      });
      return row;
    });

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
    const invoices = new InvoiceService(
      ds.getRepository(Invoice),
      ds.getRepository(InvoiceLine),
      ds,
      {} as any,
    );
    const stock = new StockEntryService(
      prisma,
      new StockValuationService(prisma),
      {} as any,
      { logAction() {} } as any,
    );
    orders = new OrderService(prisma, { emit: async () => undefined } as any, invoices, ds);
    returns = new SalesReturnService(prisma, orders, invoices, stock, ds);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('refund: approve, receive, inspect, restock and credit the customer', async () => {
    const order = await shippedOrder();
    const [hood, kit] = order.items;
    const info = await clerk(() => returns.returnable(order.id));
    expect(info.lines[0]).toMatchObject({ returnableQuantity: 4, unitPrice: 900 });

    const ret = await clerk(() =>
      returns.create({
        orderId: order.id,
        returnReason: 'Damaged in transit',
        restockingFee: 100,
        lines: [
          { orderItemId: hood.id, quantity: 2 },
          { orderItemId: kit.id, quantity: 1 },
        ],
      }),
    );
    expect(ret).toMatchObject({
      status: 'pending',
      subtotal: 1850,
      totalRefundAmount: 1750,
      resolution: 'refund',
    });

    // More than is left to return is refused while this one is live.
    await expect(
      clerk(() =>
        returns.create({
          orderId: order.id,
          returnReason: 'x',
          lines: [{ orderItemId: hood.id, quantity: 3 }],
        }),
      ),
    ).rejects.toThrow(/only 2 can still be returned/);

    await expect(clerk(() => returns.receive(ret.id, { lines: [] }))).rejects.toThrow(
      /cannot receive/,
    );
    const approved = await manager(() => returns.approve(ret.id));
    expect(approved.raNumber).toMatch(/^RA-/);
    expect(approved.approvedBy).toBe('manager');

    const hoodLine = approved.items.find((i) => i.productCode === 'RH-1')!;
    const kitLine = approved.items.find((i) => i.productCode === 'KIT')!;
    const received = await clerk(() =>
      returns.receive(ret.id, {
        carrier: 'BlueDart',
        lines: [
          { id: hoodLine.id, receivedQuantity: 2, condition: 'dented' },
          { id: kitLine.id, receivedQuantity: 0 },
        ],
      }),
    );
    expect(received).toMatchObject({ status: 'received', subtotal: 1800, totalRefundAmount: 1700 });

    await expect(clerk(() => returns.inspect(ret.id, { lines: [] }))).rejects.toThrow(
      /inspection result/,
    );
    await clerk(() =>
      returns.inspect(ret.id, {
        lines: [{ id: hoodLine.id, inspectionResult: 'pass', disposition: 'restock' }],
      }),
    );
    await expect(clerk(() => returns.complete(ret.id, {}))).rejects.toThrow(/warehouse/);
    const done = await clerk(() => returns.complete(ret.id, { warehouseId: 'WH-MAIN' }));
    expect(done.status).toBe('completed');
    expect(done.stockEntryNumber).toBeTruthy();
    expect(done.creditNoteNumber).toBeTruthy();

    const bal = await clerk(() =>
      prisma.stockBalance.findFirst({ where: { itemId: 'ITEM-HOOD', warehouseId: 'WH-MAIN' } }),
    );
    expect(Number(bal?.availableQuantity)).toBe(2);

    const note = await clerk(() =>
      ds.getRepository(Invoice).findOneOrFail({ where: { id: done.creditNoteId! } }),
    );
    expect(note.invoiceType).toBe(InvoiceType.CREDIT_NOTE);
    expect(note.partyId).toBe(CUSTOMER);
    // 2 x 900 + 18% tax - 100 restocking fee
    expect(Number(note.totalAmount)).toBeCloseTo(1800 + 324 - 100, 2);

    await expect(clerk(() => returns.complete(ret.id, { warehouseId: 'WH-MAIN' }))).rejects.toThrow(
      /cannot complete/,
    );
    // Only what came back counts against the order now.
    const after = await clerk(() => returns.returnable(order.id));
    expect(after.lines[0].returnableQuantity).toBe(2);
    expect(after.lines[1].returnableQuantity).toBe(2);
  });

  it('replacement: a no-charge approved order instead of a credit note', async () => {
    const order = await shippedOrder(OrderStatus.SHIPPED);
    const ret = await clerk(() =>
      returns.create({
        orderId: order.id,
        resolution: 'replacement',
        returnReason: 'Wrong finish',
        lines: [{ orderItemId: order.items[0].id, quantity: 1 }],
      }),
    );
    await manager(() => returns.approve(ret.id));
    const line = ret.items[0];
    await clerk(() => returns.receive(ret.id, { lines: [{ id: line.id, receivedQuantity: 1 }] }));
    await clerk(() =>
      returns.inspect(ret.id, {
        lines: [{ id: line.id, inspectionResult: 'fail', disposition: 'scrap' }],
      }),
    );
    const done = await clerk(() => returns.complete(ret.id));
    expect(done.creditNoteNumber).toBeNull();
    expect(done.replacementOrderNumber).toBeTruthy();
    const replacement = await clerk(() => orders.findOne(done.replacementOrderId!));
    expect(replacement.status).toBe(OrderStatus.APPROVED);
    expect(replacement.totalAmount).toBe(0);
    expect(replacement.items[0].quantity).toBe(1);
  });

  it('refuses returns on unshipped orders and rejects need a reason', async () => {
    const draft = await shippedOrder(OrderStatus.APPROVED);
    await expect(
      clerk(() =>
        returns.create({
          orderId: draft.id,
          returnReason: 'x',
          lines: [{ orderItemId: draft.items[0].id, quantity: 1 }],
        }),
      ),
    ).rejects.toThrow(/only shipped or delivered/);

    const order = await shippedOrder();
    const ret = await clerk(() =>
      returns.create({
        orderId: order.id,
        returnReason: 'Changed mind',
        lines: [{ orderItemId: order.items[0].id, quantity: 1 }],
      }),
    );
    await expect(manager(() => returns.reject(ret.id, ' '))).rejects.toThrow(/reason/);
    const rejected = await manager(() => returns.reject(ret.id, 'Outside return window'));
    expect(rejected.status).toBe('rejected');
    // A rejected return frees the quantity again.
    expect((await clerk(() => returns.returnable(order.id))).lines[0].returnableQuantity).toBe(4);
  });
});
