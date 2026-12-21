import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Customer } from '../../src/modules/core/entities/customer.entity';
import { Item } from '../../src/modules/core/entities/item.entity';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { Discount } from '../../src/modules/sales/entities/discount.entity';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import { PaymentTerms } from '../../src/modules/sales/entities/payment-terms.entity';
import { PriceListItem } from '../../src/modules/sales/entities/price-list-item.entity';
import { Promotion } from '../../src/modules/sales/entities/promotion.entity';
import { Quotation } from '../../src/modules/sales/entities/quotation.entity';
import { SalesReport } from '../../src/modules/sales/entities/sales-report.entity';
import { SalesTarget } from '../../src/modules/sales/entities/sales-target.entity';
import { SpecialPrice } from '../../src/modules/sales/entities/special-price.entity';
import { OrderService } from '../../src/modules/sales/services/order.service';
import { PaymentTermsService } from '../../src/modules/sales/services/payment-terms.service';
import { PricingService } from '../../src/modules/sales/services/pricing.service';
import { SalesAnalyticsService } from '../../src/modules/sales/services/sales-analytics.service';
import { SalesReportService } from '../../src/modules/sales/services/sales-report.service';
import { SalesTargetService } from '../../src/modules/sales/services/sales-target.service';
import { PriceListItemService } from '../../src/modules/sales/services/price-list-item.service';
import { SpecialPriceService } from '../../src/modules/sales/services/special-price.service';
import { PromotionService } from '../../src/modules/sales/services/promotion.service';

