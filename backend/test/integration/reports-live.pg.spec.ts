import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { REPORT_PERIODS } from '../../src/modules/reports/services/report-period';
import { ReportLiveService } from '../../src/modules/reports/services/report-live.service';

/**
 * GAP-23 Reports: report pages compute their figures from the live module
 * tables of the caller's company. Every definition runs against the migrated
 * schema, and figures from another company never leak in.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'misc_reports_live_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';

describePg('Live report datasets', () => {
  jest.setTimeout(600_000);
  let admin: DataSource;
  let ds: DataSource;
  let live: ReportLiveService;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
    });
    await ds.initialize();
    await ds.runMigrations();
    live = new ReportLiveService(ds);

    for (const [company, n, amount, status] of [
      [A, 'SO-A1', 1000, 'delivered'],
      [A, 'SO-A2', 500, 'approved'],
      [A, 'SO-A3', 250, 'shipped'],
      [B, 'SO-B1', 99999, 'delivered'],
    ] as const) {
      await ds.query(
        `INSERT INTO sales_orders (id, "orderNumber", "customerId", "customerName", "totalAmount", status, "companyId",
           "orderDate", "promisedDeliveryDate", "deliveredAt", "createdAt", "updatedAt")
         VALUES (gen_random_uuid()::text, $1, 'c1', 'Harbour Grill', $2, $3, $4, now(), now() + interval '1 day',
           CASE WHEN $3 = 'delivered' THEN now() END, now(), now())`,
        [n, amount, status, company],
      );
    }
    await ds.query(
      `INSERT INTO ncrs (id, "ncrNumber", title, source, description, "reportedBy", severity, status, "reportedDate", "companyId")
       VALUES (gen_random_uuid(), 'NCR-1', 'Weld crack', 'production', 'x', 'qa', 'major', 'open', CURRENT_DATE - 3, $1),
              (gen_random_uuid(), 'NCR-2', 'Paint', 'production', 'x', 'qa', 'minor', 'closed', CURRENT_DATE - 9, $1),
              (gen_random_uuid(), 'NCR-9', 'Other company', 'production', 'x', 'qa', 'critical', 'open', CURRENT_DATE, $2)`,
      [A, B],
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    await admin?.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin?.destroy();
  });

  it('every live report runs against the migrated schema', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn');
    for (const key of live.keys()) {
      const report = await live.build(A, key);
      expect(report?.payload).toBeDefined();
    }
    // A missing table or column is skipped with a warning in production;
    // against the full schema there must be none.
    expect(warn.mock.calls).toEqual([]);
    warn.mockRestore();
  });

  it('a period narrows the reports that offer one, and an unknown one changes nothing', async () => {
    await ds.query(
      `INSERT INTO petty_cash (id, "companyId", custodian, amount, date, purpose, category, status)
       VALUES (gen_random_uuid(), $1, 'Ravi', 1000, CURRENT_DATE - 800, 'Float', 'Replenishment', 'approved'),
              (gen_random_uuid(), $1, 'Ravi', 200, CURRENT_DATE - 700, 'Tea', 'Pantry', 'approved'),
              (gen_random_uuid(), $1, 'Ravi', 50, CURRENT_DATE, 'Courier', 'Postage', 'approved')`,
      [A],
    );
    const box = async (period?: string) =>
      (await live.build(A, 'accounts.petty-cash', period))!.payload;
    expect(await box()).toMatchObject({
      openingBalance: 0,
      totalDisbursed: 250,
      closingBalance: 750,
    });
    expect(await box('1; drop table x')).toMatchObject({ totalDisbursed: 250 });
    // The year starts with what was left in the box before it.
    expect(await box('this-year')).toMatchObject({
      openingBalance: 800,
      totalDisbursed: 50,
      closingBalance: 750,
      transactionCount: 1,
    });

    const warn = jest.spyOn(Logger.prototype, 'warn');
    for (const key of [
      'accounts.expense-claims',
      'after-sales.service-calls',
      'hr.attendance',
      'hr.leave',
      'logistics.shipping',
      'quality.dashboard',
    ])
      for (const period of REPORT_PERIODS)
        expect((await live.build(A, key, period))?.payload).toBeDefined();
    expect(warn.mock.calls).toEqual([]);
    warn.mockRestore();
  });

  it('order fulfilment counts only the caller company', async () => {
    const r = await live.build(A, 'sales.orders');
    expect(r!.payload).toEqual({
      totalOrders: 3,
      pendingOrders: 1,
      shippedOrders: 1,
      deliveredOrders: 1,
      onTimeDelivery: 100,
    });
    const rows = (await live.build(A, 'sales.orders.status'))!.payload.rows as Array<{
      id: string;
      number: string;
      status: string;
    }>;
    expect(rows.map((r) => r.number).sort()).toEqual(['SO-A1', 'SO-A2', 'SO-A3']);
    expect(rows.find((r) => r.number === 'SO-A3')!.status).toBe('Shipped');
    // Rows link to the order detail, which looks orders up by database id.
    const [{ id }] = await ds.query(`SELECT id FROM sales_orders WHERE "orderNumber" = 'SO-A3'`);
    expect(rows.find((r) => r.number === 'SO-A3')!.id).toBe(id);
  });

  it('NCR and CAPA figures come from the quality tables', async () => {
    const r = (await live.build(A, 'quality.ncr-capa'))!.payload;
    expect(r.openNCRs).toBe(1);
    expect(r.closedNCRs).toBe(1);
    expect((r.ncrs as Array<{ number: string; age: number }>)[0]).toMatchObject({
      number: 'NCR-1',
      age: 3,
    });
    const [{ id }] = await ds.query(`SELECT id FROM ncrs WHERE "ncrNumber" = 'NCR-1'`);
    expect((r.ncrs as Array<{ id: string }>)[0].id).toBe(id);
  });

  it('stock KPIs count each item once across its balances', async () => {
    const bal = (item: string, wh: string, qty: number, reorder: number | null) =>
      ds.query(
        `INSERT INTO stock_balances ("itemId", "itemCode", "itemName", "warehouseId", "warehouseName", uom,
           "availableQuantity", "reorderLevel", "belowReorderLevel", "companyId")
         VALUES ($1, $1, $1, $2, $2, 'PCS', $3, $4, $5, $6)`,
        [item, wh, qty, reorder, reorder != null && qty <= reorder, A],
      );
    await bal('SPLIT', 'W1', 0, 5); // empty here, stocked elsewhere: not out of stock
    await bal('SPLIT', 'W2', 40, 5);
    await bal('LOW', 'W1', 2, 5);
    await bal('LOW', 'W2', 0, 5); // one item, low (2 <= 10): not also out of stock
    await bal('NONE', 'W1', 0, null);
    const r = (await live.build(A, 'inventory.stock'))!.payload;
    expect(r).toMatchObject({ totalItems: 3, lowStock: 1, outOfStock: 1 });
  });

  it('OEE comes from the OEE records, not from work-order lateness', async () => {
    await ds.query(
      `INSERT INTO production_oee_records (company_id, record_date, work_center_id, work_center_name,
         planned_production_time, operating_time, net_operating_time, fully_productive_time,
         availability, performance, quality, oee, total_count, good_count, reject_count, recorded_by)
       VALUES ($1, CURRENT_DATE - 1, 'wc1', 'Press', 480, 432, 388.8, 0, 90, 90, 95, 76.95, 100, 95, 5, 'qa')`,
      [A],
    );
    const r = (await live.build(A, 'production.performance'))!.payload;
    expect(r).toMatchObject({ availability: 90, performance: 90, quality: 95 });
    expect(Number(r.oee)).toBeCloseTo(77, 0);
    expect((await live.build(B, 'production.performance'))!.payload).toMatchObject({
      oee: 0,
      availability: 0,
    });
  });

  it('lead analysis breaks leads down by source and status', async () => {
    const lead = (i: number, source: string, status: string, idleDays: number, company = A) =>
      ds.query(
        `INSERT INTO crm_leads ("firstName", "lastName", company, email, status, "leadSource", "companyId", "updatedAt")
         VALUES ('L', $1, 'Co', $2, $3, $4, $5, now() - make_interval(days => $6))`,
        [String(i), `l${i}@x.in`, status, source, company, idleDays],
      );
    await lead(1, 'Web', 'won', 1);
    await lead(2, 'Web', 'lost', 1);
    await lead(3, 'Referral', 'won', 1);
    await lead(4, 'Referral', 'contacted', 6);
    await lead(5, 'Web', 'new', 2);
    await lead(6, 'Web', 'contacted', 6, B);
    const r = (await live.build(A, 'crm.leads'))!.payload as any;
    expect(r.totalLeads).toBe(5);
    expect(r.bySource).toEqual([
      { source: 'Web', count: 3, share: 60, won: 1, conversionRate: 50 },
      { source: 'Referral', count: 2, share: 40, won: 1, conversionRate: 100 },
    ]);
    expect(r.byStatus.map((x: any) => x.status)).toEqual(['new', 'contacted', 'won', 'lost']);
    expect(r.bestSource).toEqual({ source: 'Referral', conversionRate: 100, won: 1 });
    expect(r.slowestStatus).toMatchObject({ status: 'contacted', count: 1 });
    expect(r.slowestStatus.avgIdleDays).toBeCloseTo(6, 0);
  });

  it('a key without a live definition returns null', async () => {
    expect(await live.build(A, 'finance.balance-sheet')).toBeNull();
  });
});
