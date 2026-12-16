import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Invoice, InvoiceLine, InvoiceStatus } from '../../src/modules/finance/entities/invoice.entity';
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import { OrderService } from '../../src/modules/sales/services/order.service';

/**
 * GAP-23 Sales: sales orders move through fulfilment (production, dispatch,
 * delivery, completion, cancellation) with guarded steps, follow production
 * and logistics events, and bill once through finance invoices.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'sales_order_fulfilment_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'u1', username: 'clerk', isSystemAdmin: false }, fn);

describePg('Sales order fulfilment', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let orders: OrderService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const order = (status: OrderStatus = OrderStatus.APPROVED) =>
    as(async () => {
      const row = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-T-${++n}`,
          customerId: '11111111-1111-4111-8111-111111111111',
          customerName: 'Acme Kitchens',
          status,
          paymentTerms: 'Net 45',
          billingAddress: { addressLine1: '1 Main St', city: 'Kochi', state: 'Kerala', postalCode: '682001', country: 'India' },
          poNumber: 'PO-77',
          companyId: A,
          items: {
            create: [
              { lineNumber: 1, itemName: 'Range hood', itemCode: 'RH-1', quantity: 2, uom: 'Nos', unitPrice: 1000, discountPercent: 10, taxRate: 18, taxAmount: 324, lineTotal: 2124 },
            ],
          },
        } as any,
      });
      return row.id;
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
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [A, A]);

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const invoices = new InvoiceService(
      ds.getRepository(Invoice),
      ds.getRepository(InvoiceLine),
      ds,
      {} as any,
    );
    orders = new OrderService(prisma, {} as any, invoices, ds);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('walks an order from production to completion', async () => {
    const id = await order();
    await as(() => orders.advance(id, 'start-production'));
    await as(() => orders.advance(id, 'ready'));
    await expect(as(() => orders.advance(id, 'ship'))).rejects.toThrow(/carrier or the tracking number/);
    const shipped = await as(() => orders.advance(id, 'ship', { carrier: 'BlueDart', trackingNumber: 'BD123' }));
    expect(shipped.status).toBe(OrderStatus.SHIPPED);
    expect(shipped.carrier).toBe('BlueDart');
    expect(shipped.trackingNumber).toBe('BD123');
    expect(shipped.shippedAt).toBeTruthy();
    const delivered = await as(() => orders.advance(id, 'deliver', { date: '2026-12-10' }));
    expect(delivered.actualDeliveryDate?.slice(0, 10)).toBe('2026-12-10');
    const done = await as(() => orders.advance(id, 'complete'));
    expect(done.status).toBe(OrderStatus.COMPLETED);
    await expect(as(() => orders.advance(id, 'cancel', { reason: 'late' }))).rejects.toThrow(/cannot cancel/);
  });

  it('refuses steps out of order and cancels only with a reason', async () => {
    const id = await order(OrderStatus.DRAFT);
    await expect(as(() => orders.advance(id, 'ship', { carrier: 'X' }))).rejects.toThrow(/cannot ship/);
    await expect(as(() => orders.advance(id, 'cancel'))).rejects.toThrow(/reason/);
    const cancelled = await as(() => orders.advance(id, 'cancel', { reason: 'Customer withdrew' }));
    expect(cancelled.status).toBe(OrderStatus.CANCELLED);
    expect(cancelled.cancellationReason).toBe('Customer withdrew');
  });

  it('lets only one of two concurrent steps through', async () => {
    const id = await order(OrderStatus.READY_FOR_DISPATCH);
    const results = await Promise.allSettled([
      as(() => orders.advance(id, 'ship', { carrier: 'A' })),
      as(() => orders.advance(id, 'ship', { carrier: 'B' })),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('follows production and logistics events forward only', async () => {
    const id = await order();
    await as(() => orders.syncFromEvent(id, 'start-production'));
    expect((await as(() => orders.findOne(id))).status).toBe(OrderStatus.IN_PRODUCTION);
    await as(() => orders.syncFromEvent(id, 'ship'));
    expect((await as(() => orders.findOne(id))).status).toBe(OrderStatus.SHIPPED);
    await as(() => orders.syncFromEvent(id, 'start-production'));
    expect((await as(() => orders.findOne(id))).status).toBe(OrderStatus.SHIPPED);
    await as(() => orders.syncFromEvent(id, 'deliver'));
    expect((await as(() => orders.findOne(id))).status).toBe(OrderStatus.DELIVERED);
  });

  it('bills an approved order once, as a draft finance invoice', async () => {
    const draft = await order(OrderStatus.DRAFT);
    await expect(as(() => orders.createInvoice(draft))).rejects.toThrow(/approved before/);

    const id = await order();
    const { invoiceId, invoiceNumber } = await as(() => orders.createInvoice(id));
    expect(invoiceNumber).toBeTruthy();
    const inv = await as(() => ds.getRepository(Invoice).findOneOrFail({ where: { id: invoiceId }, relations: ['lines'] as any }));
    expect(inv.status).toBe(InvoiceStatus.DRAFT);
    expect(inv.referenceId).toBe(id);
    expect(inv.billingAddress).toContain('Kochi');
    expect(Number(inv.subtotal)).toBeCloseTo(1800, 2);
    expect(Number(inv.taxAmount)).toBeCloseTo(324, 2);
    expect(Number(inv.totalAmount)).toBeCloseTo(2124, 2);
    const days = Math.round((new Date(inv.dueDate as any).getTime() - new Date(inv.invoiceDate as any).getTime()) / 86_400_000);
    expect(days).toBe(45);
    await expect(as(() => orders.createInvoice(id))).rejects.toThrow(/already invoiced/);

    await ds.query(`UPDATE invoices SET status = $1 WHERE id = $2`, [InvoiceStatus.CANCELLED, invoiceId]);
    await expect(as(() => orders.createInvoice(id))).resolves.toHaveProperty('invoiceId');
  });
});