/**
 * GAP-23 Sales: orders are confirmed (customer PO) and approved (not by their
 * author); targets, analytics and reports are measured from booked orders;
 * payment terms keep one default; lines are priced from the price list.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'salesrest_targets_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(fn: () => Promise<T>, username = 'clerk') =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);

describePg('Sales targets, analytics, reports, payment terms and order approval', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let orders: OrderService;
  let targets: SalesTargetService;
  let analytics: SalesAnalyticsService;
  let reports: SalesReportService;
  let terms: PaymentTermsService;
  let pricing: PricingService;
  let n = 0;
  const thisYear = new Date().getUTCFullYear();
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const order = (o: {
    status?: OrderStatus;
    date?: Date;
    seller?: string;
    state?: string;
    customer?: string;
    lines?: Array<{ code: string; net: number; tax: number }>;
    createdBy?: string;
    poNumber?: string;
  }) =>
    as(async () => {
      const lines = o.lines ?? [{ code: 'OVEN', net: 1000, tax: 180 }];
      const tax = lines.reduce((s, l) => s + l.tax, 0);
      const net = lines.reduce((s, l) => s + l.net, 0);
      const row = await prisma.salesOrder.create({
        data: {
          orderNumber: `SO-T-${++n}`,
          orderDate: o.date ?? day(-1),
          customerId: '11111111-1111-4111-8111-111111111111',
          customerName: o.customer ?? 'Acme Kitchens',
          status: o.status ?? OrderStatus.CONFIRMED,
          salesPersonName: o.seller ?? 'Asha',
          createdBy: o.createdBy ?? 'Asha',
          shippingAddress: {
            addressLine1: '1 Main St',
            city: 'Kochi',
            state: o.state ?? 'Kerala',
            country: 'India',
          },
          poNumber: o.poNumber,
          subtotal: net,
          taxAmount: tax,
          totalAmount: net + tax,
          companyId: A,
          items: {
            create: lines.map((l, i) => ({
              lineNumber: i + 1,
              itemName: l.code,
              itemCode: l.code,
              quantity: 1,
              uom: 'Nos',
              unitPrice: l.net,
              taxRate: 18,
              taxAmount: l.tax,
              lineTotal: l.net + l.tax,
            })),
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
    const events: any = new Proxy({}, { get: () => jest.fn().mockResolvedValue(undefined) });
    orders = new OrderService(prisma, events, undefined, ds);
    targets = new SalesTargetService(
      ds.getRepository(SalesTarget),
      ds.getRepository(PriceListItem),
      prisma,
    );
    analytics = new SalesAnalyticsService(
      prisma,
      ds.getRepository(Quotation),
      ds.getRepository(PriceListItem),
      ds.getRepository(Customer),
      ds.getRepository(Item),
    );
    reports = new SalesReportService(ds.getRepository(SalesReport), prisma);
    terms = new PaymentTermsService(ds.getRepository(PaymentTerms), prisma);
    const config = { get: (_k: string, d?: unknown) => d } as unknown as ConfigService;
    pricing = new PricingService(
      ds.getRepository(PriceListItem),
      ds.getRepository(SpecialPrice),
      ds.getRepository(Discount),
      ds.getRepository(Promotion),
      ds.getRepository(Customer),
      config,
      ds.getRepository(Item),
    );
    await as(() =>
      ds.getRepository(PriceListItem).save([
        {
          productCode: 'OVEN',
          productName: 'Oven',
          category: 'Cooking',
          basePrice: 1000,
          currentPrice: 1000,
          unit: 'Nos',
          status: 'active',
        },
        {
          productCode: 'SINK',
          productName: 'Sink',
          category: 'Washing',
          basePrice: 500,
          currentPrice: 500,
          unit: 'Nos',
          status: 'active',
        },
      ]),
    );
    await as(() =>
      ds.getRepository(Discount).save({
        name: '10 or more ovens',
        type: 'percentage',
        value: 10,
        minQuantity: 10,
        applicableProducts: ['OVEN'],
        status: 'active',
      } as any),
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

  it('confirms a draft only with the customer PO, and approval needs another user', async () => {
    const id = await order({ status: OrderStatus.DRAFT, createdBy: 'clerk' });
    await expect(as(() => orders.advance(id, 'confirm'))).rejects.toThrow(/PO number/);
    const confirmed = await as(() => orders.advance(id, 'confirm', { poNumber: 'PO-9' }));
    expect(confirmed.status).toBe(OrderStatus.CONFIRMED);
    expect(confirmed.poNumber).toBe('PO-9');
    await expect(as(() => orders.advance(id, 'confirm', { poNumber: 'PO-9' }))).rejects.toThrow(
      /cannot confirm/,
    );
    await expect(as(() => orders.advance(id, 'approve'))).rejects.toThrow(
      /approve a record that you raised/,
    );
    const approved = await as(() => orders.advance(id, 'approve'), 'manager');
    expect(approved.status).toBe(OrderStatus.APPROVED);
    const raw: any = await as(() => prisma.salesOrder.findUnique({ where: { id } }));
    expect(raw.confirmedBy).toBe('clerk');
    expect(raw.approvedBy).toBe('manager');
    await as(() => orders.advance(id, 'cancel', { reason: 'test cleanup' }), 'manager');
  });

  it('measures targets from booked orders: team, individual, regional and category', async () => {
    await order({
      seller: 'Asha',
      state: 'Kerala',
      lines: [
        { code: 'OVEN', net: 1000, tax: 180 },
        { code: 'SINK', net: 500, tax: 90 },
      ],
    });
    await order({
      seller: 'Ravi',
      state: 'Goa',
      status: OrderStatus.SHIPPED,
      lines: [{ code: 'SINK', net: 2000, tax: 360 }],
    });
    await order({
      seller: 'Asha',
      status: OrderStatus.DRAFT,
      lines: [{ code: 'OVEN', net: 9999, tax: 0 }],
    });
    await order({
      seller: 'Asha',
      status: OrderStatus.CANCELLED,
      lines: [{ code: 'OVEN', net: 9999, tax: 0 }],
    });
    await order({ seller: 'Asha', date: day(-400), lines: [{ code: 'OVEN', net: 7777, tax: 0 }] });

    const range = {
      startDate: day(-30).toISOString().slice(0, 10),
      endDate: day(30).toISOString().slice(0, 10),
    };
    const team = await as(() =>
      targets.create({ name: 'Team', type: 'team', target: 7000, ...range }),
    );
    expect(Number(team.achieved)).toBe(3500);
    expect(Number(team.progress)).toBe(50);
    expect(team.daysRemaining).toBeGreaterThan(0);

    const asha = await as(() =>
      targets.create({
        name: 'Asha',
        type: 'individual',
        assignedTo: 'asha',
        target: 1000,
        ...range,
      }),
    );
    expect(Number(asha.achieved)).toBe(1500);
    expect(asha.status).toBe('exceeded');

    const goa = await as(() =>
      targets.create({ name: 'Goa', type: 'regional', region: 'Goa', target: 4000, ...range }),
    );
    expect(Number(goa.achieved)).toBe(2000);

    const washing = await as(() =>
      targets.create({
        name: 'Sinks',
        type: 'category',
        category: 'Washing',
        target: 5000,
        ...range,
      }),
    );
    expect(Number(washing.achieved)).toBe(2500);
    const lines = await as(() => targets.contributions(washing.id));
    expect(lines.map((l) => l.value)).toEqual([2000, 500]);

    await expect(
      as(() => targets.create({ name: 'Bad', type: 'individual', target: 10, ...range })),
    ).rejects.toThrow(/sales person/);
    await expect(
      as(() =>
        targets.create({
          name: 'Bad',
          type: 'team',
          target: 10,
          startDate: range.endDate,
          endDate: range.startDate,
        }),
      ),
    ).rejects.toThrow(/end on or after/);

    const listed = await as(() => targets.findAll());
    expect(listed.find((t) => t.id === goa.id)?.achieved).toBe(2000);
  });

  it('computes analytics and reports from booked orders', async () => {
    const customers = await as(() => analytics.getCustomers());
    const acme = customers.find((c) => c.name === 'Acme Kitchens')!;
    // 1500 + 2000 this month, plus 7777 more than a year ago (not counted).
    expect(acme.totalRevenue).toBe(3500);
    expect(acme.totalOrders).toBe(2);

    const products = await as(() => analytics.getProducts());
    expect(products.find((p) => p.code === 'SINK')).toMatchObject({
      revenue: 2500,
      category: 'Washing',
    });

    const forecast = await as(() => analytics.getForecast());
    expect(forecast).toHaveLength(15);
    expect(forecast.filter((f) => f.isForecast)).toHaveLength(3);

    const dash = await as(() => analytics.getDashboard());
    if (new Date().getUTCMonth() > 0 || new Date().getUTCDate() > 1) {
      expect(dash.currentStats.revenue).toBeGreaterThanOrEqual(0);
    }
    expect(dash.monthlySales).toHaveLength(12);

    const from = `${thisYear - 2}-01-01`;
    const to = new Date().toISOString().slice(0, 10);
    const bySeller = await as(() =>
      reports.generate({ type: 'salesperson', fromDate: from, toDate: to }),
    );
    expect(bySeller.data!.rows).toEqual([
      expect.objectContaining({ name: 'Asha', orders: 2, revenue: 9277 }),
      expect.objectContaining({ name: 'Ravi', orders: 1, revenue: 2000 }),
    ]);
    expect(bySeller.generatedBy).toBe('clerk');
    const list = await as(() => reports.findAll());
    expect(list[0].data).toBeNull();
    expect((await as(() => reports.findOne(bySeller.id))).data!.rows).toHaveLength(2);
    await expect(
      as(() => reports.generate({ type: 'sales', fromDate: to, toDate: from })),
    ).rejects.toThrow(/end on or after/);
  });

  it('keeps one default payment term and protects terms in use', async () => {
    const net45 = await as(() => terms.create({ code: 'net45', name: 'Net 45', dueDays: 45 }));
    const net60 = await as(() =>
      terms.create({ code: 'NET60', name: 'Net 60', dueDays: 60, advancePercent: 20 }),
    );
    expect(net45.code).toBe('NET45');
    expect(Number(net60.balancePercent)).toBe(80);
    await expect(
      as(() => terms.create({ code: 'NET45', name: 'Again', dueDays: 1 })),
    ).rejects.toThrow(/already exist/);

    await as(() => terms.setDefault(net45.id));
    await as(() => terms.setDefault(net60.id));
    const all = await as(() => terms.findAll());
    expect(all.filter((t) => t.isDefault).map((t) => t.code)).toEqual(['NET60']);
    await expect(as(() => terms.update(net60.id, { status: 'inactive' as any }))).rejects.toThrow(
      /default/,
    );

    await as(() =>
      prisma.salesOrder.create({
        data: {
          orderNumber: 'SO-PT-1',
          customerName: 'X',
          paymentTerms: 'Net 45',
          companyId: A,
        } as any,
      }),
    );
    expect((await as(() => terms.findAll())).find((t) => t.code === 'NET45')?.usageCount).toBe(1);
    await expect(as(() => terms.remove(net45.id))).rejects.toThrow(/Orders use/);
  });

  it('prices document lines from the price list and volume discounts', async () => {
    const lines = await as(() =>
      pricing.priceLines('', [
        { productCode: 'OVEN', quantity: 10 },
        { productCode: 'SINK', quantity: 1 },
        { productCode: 'NOPE', quantity: 1 },
      ]),
    );
    expect(lines[0]).toMatchObject({
      priced: true,
      listPrice: 1000,
      netPrice: 900,
      discountPercent: 10,
    });
    expect(lines[1]).toMatchObject({
      priced: true,
      listPrice: 500,
      netPrice: 500,
      discountPercent: 0,
    });
    expect(lines[2]).toMatchObject({ priced: false });
    expect(lines[2].message).toMatch(/No active list price/);
  });

  it('moves prices in bulk, recording the change', async () => {
    const svc = new PriceListItemService(ds.getRepository(PriceListItem));
    const { updated } = await as(() => svc.bulkUpdate({ percent: 10, category: 'Washing' }));
    expect(updated).toBe(1);
    const sink = await as(() =>
      ds.getRepository(PriceListItem).findOneByOrFail({ productCode: 'SINK' }),
    );
    expect(Number(sink.currentPrice)).toBe(550);
    expect(Number(sink.priceChangePercent)).toBe(10);
    await expect(as(() => svc.bulkUpdate({ percent: 0 }))).rejects.toThrow(/non-zero/);
    await as(() => svc.update(sink.id, { currentPrice: 500 } as any));
  });

  it('applies a special price only once someone approves it', async () => {
    const svc = new SpecialPriceService(ds.getRepository(SpecialPrice));
    const sp = await as(() =>
      svc.create({
        customerName: 'Acme Kitchens',
        customerType: 'dealer',
        productCode: 'SINK',
        standardPrice: 500,
        specialPrice: 400,
        approvedBy: 'me',
        status: 'active',
      } as any),
    );
    expect(sp.status).toBe('pending_approval');
    expect(sp.approvedBy ?? null).toBeNull();
    expect(Number(sp.discountPercent)).toBe(20);
    let [line] = await as(() =>
      pricing.priceLines('Acme Kitchens', [{ productCode: 'SINK', quantity: 1 }]),
    );
    expect(line.netPrice).toBe(500);
    const ok = await as(() => svc.approve(sp.id), 'manager');
    expect(ok).toMatchObject({ status: 'active', approvedBy: 'manager' });
    [line] = await as(() =>
      pricing.priceLines('Acme Kitchens', [{ productCode: 'SINK', quantity: 1 }]),
    );
    expect(line.netPrice).toBe(400);
    const repriced = await as(() => svc.update(sp.id, { specialPrice: 380 } as any));
    expect(repriced.status).toBe('pending_approval');
    await expect(
      as(() =>
        svc.create({
          customerName: 'X',
          productCode: 'SINK',
          standardPrice: 100,
          specialPrice: 200,
        } as any),
      ),
    ).rejects.toThrow(/above the standard/);
  });

  it("reports a promotion's sales from booked orders in its window", async () => {
    const promo = await as(() =>
      ds.getRepository(Promotion).save({
        name: 'Sink fest',
        type: 'seasonal',
        discountType: 'percentage',
        discountValue: 5,
        status: 'active',
        applicableProducts: ['SINK'],
        startDate: day(-10),
        endDate: day(10),
      } as any),
    );
    const svc = new PromotionService(
      ds.getRepository(Promotion),
      prisma,
      ds.getRepository(PriceListItem),
    );
    const perf = await as(() => svc.performance(promo.id));
    expect(perf.orders).toBe(2);
    expect(perf.revenue).toBe(2500);
    expect(perf.products).toEqual([expect.objectContaining({ code: 'SINK', revenue: 2500 })]);
  });
});
