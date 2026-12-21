import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  Invoice,
  InvoiceLine,
  InvoiceStatus,
} from '../../src/modules/finance/entities/invoice.entity';
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import { OrderService } from '../../src/modules/sales/services/order.service';
import { AppDocument, AppDocumentCounter, DocumentStore } from '../../src/common/persistence';
import { RFPService } from '../../src/modules/sales/rfp.service';
import { QuotationService } from '../../src/modules/sales/services/quotation.service';
import {
  Quotation,
  QuotationItem,
  QuotationStatus,
} from '../../src/modules/sales/entities/quotation.entity';
import { Item } from '../../src/modules/core/entities/item.entity';
import { TaxMaster } from '../../src/modules/finance/entities/tax.entity';
import {
  BidStatus,
  RFPPriority,
  RFPStatus,
  RFPType,
} from '../../src/modules/sales/entities/rfp.entity';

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
/** A second user of the company: RFPs are approved by someone other than their author. */
const asManager = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'u2', username: 'manager', isSystemAdmin: false }, fn);

describePg('Sales order fulfilment', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let orders: OrderService;
  let rfps: RFPService;
  let quotes: QuotationService;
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
          billingAddress: {
            addressLine1: '1 Main St',
            city: 'Kochi',
            state: 'Kerala',
            postalCode: '682001',
            country: 'India',
          },
          poNumber: 'PO-77',
          companyId: A,
          items: {
            create: [
              {
                lineNumber: 1,
                itemName: 'Range hood',
                itemCode: 'RH-1',
                quantity: 2,
                uom: 'Nos',
                unitPrice: 1000,
                discountPercent: 10,
                taxRate: 18,
                taxAmount: 324,
                lineTotal: 2124,
              },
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
    const events: any = new Proxy({}, { get: () => jest.fn().mockResolvedValue(undefined) });
    orders = new OrderService(prisma, events, invoices, ds);
    rfps = new RFPService(
      events,
      new DocumentStore(ds.getRepository(AppDocument), ds.getRepository(AppDocumentCounter)),
      orders,
    );
    quotes = new QuotationService(
      ds.getRepository(Quotation),
      ds.getRepository(QuotationItem),
      ds.getRepository(Item),
      ds.getRepository(TaxMaster),
      {} as any,
      orders,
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

  it('walks an order from production to completion', async () => {
    const id = await order();
    await as(() => orders.advance(id, 'start-production'));
    await as(() => orders.advance(id, 'ready'));
    await expect(as(() => orders.advance(id, 'ship'))).rejects.toThrow(
      /carrier or the tracking number/,
    );
    const shipped = await as(() =>
      orders.advance(id, 'ship', { carrier: 'BlueDart', trackingNumber: 'BD123' }),
    );
    expect(shipped.status).toBe(OrderStatus.SHIPPED);
    expect(shipped.carrier).toBe('BlueDart');
    expect(shipped.trackingNumber).toBe('BD123');
    expect(shipped.shippedAt).toBeTruthy();
    const delivered = await as(() => orders.advance(id, 'deliver', { date: '2026-12-10' }));
    expect(delivered.actualDeliveryDate?.slice(0, 10)).toBe('2026-12-10');
    const done = await as(() => orders.advance(id, 'complete'));
    expect(done.status).toBe(OrderStatus.COMPLETED);
    await expect(as(() => orders.advance(id, 'cancel', { reason: 'late' }))).rejects.toThrow(
      /cannot cancel/,
    );
  });

  it('refuses steps out of order and cancels only with a reason', async () => {
    const id = await order(OrderStatus.DRAFT);
    await expect(as(() => orders.advance(id, 'ship', { carrier: 'X' }))).rejects.toThrow(
      /cannot ship/,
    );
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
    const inv = await as(() =>
      ds
        .getRepository(Invoice)
        .findOneOrFail({ where: { id: invoiceId }, relations: ['lines'] as any }),
    );
    expect(inv.status).toBe(InvoiceStatus.DRAFT);
    expect(inv.referenceId).toBe(id);
    expect(inv.billingAddress).toContain('Kochi');
    expect(Number(inv.subtotal)).toBeCloseTo(1800, 2);
    expect(Number(inv.taxAmount)).toBeCloseTo(324, 2);
    expect(Number(inv.totalAmount)).toBeCloseTo(2124, 2);
    const days = Math.round(
      (new Date(inv.dueDate as any).getTime() - new Date(inv.invoiceDate as any).getTime()) /
        86_400_000,
    );
    expect(days).toBe(45);
    await expect(as(() => orders.createInvoice(id))).rejects.toThrow(/already invoiced/);

    await ds.query(`UPDATE invoices SET status = $1 WHERE id = $2`, [
      InvoiceStatus.CANCELLED,
      invoiceId,
    ]);
    await expect(as(() => orders.createInvoice(id))).resolves.toHaveProperty('invoiceId');
  });
  it('tracks an RFP bid to a win and raises a draft order at the bid prices', async () => {
    const rfp = await as(() =>
      rfps.create({
        title: 'Hospital kitchen',
        description: 'Kitchen equipment',
        type: RFPType.NEW_PROJECT,
        priority: RFPPriority.HIGH,
        customerId: '22222222-2222-4222-8222-222222222222',
        customerName: 'City Hospital',
        issueDate: '2026-11-01',
        submissionDeadline: '2026-12-01',
        projectScope: 'Supply and install',
        deliverables: [],
        currency: 'INR',
        items: [
          { itemName: 'Combi oven', description: '', quantity: 2, unit: 'Nos' },
          { itemName: 'Exhaust hood', description: '', quantity: 1, unit: 'Nos' },
        ],
        createdBy: 'clerk',
        status: RFPStatus.SUBMITTED,
      } as any),
    );
    const [oven, hood] = rfp.items;
    const prices = { [oven.id]: 250000, [hood.id]: 80000 };
    await expect(as(() => rfps.submitBid(rfp.id, { prices }))).rejects.toThrow(/must be approved/);
    await asManager(() => rfps.approve(rfp.id, 'manager'));
    await expect(as(() => rfps.submitBid(rfp.id, { prices: { [oven.id]: 1 } }))).rejects.toThrow(
      /bid price for Exhaust hood/,
    );
    await expect(as(() => rfps.markWon(rfp.id))).rejects.toThrow(/not submitted/);

    const submitted = await as(() => rfps.submitBid(rfp.id, { prices, validityDays: 45 }));
    expect(submitted).toMatchObject({
      bidStatus: BidStatus.SUBMITTED,
      proposalValue: 580000,
      proposalValidityDays: 45,
    });
    await as(() => rfps.shortlist(rfp.id, 'Down to two'));

    const won = await as(() => rfps.markWon(rfp.id, { customerPoNumber: 'CH-PO-9' }));
    expect(won.bidStatus).toBe(BidStatus.WON);
    expect(won.relatedOrderNumber).toBeTruthy();
    const order = await as(() => orders.findOne(won.relatedOrderId!));
    expect(order).toMatchObject({
      status: OrderStatus.DRAFT,
      customerName: 'City Hospital',
      rfpId: rfp.id,
      poNumber: 'CH-PO-9',
    });
    expect(order.items.map((i) => [i.itemName, i.quantity, i.unitPrice])).toEqual([
      ['Combi oven', 2, 250000],
      ['Exhaust hood', 1, 80000],
    ]);
    expect(order.subtotal).toBe(580000);
    await expect(as(() => rfps.markWon(rfp.id))).rejects.toThrow(/is won/);
    await expect(as(() => rfps.markLost(rfp.id, { reason: 'x' }))).rejects.toThrow(/is won/);
  });

  it('records lost and no-bid outcomes with a reason', async () => {
    const make = () =>
      as(() =>
        rfps.create({
          title: 'Canteen',
          description: '',
          type: RFPType.NEW_PROJECT,
          priority: RFPPriority.LOW,
          customerName: 'Acme',
          issueDate: '2026-11-01',
          submissionDeadline: '2026-12-01',
          projectScope: '',
          deliverables: [],
          items: [{ itemName: 'Fryer', description: '', quantity: 1, unit: 'Nos' }],
          createdBy: 'clerk',
          status: RFPStatus.SUBMITTED,
        } as any),
      ).then((r) => asManager(() => rfps.approve(r.id, 'manager')));
    const a = await make();
    await as(() => rfps.submitBid(a.id, { prices: { [a.items[0].id]: 1000 } }));
    await expect(as(() => rfps.markLost(a.id, { reason: ' ' }))).rejects.toThrow(/reason/);
    const lost = await as(() => rfps.markLost(a.id, { reason: 'Price', competitor: 'Rival Co' }));
    expect(lost).toMatchObject({
      bidStatus: BidStatus.LOST,
      lostReason: 'Price',
      winningCompetitor: 'Rival Co',
    });

    const b = await make();
    const declined = await as(() => rfps.noBid(b.id, 'Outside our range'));
    expect(declined.bidStatus).toBe(BidStatus.NO_BID);
    await expect(
      as(() => rfps.submitBid(b.id, { prices: { [b.items[0].id]: 1 } })),
    ).rejects.toThrow(/no bid/);
    expect(
      (await as(() => rfps.findAll({ bidStatus: 'lost,no_bid' }))).map((r) => r.id).sort(),
    ).toEqual([a.id, b.id].sort());
  });
  const quote = (validUntil = '2099-12-31') =>
    as(() =>
      quotes.create({
        customerId: '33333333-3333-4333-8333-333333333333',
        customerName: 'Hotel Grand',
        quotationDate: new Date().toISOString().slice(0, 10),
        validUntil,
        currency: 'INR',
        paymentTerms: 'Net 15',
        items: [
          {
            productId: '44444444-4444-4444-8444-444444444444',
            productCode: 'TBL',
            productName: 'Work table',
            quantity: 3,
            unitPrice: 20000,
            discountPercentage: 5,
            taxRate: 18,
          },
        ],
      } as any),
    );

  it('runs a quotation from draft to a converted sales order', async () => {
    const q = await quote();
    // No cost on file, so the margin is healthy (100%) and it goes straight out.
    await expect(as(() => quotes.accept(q.id))).rejects.toThrow(/draft; you cannot accept/);
    const sent = await as(() => quotes.send(q.id));
    expect(sent.status).toBe(QuotationStatus.SENT);
    await expect(as(() => quotes.update(q.id, { ...q, items: [] } as any))).rejects.toThrow(
      /only drafts can be edited/,
    );
    await as(() => quotes.accept(q.id, { customerReference: 'HG-77' }));
    const { orderId, orderNumber, quotation } = await as(() => quotes.convert(q.id));
    expect(quotation.status).toBe(QuotationStatus.CONVERTED);
    expect(quotation.convertedToOrderId).toBe(orderId);
    expect(orderNumber).toBeTruthy();
    const order = await as(() => orders.findOne(orderId));
    expect(order).toMatchObject({
      status: OrderStatus.DRAFT,
      quotationId: q.id,
      customerName: 'Hotel Grand',
    });
    expect(order.items[0]).toMatchObject({
      quantity: 3,
      unitPrice: 20000,
      discount: 5,
      taxRate: 18,
    });
    await expect(as(() => quotes.convert(q.id))).rejects.toThrow(/only accepted/);
  });

  it('expires lapsed quotations and revises them into a new draft', async () => {
    const q = await quote();
    await as(() => quotes.send(q.id));
    await ds.query(`UPDATE sales_quotations SET "validUntil" = current_date - 1 WHERE id = $1`, [
      q.id,
    ]);
    const expired = await as(() => quotes.findAll({ status: 'Expired' }));
    expect(expired.map((x) => x.id)).toContain(q.id);
    const rev = await as(() => quotes.revise(q.id));
    expect(rev).toMatchObject({
      status: QuotationStatus.DRAFT,
      revision: 2,
      quotationNumber: `${q.quotationNumber}-R2`,
    });
    expect(rev.items).toHaveLength(1);
    await expect(as(() => quotes.reject(rev.id, 'x'))).rejects.toThrow(/draft; you cannot reject/);
    const dup = await as(() => quotes.duplicate(rev.id));
    expect(dup.quotationNumber).not.toBe(rev.quotationNumber);
  });
});
