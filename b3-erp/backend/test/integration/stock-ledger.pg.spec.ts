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
import {
  LedgerOutboxEntry,
  LedgerOutboxStatus,
} from '../../src/modules/finance/posting/ledger-outbox.entity';
import { LedgerOutboxService } from '../../src/modules/finance/posting/ledger-outbox.service';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { StockEntryType } from '../../src/modules/inventory/entities/stock-entry.entity';
import { StockEntryService } from '../../src/modules/inventory/services/stock-entry.service';
import { StockValuationService } from '../../src/modules/inventory/services/stock-valuation.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { StockMovementOutboxService } from '../../src/modules/inventory/outbox/stock-movement-outbox.service';
import { GoodsReceipt } from '../../src/modules/procurement/entities/goods-receipt.entity';
import { GoodsReceiptItem } from '../../src/modules/procurement/entities/goods-receipt-item.entity';
import { PurchaseInvoice } from '../../src/modules/procurement/entities/purchase-invoice.entity';
import { GoodsReceiptService } from '../../src/modules/procurement/services/goods-receipt.service';

/**
 * GAP-14 part 2: stock movements (Prisma) reach the general ledger (TypeORM)
 * through ledger_posting_outbox. Runs the real migrations into a database of
 * its own, so both ORMs see the production schema. Set
 * TENANT_TEST_DATABASE_URL to run it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'stock_ledger_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const WH = 'WH-MAIN';
const WH2 = 'WH-SITE';
const year = new Date().getFullYear();
const day = `${year}-06-15`;
const closedDay = `${year}-05-15`;
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'u1', username: 'u1', isSystemAdmin: false }, fn);

describePg('Stock movements to the general ledger', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let stock: StockEntryService;
  let outbox: LedgerOutboxService;
  let movements: StockMovementOutboxService;
  let receipts: GoodsReceiptService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const move = async (
    companyId: string,
    type: StockEntryType,
    lines: Array<{ item: string; qty: number; rate?: number; from?: string; to?: string }>,
    postingDate = day,
  ) =>
    as(companyId, async () => {
      const e = await stock.create({
        entryType: type,
        postingDate,
        lines: lines.map((l) => ({
          itemId: l.item,
          itemCode: l.item,
          itemName: l.item,
          quantity: l.qty,
          rate: l.rate ?? 0,
          uom: 'pcs',
          fromLocationId: l.from,
          toLocationId: l.to,
        })),
      } as any);
      await stock.submit(e.id);
      return stock.post(e.id);
    });

  const queued = (sourceId: string) =>
    ds
      .query(`SELECT * FROM ledger_posting_outbox WHERE "sourceId" = $1`, [sourceId])
      .then((r) => r[0]);

  /** Net debit per account code of the journal posted for a stock entry. */
  const gl = async (sourceId: string) => {
    const rows: Array<{ code: string; net: string; company: string }> = await ds.query(
      `SELECT a."accountCode" AS code, SUM(g."debitAmount" - g."creditAmount")::text AS net,
              MAX(g."companyId"::text) AS company
         FROM general_ledger g
         JOIN journal_entries j ON j.id::text = g."journalEntryId"::text
         JOIN chart_of_accounts a ON a.id::text = g."accountId"::text
        WHERE j."sourceType" = 'Stock Entry' AND j."sourceId" = $1
        GROUP BY a."accountCode"`,
      [sourceId],
    );
    return Object.fromEntries(rows.map((r) => [r.code, Number(r.net)]));
  };
  const item = () => `ITEM-${++n}`;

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
    stock = new StockEntryService(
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
    outbox = new LedgerOutboxService(
      ds,
      new LedgerPostingService(accounts, journals),
      ds.getRepository(LedgerOutboxEntry),
    );
    movements = new StockMovementOutboxService(prisma, stock);
    receipts = new GoodsReceiptService(
      ds.getRepository(GoodsReceipt),
      ds.getRepository(GoodsReceiptItem),
      ds.getRepository(PurchaseInvoice),
      { emitGoodsReceived: jest.fn() } as any,
      ds,
      new LedgerPostingService(accounts, journals),
    );
    // The test drives the queues itself.
    jest.spyOn(outbox, 'kick').mockImplementation(() => undefined);
    jest.spyOn(movements, 'kick').mockImplementation(() => undefined);

    // June open, May closed, for both companies.
    for (const c of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        c,
        `Company ${c.slice(-2)}`,
        c,
      ]);
      await as(c, async () => {
        const fy = await ds.getRepository(FinancialYear).save({
          yearCode: `FY${year}`,
          yearName: `FY ${year}`,
          startDate: `${year}-01-01` as any,
          endDate: `${year}-12-31` as any,
        } as any);
        await ds.getRepository(FinancialPeriod).save([
          {
            financialYearId: fy.id,
            periodCode: 'P06',
            periodName: `June ${year}`,
            periodType: PeriodType.MONTH,
            periodNumber: 6,
            startDate: `${year}-06-01` as any,
            endDate: `${year}-06-30` as any,
            status: PeriodStatus.OPEN,
          },
          {
            financialYearId: fy.id,
            periodCode: 'P05',
            periodName: `May ${year}`,
            periodType: PeriodType.MONTH,
            periodNumber: 5,
            startDate: `${year}-05-01` as any,
            endDate: `${year}-05-31` as any,
            status: PeriodStatus.CLOSED,
          },
        ] as any);
      });
    }
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('queues the journal with the stock movement and posts it once', async () => {
    const it1 = item();
    const receipt = await move(A, StockEntryType.MATERIAL_RECEIPT, [
      { item: it1, qty: 10, rate: 100, to: WH },
    ]);
    const row = await queued(receipt.id);
    expect(row).toMatchObject({ status: 'PENDING', companyId: A, reference: receipt.entryNumber });

    expect(await outbox.processDue()).toBe(1);
    expect(await queued(receipt.id)).toMatchObject({ status: 'POSTED', attempts: 1 });
    expect(await gl(receipt.id)).toEqual({ '1210': 1000, '5050': -1000 });

    // Handing the same row back (a crash after posting, say) links the journal, no second one.
    await ds.query(`UPDATE ledger_posting_outbox SET status = 'PENDING' WHERE id = $1`, [row.id]);
    await outbox.processDue();
    const journals = await ds.query(`SELECT id FROM journal_entries WHERE "sourceId" = $1`, [
      receipt.id,
    ]);
    expect(journals).toHaveLength(1);
    expect((await queued(receipt.id)).journalEntryId).toBe(journals[0].id);
  });

  it('books each kind of movement against its standard account', async () => {
    const it1 = item();
    await move(A, StockEntryType.OPENING_STOCK, [{ item: it1, qty: 20, rate: 50, to: WH }]);
    const sale = await move(A, StockEntryType.SALES_ISSUE, [{ item: it1, qty: 4, from: WH }]);
    const ret = await move(A, StockEntryType.SALES_RETURN, [
      { item: it1, qty: 1, rate: 50, to: WH },
    ]);
    const wip = await move(A, StockEntryType.PRODUCTION_ISSUE, [{ item: it1, qty: 3, from: WH }]);
    const use = await move(A, StockEntryType.MATERIAL_ISSUE, [{ item: it1, qty: 2, from: WH }]);
    const scrap = await move(A, StockEntryType.SCRAP, [{ item: it1, qty: 1, from: WH }]);
    const back = await move(A, StockEntryType.PURCHASE_RETURN, [{ item: it1, qty: 1, from: WH }]);
    const grn = await move(A, StockEntryType.PURCHASE_RECEIPT, [
      { item: it1, qty: 2, rate: 50, to: WH },
    ]);
    await outbox.processDue();

    expect(await gl(sale.id)).toEqual({ '1210': -200, '5012': 200 });
    expect(await gl(ret.id)).toEqual({ '1210': 50, '5012': -50 });
    expect(await gl(wip.id)).toEqual({ '1210': -150, '1220': 150 });
    expect(await gl(use.id)).toEqual({ '1210': -100, '5240': 100 });
    expect(await gl(scrap.id)).toEqual({ '1210': -50, '5050': 50 });
    expect(await gl(back.id)).toEqual({ '1210': -50, '5020': 50 });
    expect(await gl(grn.id)).toEqual({ '1210': 100, '2016': -100 });
  });

  it('a transfer moves no value and posts nothing', async () => {
    const it1 = item();
    await move(A, StockEntryType.MATERIAL_RECEIPT, [{ item: it1, qty: 5, rate: 10, to: WH }]);
    const transfer = await move(A, StockEntryType.MATERIAL_TRANSFER, [
      { item: it1, qty: 5, from: WH, to: WH2 },
    ]);
    expect(await queued(transfer.id)).toBeUndefined();
  });

  it('keeps retrying a posting the ledger refuses, then posts it after a retry', async () => {
    const it1 = item();
    const late = await move(
      A,
      StockEntryType.MATERIAL_RECEIPT,
      [{ item: it1, qty: 1, rate: 70, to: WH }],
      closedDay,
    );
    // The stock moved even though May is closed in the books.
    expect(late.status).toBe('Posted');
    await outbox.processDue();
    const row = await queued(late.id);
    expect(row).toMatchObject({ status: 'PENDING', attempts: 1 });
    expect(row.lastError).toMatch(/closed/i);
    expect(new Date(row.nextAttemptAt).getTime()).toBeGreaterThan(Date.now());
    expect(await outbox.processDue()).toBe(0); // not due yet

    // Finance reopens May and retries it.
    await as(A, () =>
      ds
        .getRepository(FinancialPeriod)
        .update({ periodCode: 'P05' }, { status: PeriodStatus.OPEN }),
    );
    await as(A, () => outbox.retry(row.id));
    await outbox.processDue();
    expect(await queued(late.id)).toMatchObject({ status: 'POSTED' });
    expect(await gl(late.id)).toEqual({ '1210': 70, '5050': -70 });
  });

  it('parks a posting as FAILED after the retry limit', async () => {
    const it1 = item();
    const e = await move(
      A,
      StockEntryType.MATERIAL_RECEIPT,
      [{ item: it1, qty: 1, rate: 5, to: WH }],
      `${year + 3}-01-10`,
    );
    for (let i = 0; i < 8; i++) {
      await ds.query(
        `UPDATE ledger_posting_outbox SET "nextAttemptAt" = now() WHERE "sourceId" = $1`,
        [e.id],
      );
      await outbox.processDue();
    }
    const row = await queued(e.id);
    expect(row).toMatchObject({ status: 'FAILED', attempts: 8 });
    expect(row.lastError).toMatch(/No accounting period/);
    expect((await as(A, () => outbox.list('FAILED'))).map((r) => r.id)).toContain(row.id);
  });

  it("posts each company's movements in its own books and lists only its own queue", async () => {
    const it1 = item();
    const a = await move(A, StockEntryType.MATERIAL_RECEIPT, [
      { item: it1, qty: 2, rate: 10, to: WH },
    ]);
    const b = await move(B, StockEntryType.MATERIAL_RECEIPT, [
      { item: it1, qty: 3, rate: 10, to: WH },
    ]);
    await outbox.processDue();
    const company = async (id: string) =>
      (
        await ds.query(
          `SELECT DISTINCT g."companyId"::text AS c FROM general_ledger g
             JOIN journal_entries j ON j.id::text = g."journalEntryId"::text WHERE j."sourceId" = $1`,
          [id],
        )
      ).map((r: any) => r.c);
    expect(await company(a.id)).toEqual([A]);
    expect(await company(b.id)).toEqual([B]);
    const bList = await as(B, () => outbox.list());
    expect(bList.map((r) => r.sourceId)).toEqual([b.id]);
  });

  it('two workers draining the queue together post every movement once', async () => {
    const it1 = item();
    const ids: string[] = [];
    for (let i = 0; i < 6; i++) {
      ids.push(
        (await move(A, StockEntryType.MATERIAL_RECEIPT, [{ item: it1, qty: 1, rate: 1, to: WH }]))
          .id,
      );
    }
    const [x, y] = await Promise.all([outbox.processDue(), outbox.processDue()]);
    expect(x + y).toBe(6);
    const rows = await ds.query(
      `SELECT "sourceId", count(*)::int AS n FROM journal_entries WHERE "sourceId" = ANY($1) GROUP BY 1`,
      [ids],
    );
    expect(rows).toHaveLength(6);
    expect(rows.every((r: any) => r.n === 1)).toBe(true);
  });

  it('a goods receipt adds its accepted quantities to stock once, with one journal', async () => {
    const it1 = item();
    const grn = await as(A, async () => {
      const g = await ds.getRepository(GoodsReceipt).save({
        grnNumber: `GRN-${it1}`,
        grnDate: day as any,
        receiptDateTime: new Date(day),
        vendorId: 'v1',
        vendorName: 'Steel Co',
        vendorCode: 'V1',
        warehouseName: 'Main',
        receivedBy: 'u1',
        receivedByName: 'Store keeper',
        qualityCheckPassed: true,
        warehouseId: WH,
      } as any);
      await ds.getRepository(GoodsReceiptItem).save([
        {
          goodsReceiptId: g.id,
          lineNumber: 1,
          itemId: it1,
          itemCode: it1,
          itemName: 'Steel sheet',
          uom: 'kg',
          receivedQuantity: 12,
          acceptedQuantity: 10,
          unitPrice: 40,
          lineTotal: 480,
          totalAmount: 480,
        },
      ] as any);
      return g;
    });
    await as(A, () => receipts.postToInventory(grn.id));
    expect(await gl(grn.id)).toEqual({}); // keyed by stock entry; the receipt's own journal:
    const [journal] = await ds.query(
      `SELECT count(*)::int AS n FROM journal_entries WHERE "sourceType" = 'Goods Receipt' AND "sourceId" = $1`,
      [grn.id],
    );
    expect(journal.n).toBe(1);

    expect(await movements.processDue()).toBe(1);
    const [row] = await ds.query(`SELECT * FROM stock_movement_outbox WHERE "sourceId" = $1`, [
      grn.id,
    ]);
    expect(row).toMatchObject({ status: 'POSTED', companyId: A });
    const balance = await as(A, () =>
      prisma.stockBalance.findFirst({ where: { itemId: it1, warehouseId: WH } }),
    );
    expect(Number(balance!.availableQuantity)).toBe(10);
    expect(Number(balance!.valuationRate)).toBe(40);

    // The stock entry queued no second journal: the receipt already carries the value.
    expect(await queued(row.stockEntryId)).toBeUndefined();

    // Replaying the row reuses the entry: stock stays at 10.
    await ds.query(`UPDATE stock_movement_outbox SET status = 'PENDING' WHERE id = $1`, [row.id]);
    await movements.processDue();
    const again = await as(A, () =>
      prisma.stockBalance.findFirst({ where: { itemId: it1, warehouseId: WH } }),
    );
    expect(Number(again!.availableQuantity)).toBe(10);
    const entries = await ds.query(
      `SELECT count(*)::int AS n FROM stock_entries WHERE "referenceId" = $1`,
      [grn.id],
    );
    expect(entries[0].n).toBe(1);
  });

  it('a movement inventory refuses is retried, then lands after the cause is fixed', async () => {
    const it1 = item();
    // An issue for stock that isn't there yet, queued the way another module would.
    const [row] = await ds.query(
      `INSERT INTO stock_movement_outbox ("companyId", "sourceType", "sourceId", reference, document)
       VALUES ($1, 'Test', $2, 'T-1', $3) RETURNING id`,
      [
        A,
        it1,
        JSON.stringify({
          entryType: 'Material Issue',
          postingDate: day,
          referenceType: 'Test',
          referenceId: it1,
          referenceNumber: 'T-1',
          lines: [
            {
              itemId: it1,
              itemCode: it1,
              itemName: it1,
              quantity: 2,
              uom: 'pcs',
              rate: 0,
              fromLocationId: WH,
            },
          ],
        }),
      ],
    );
    await movements.processDue();
    let [state] = await ds.query(`SELECT * FROM stock_movement_outbox WHERE id = $1`, [row.id]);
    expect(state).toMatchObject({ status: 'PENDING', attempts: 1 });
    expect(state.lastError).toMatch(/Insufficient stock/);
    // Nothing half-done: no stock entry was left behind.
    expect(
      (
        await ds.query(`SELECT count(*)::int AS n FROM stock_entries WHERE "referenceId" = $1`, [
          it1,
        ])
      )[0].n,
    ).toBe(0);

    await move(A, StockEntryType.MATERIAL_RECEIPT, [{ item: it1, qty: 5, rate: 10, to: WH }]);
    await as(A, () => movements.retry(row.id));
    await movements.processDue();
    [state] = await ds.query(`SELECT * FROM stock_movement_outbox WHERE id = $1`, [row.id]);
    expect(state.status).toBe('POSTED');
    expect((await as(A, () => movements.list('POSTED'))).map((r) => r.id)).toContain(row.id);
    expect((await as(B, () => movements.list())).map((r) => r.id)).not.toContain(row.id);
  });
});
