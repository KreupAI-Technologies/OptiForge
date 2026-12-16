import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { OrderService } from '../../src/modules/sales/services/order.service';
import { Quote, QuoteItem, QuoteStatus, QuoteTemplate, QuoteVersion } from '../../src/modules/cpq/entities/quote.entity';
import { CPQSettings } from '../../src/modules/cpq/entities/cpq-settings.entity';
import { QuoteService } from '../../src/modules/cpq/services/quote.service';

/**
 * GAP-23 CPQ: a quote goes draft -> approval (when the company's thresholds
 * ask for it, approved by someone else) -> sent -> accepted -> a draft sales
 * order through the Sales order service; every step is guarded on status.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'cpq_quote_lifecycle_it';
const A = '00000000-0000-4000-8000-0000000000c1';
const CUSTOMER = '11111111-1111-4111-8111-1111111111c1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const rep = <T>(fn: () => Promise<T>) => as('rep', fn);
const manager = <T>(fn: () => Promise<T>) => as('manager', fn);

describePg('CPQ quote lifecycle', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let quotes: QuoteService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const draft = (discount = 0) =>
    rep(() =>
      quotes.create(
        A,
        { customerId: CUSTOMER, customerName: 'Harbour Grill', name: 'Line 1', taxPercentage: 10, currency: 'INR' },
        [
          { sku: 'RNG-6', name: 'Six-burner range', quantity: 2, listPrice: 1000, costPrice: 600, discountPercentage: discount },
          { sku: 'HOOD', name: 'Exhaust hood', quantity: 1, listPrice: 500, costPrice: 300 },
        ],
      ),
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
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [A, A]);

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const orders = new OrderService(prisma, { emit: async () => undefined } as any, undefined, ds);
    quotes = new QuoteService(
      ds.getRepository(Quote),
      ds.getRepository(QuoteItem),
      ds.getRepository(QuoteTemplate),
      ds.getRepository(QuoteVersion),
      ds.getRepository(CPQSettings),
      orders,
    );
    await ds.getRepository(CPQSettings).save({
      companyId: A,
      requireDiscountApproval: true,
      discountApprovalThreshold: 10,
    } as Partial<CPQSettings>);
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('prices the lines and records the creator', async () => {
    const q = await draft();
    expect(q.quoteNumber).toMatch(/^QT-\d{4}-\d{5}$/);
    expect(q).toMatchObject({ status: QuoteStatus.DRAFT, createdBy: 'rep' });
    expect(Number(q.subtotal)).toBe(2500);
    expect(Number(q.taxAmount)).toBe(250);
    expect(Number(q.totalAmount)).toBe(2750);
    expect(Number(q.marginAmount)).toBe(1000);
  });

  it('sends a draft under the threshold, then accept converts it into one sales order', async () => {
    const q = await draft(5);
    const sent = await rep(() => quotes.sendToCustomer(A, q.id));
    expect(sent).toMatchObject({ status: QuoteStatus.SENT, sentBy: 'rep' });
    expect(sent.expirationDate).toBeTruthy();
    await expect(rep(() => quotes.update(A, q.id, { notes: 'late edit' }))).rejects.toThrow(/only drafts/);
    await expect(rep(() => quotes.recordCustomerResponse(A, q.id, false))).rejects.toThrow(/why/);
    await rep(() => quotes.recordCustomerResponse(A, q.id, true, 'PO 4471'));

    const [first, second] = await Promise.allSettled([
      rep(() => quotes.convertToOrder(A, q.id)),
      rep(() => quotes.convertToOrder(A, q.id)),
    ]);
    const ok = [first, second].filter((r) => r.status === 'fulfilled');
    expect(ok).toHaveLength(1);
    const res = (ok[0] as PromiseFulfilledResult<{ quote: Quote; orderId: string; orderNumber: string }>).value;
    expect(res.quote).toMatchObject({ status: QuoteStatus.CONVERTED, convertedOrderId: res.orderId });
    const order = await rep(() => prisma.salesOrder.findUnique({ where: { id: res.orderId }, include: { items: true } as any }));
    expect(order).toMatchObject({ customerId: CUSTOMER, customerName: 'Harbour Grill' });
    expect((order as any).items).toHaveLength(2);
  });

  it('over the discount threshold it needs approval by someone else', async () => {
    const q = await draft(15);
    await expect(rep(() => quotes.sendToCustomer(A, q.id))).rejects.toThrow(/needs approval/);
    await rep(() => quotes.submitForApproval(A, q.id));
    await expect(rep(() => quotes.approve(A, q.id))).rejects.toThrow();
    await expect(manager(() => quotes.reject(A, q.id, ''))).rejects.toThrow(/reason/);
    const approved = await manager(() => quotes.approve(A, q.id, 'ok for key account'));
    expect(approved).toMatchObject({ status: QuoteStatus.APPROVED, approvedBy: 'manager' });
    await expect(manager(() => quotes.approve(A, q.id))).rejects.toThrow(/cannot approve/);
    expect(await rep(() => quotes.sendToCustomer(A, q.id))).toMatchObject({ status: QuoteStatus.SENT });
  });

  it('copies, versions and cancels; only drafts are deleted', async () => {
    const q = await draft();
    const copy = await rep(() => quotes.duplicate(A, q.id));
    expect(copy.id).not.toBe(q.id);
    expect(copy.status).toBe(QuoteStatus.DRAFT);
    expect(Number(copy.totalAmount)).toBe(Number(q.totalAmount));

    await rep(() => quotes.sendToCustomer(A, q.id));
    const v2 = await rep(() => quotes.createVersion(A, q.id, 'price change'));
    expect(v2).toMatchObject({ version: 2, parentQuoteId: q.id, status: QuoteStatus.DRAFT });
    expect(v2.sentAt).toBeNull();
    expect(await rep(() => quotes.findVersions(A, q.id))).toHaveLength(1);

    await expect(rep(() => quotes.delete(A, q.id))).rejects.toThrow(/Only draft/);
    await expect(rep(() => quotes.cancel(A, copy.id, ''))).rejects.toThrow(/reason/);
    expect(await rep(() => quotes.cancel(A, copy.id, 'customer went elsewhere'))).toMatchObject({ status: QuoteStatus.CANCELLED });
    await rep(() => quotes.delete(A, v2.id));
    await expect(rep(() => quotes.findOne(A, v2.id))).rejects.toThrow(/not found/);
  });
});
