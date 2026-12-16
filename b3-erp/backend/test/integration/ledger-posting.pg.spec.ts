import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { BankAccount } from '../../src/modules/finance/entities/bank-account.entity';
import { ChartOfAccounts } from '../../src/modules/finance/entities/chart-of-accounts.entity';
import {
  FinancialPeriod,
  FinancialYear,
  PeriodStatus,
  PeriodType,
} from '../../src/modules/finance/entities/financial-period.entity';
import { GeneralLedger } from '../../src/modules/finance/entities/general-ledger.entity';
import {
  Invoice,
  InvoiceLine,
  InvoiceStatus,
  InvoiceType,
} from '../../src/modules/finance/entities/invoice.entity';
import {
  JournalEntry,
  JournalEntryLine,
} from '../../src/modules/finance/entities/journal-entry.entity';
import {
  Payment,
  PaymentStatus,
  PaymentType,
} from '../../src/modules/finance/entities/payment.entity';
import { LedgerPostingService } from '../../src/modules/finance/posting/ledger-posting.service';
import { PostingAccount } from '../../src/modules/finance/posting/posting-account.entity';
import { PostingAccountsService } from '../../src/modules/finance/posting/posting-accounts.service';
import { PostingKey } from '../../src/modules/finance/posting/posting-keys';
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { JournalEntryService } from '../../src/modules/finance/services/journal-entry.service';
import { PaymentService } from '../../src/modules/finance/services/payment.service';
import { GoodsReceipt } from '../../src/modules/procurement/entities/goods-receipt.entity';
import { GoodsReceiptItem } from '../../src/modules/procurement/entities/goods-receipt-item.entity';
import {
  PurchaseInvoice,
  InvoiceType as PurchaseInvoiceType,
} from '../../src/modules/procurement/entities/purchase-invoice.entity';
import { GoodsReceiptService } from '../../src/modules/procurement/services/goods-receipt.service';
import { PurchaseInvoiceService } from '../../src/modules/procurement/services/purchase-invoice.service';

/**
 * GAP-14 / GAP-12 money paths: documents post balanced journals with the
 * standard perpetual-inventory rules, exactly once, inside the document's own
 * transaction, per company. Set TENANT_TEST_DATABASE_URL to run it.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, isSystemAdmin: false, username: 'tester' }, fn);
const year = new Date().getFullYear();
const day = `${year}-06-15`;

describePg('Ledger posting on a real PostgreSQL', () => {
  jest.setTimeout(120_000);
  let ds: DataSource;
  let accounts: PostingAccountsService;
  let invoices: InvoiceService;
  let payments: PaymentService;
  let receipts: GoodsReceiptService;
  let supplierInvoices: PurchaseInvoiceService;

  /** Balance per account code for one source document (debit positive). */
  const posted = async (companyId: string, sourceId: string) => {
    const rows: Array<{ code: string; net: string }> = await ds.query(
      `SELECT a."accountCode" AS code, SUM(g."debitAmount" - g."creditAmount")::text AS net
         FROM general_ledger g
         JOIN journal_entries j ON j.id::text = g."journalEntryId"::text
         JOIN chart_of_accounts a ON a.id::text = g."accountId"::text
        WHERE j."sourceId" = $1 AND j."companyId"::text = $2 AND g."companyId"::text = $2 AND a."companyId"::text = $2
        GROUP BY a."accountCode"`,
      [sourceId, companyId],
    );
    return Object.fromEntries(rows.map((r) => [r.code, Number(r.net)]));
  };
  const sum = (o: Record<string, number>) =>
    Math.round(Object.values(o).reduce((s, v) => s + v, 0) * 100) / 100;

  const invoice = async (
    companyId: string,
    data: Partial<Invoice>,
    lines: Partial<InvoiceLine>[],
  ) =>
    as(companyId, async () => {
      const saved = await ds.getRepository(Invoice).save({
        invoiceNumber: `T-${Math.random().toString(36).slice(2, 10)}`,
        invoiceDate: day as any,
        dueDate: day as any,
        partyId: 'party-1',
        partyName: 'Acme',
        status: InvoiceStatus.APPROVED,
        currency: 'INR',
        ...data,
      } as Partial<Invoice>);
      await ds.getRepository(InvoiceLine).save(
        lines.map((l, i) => ({
          invoiceId: saved.id,
          lineNumber: i + 1,
          productName: 'Item',
          ...l,
        })),
      );
      return saved;
    });

  beforeAll(async () => {
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url,
      // Invoices relate to projects, which relate to most of the schema.
      entities: [__dirname + '/../../src/**/*.entity.ts'],
      subscribers: [TenantSubscriber],
      synchronize: true,
      dropSchema: true,
      extra: { max: 12 },
    });
    await ds.initialize();
    // Fixtures fill only what posting reads.
    await ds.query(`
      DO $$ DECLARE r record; BEGIN
        FOR r IN SELECT conrelid::regclass AS t, conname FROM pg_constraint
                  WHERE contype = 'f' AND connamespace = 'public'::regnamespace LOOP
          EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.t, r.conname);
        END LOOP;
        FOR r IN SELECT table_name, column_name FROM information_schema.columns
                  WHERE table_schema = 'public' AND is_nullable = 'NO' AND column_default IS NULL
                    AND column_name <> 'id'
                    AND table_name IN ('invoices', 'invoice_lines', 'payments', 'bank_accounts',
                      'goods_receipts', 'goods_receipt_items', 'purchase_invoices', 'chart_of_accounts',
                      'financial_years', 'financial_periods') LOOP
          EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP NOT NULL', r.table_name, r.column_name);
        END LOOP;
      END $$;`);

    accounts = new PostingAccountsService(ds.getRepository(PostingAccount));
    const journals = new JournalEntryService(
      ds.getRepository(JournalEntry),
      ds.getRepository(JournalEntryLine),
      ds.getRepository(GeneralLedger),
      ds,
    );
    const ledger = new LedgerPostingService(accounts, journals);
    invoices = new InvoiceService(
      ds.getRepository(Invoice),
      ds.getRepository(InvoiceLine),
      ds,
      ledger,
    );
    payments = new PaymentService(ds.getRepository(Payment), ds, ledger);
    receipts = new GoodsReceiptService(
      ds.getRepository(GoodsReceipt),
      ds.getRepository(GoodsReceiptItem),
      ds.getRepository(PurchaseInvoice),
      { publish: jest.fn(), emit: jest.fn() } as any,
      ds,
      ledger,
    );
    supplierInvoices = new PurchaseInvoiceService(ds.getRepository(PurchaseInvoice), ds, ledger);

    // An open June period for each company; no chart of accounts: posting adds
    // the standard accounts it needs.
    for (const c of [A, B]) {
      await as(c, async () => {
        const fy = await ds.getRepository(FinancialYear).save({
          yearCode: `FY${year}`,
          yearName: `FY ${year}`,
          startDate: `${year}-01-01` as any,
          endDate: `${year}-12-31` as any,
        });
        await ds.getRepository(FinancialPeriod).save([
          {
            financialYearId: fy.id,
            periodCode: `P06`,
            periodName: `June ${year}`,
            periodType: PeriodType.MONTH,
            periodNumber: 6,
            startDate: `${year}-06-01` as any,
            endDate: `${year}-06-30` as any,
            status: PeriodStatus.OPEN,
          },
          {
            financialYearId: fy.id,
            periodCode: `P05`,
            periodName: `May ${year}`,
            periodType: PeriodType.MONTH,
            periodNumber: 5,
            startDate: `${year}-05-01` as any,
            endDate: `${year}-05-31` as any,
            status: PeriodStatus.CLOSED,
          },
        ]);
      });
    }
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  it('posts a sales invoice: receivable, revenue net of discount, GST by component', async () => {
    const inv = await invoice(
      A,
      {
        invoiceType: InvoiceType.SALES_INVOICE,
        subtotal: 1000,
        taxAmount: 180,
        shippingCharges: 50,
        discountAmount: 30,
        totalAmount: 1200,
        taxBreakup: [
          { taxName: 'CGST 9%', taxRate: 9, taxableAmount: 1000, taxAmount: 90 },
          { taxName: 'SGST 9%', taxRate: 9, taxableAmount: 1000, taxAmount: 90 },
        ],
      },
      [
        { quantity: 2, unitPrice: 300, discountAmount: 0 },
        { quantity: 1, unitPrice: 420, discountAmount: 20 },
      ],
    );
    await as(A, () => invoices.postToGL(inv.id));
    const gl = await posted(A, inv.id);
    expect(gl).toEqual({
      '1110': 1200, // receivable
      '4011': -1050, // 1000 goods + 50 freight
      '4120': 30, // invoice discount
      '2110': -90,
      '2111': -90,
    });
    expect(sum(gl)).toBe(0);
    const after = await as(A, () => ds.getRepository(Invoice).findOneByOrFail({ id: inv.id }));
    expect(after.isPosted).toBe(true);
    expect(after.journalEntryId).toBeTruthy();
    const gls = await ds.query(
      `SELECT DISTINCT "referenceNumber", "referenceType", "transactionType" FROM general_ledger WHERE "referenceId" = $1`,
      [inv.id],
    );
    expect(gls).toEqual([
      { referenceNumber: inv.invoiceNumber, referenceType: 'Invoice', transactionType: 'Invoice' },
    ]);
  });

  it('posts an invoice once, even when two posts race', async () => {
    const inv = await invoice(
      A,
      { invoiceType: InvoiceType.SALES_INVOICE, subtotal: 100, taxAmount: 18, totalAmount: 118 },
      [{ quantity: 1, unitPrice: 100 }],
    );
    const results = await Promise.allSettled([
      as(A, () => invoices.postToGL(inv.id)),
      as(A, () => invoices.postToGL(inv.id)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const journals = await ds.query(
      `SELECT count(*)::int AS n FROM journal_entries WHERE "sourceId" = $1`,
      [inv.id],
    );
    expect(journals[0].n).toBe(1);
    expect(await posted(A, inv.id)).toEqual({ '1110': 118, '4011': -100, '2112': -18 });
  });

  it('refuses drafts, unbalanced totals and closed periods, and leaves nothing behind', async () => {
    const draft = await invoice(
      A,
      {
        invoiceType: InvoiceType.SALES_INVOICE,
        status: InvoiceStatus.DRAFT,
        subtotal: 10,
        totalAmount: 10,
        taxAmount: 0,
      },
      [{ quantity: 1, unitPrice: 10 }],
    );
    await expect(as(A, () => invoices.postToGL(draft.id))).rejects.toThrow(
      'Only an approved invoice',
    );

    const wrong = await invoice(
      A,
      { invoiceType: InvoiceType.SALES_INVOICE, subtotal: 10, totalAmount: 99, taxAmount: 0 },
      [{ quantity: 1, unitPrice: 10 }],
    );
    await expect(as(A, () => invoices.postToGL(wrong.id))).rejects.toThrow('do not add up');

    const may = await invoice(
      A,
      {
        invoiceType: InvoiceType.SALES_INVOICE,
        invoiceDate: `${year}-05-10` as any,
        subtotal: 10,
        totalAmount: 10,
        taxAmount: 0,
      },
      [{ quantity: 1, unitPrice: 10 }],
    );
    await expect(as(A, () => invoices.postToGL(may.id))).rejects.toThrow('closed');
    const left = await ds.query(
      `SELECT count(*)::int AS n FROM journal_entries WHERE "sourceId" = ANY($1)`,
      [[draft.id, wrong.id, may.id]],
    );
    expect(left[0].n).toBe(0);
    const still = await as(A, () => ds.getRepository(Invoice).findOneByOrFail({ id: may.id }));
    expect(still.isPosted).toBe(false);
  });

  it('runs a receipt and its supplier invoice through GRNI, with the price difference as variance', async () => {
    const grn = await as(A, () =>
      ds.getRepository(GoodsReceipt).save({
        grnNumber: 'GRN-T-1',
        grnDate: day as any,
        vendorId: 'v1',
        vendorName: 'Steel Co',
        qualityCheckPassed: true,
        warehouseId: 'WH-MAIN',
      } as Partial<GoodsReceipt>),
    );
    await as(A, () =>
      ds.getRepository(GoodsReceiptItem).save([
        {
          goodsReceiptId: grn.id,
          lineNumber: 1,
          itemCode: 'SS304',
          acceptedQuantity: 10,
          receivedQuantity: 12,
          unitPrice: 50,
        },
        {
          goodsReceiptId: grn.id,
          lineNumber: 2,
          itemCode: 'BOLT',
          acceptedQuantity: 100,
          receivedQuantity: 100,
          unitPrice: 2,
        },
      ] as Partial<GoodsReceiptItem>[]),
    );
    await as(A, () => receipts.postToInventory(grn.id));
    expect(await posted(A, grn.id)).toEqual({ '1210': 700, '2016': -700 });
    // The quantities go to the inventory module's queue, valued at the receipt price.
    const [queued] = await ds.query(
      `SELECT "companyId", document FROM stock_movement_outbox WHERE "sourceId" = $1`,
      [grn.id],
    );
    expect(queued.companyId).toBe(A);
    expect(queued.document).toMatchObject({
      entryType: 'Purchase Receipt',
      referenceType: 'Goods Receipt',
      lines: [
        expect.objectContaining({
          itemCode: 'SS304',
          quantity: 10,
          rate: 50,
          toLocationId: 'WH-MAIN',
        }),
        expect.objectContaining({ itemCode: 'BOLT' }),
      ],
    });
    await expect(as(A, () => receipts.postToInventory(grn.id))).rejects.toThrow('already posted');

    // The supplier bills 720 + 18% GST for what was received at 700.
    const bill = await invoice(
      A,
      {
        invoiceType: InvoiceType.PURCHASE_INVOICE,
        referenceId: grn.id,
        subtotal: 720,
        taxAmount: 129.6,
        totalAmount: 849.6,
        partyType: 'Vendor',
      },
      [{ quantity: 1, unitPrice: 720 }],
    );
    await as(A, () => invoices.postToGL(bill.id));
    expect(await posted(A, bill.id)).toEqual({
      '2016': 700,
      '5040': 20,
      '1340': 129.6,
      '2011': -849.6,
    });

    // GRNI is clear once both are posted.
    const grni = await ds.query(
      `SELECT SUM(g."debitAmount" - g."creditAmount")::numeric AS n FROM general_ledger g
         JOIN chart_of_accounts a ON a.id::text = g."accountId"::text WHERE a."accountCode" = '2016' AND g."companyId"::text = $1`,
      [A],
    );
    expect(Number(grni[0].n)).toBe(0);
  });

  it('posts a procurement supplier invoice against posted receipts, with TDS withheld', async () => {
    const grn = await as(A, () =>
      ds.getRepository(GoodsReceipt).save({
        grnNumber: 'GRN-T-2',
        grnDate: day as any,
        vendorName: 'Steel Co',
        qualityCheckPassed: true,
        warehouseId: 'WH-MAIN',
      } as Partial<GoodsReceipt>),
    );
    await as(A, () =>
      ds.getRepository(GoodsReceiptItem).save({
        goodsReceiptId: grn.id,
        lineNumber: 1,
        acceptedQuantity: 4,
        unitPrice: 250,
      } as Partial<GoodsReceiptItem>),
    );
    await as(A, () => receipts.postToInventory(grn.id));
    const pi = await as(A, () =>
      ds.getRepository(PurchaseInvoice).save({
        internalInvoiceNumber: 'PI-T-1',
        vendorInvoiceNumber: 'S-77',
        invoiceDate: day as any,
        invoiceType: PurchaseInvoiceType.STANDARD,
        vendorId: 'v1',
        vendorName: 'Steel Co',
        goodsReceipts: [
          { grnId: grn.id, grnNumber: 'GRN-T-2', grnDate: new Date(day), amount: 1000 },
        ],
        taxableAmount: 1000,
        cgstAmount: 90,
        sgstAmount: 90,
        tdsAmount: 10,
        totalAmount: 1180,
        isApproved: true,
      } as Partial<PurchaseInvoice>),
    );
    await as(A, () => supplierInvoices.postToAccounting(pi.id));
    expect(await posted(A, pi.id)).toEqual({
      '2016': 1000,
      '1340': 180,
      '2120': -10,
      '2011': -1170,
    });
  });

  it('posts a customer receipt with TDS to the bank account ledger account', async () => {
    const bankGl = await as(A, () => accounts.resolve(ds.manager, PostingKey.BANK));
    const bank = await as(A, () =>
      ds.getRepository(BankAccount).save({ accountName: 'HDFC', glAccountId: bankGl } as any),
    );
    const pay = await as(A, () =>
      ds.getRepository(Payment).save({
        paymentNumber: 'RCT-T-1',
        paymentType: PaymentType.RECEIPT,
        paymentDate: day as any,
        partyId: 'c1',
        partyName: 'Acme',
        amount: 990,
        exchangeRate: 1,
        hasTDS: true,
        tdsAmount: 10,
        bankAccountId: (bank as any).id,
        status: PaymentStatus.APPROVED,
      } as Partial<Payment>),
    );
    await as(A, () => payments.postToGL(pay.id));
    expect(await posted(A, pay.id)).toEqual({ '1021': 990, '1350': 10, '1110': -1000 });
  });

  it('uses the company choice of account, and keeps each company books apart', async () => {
    // Company B points revenue at its export sales account.
    const exportSales = await as(B, async () => {
      await accounts.resolve(ds.manager, PostingKey.SALES_REVENUE); // creates B's standard accounts as needed
      return ds.getRepository(ChartOfAccounts).save({
        accountCode: '4012',
        accountName: 'Export Sales',
        accountType: 'Income',
        accountSubType: 'Operating Income',
        normalBalance: 'Credit',
        level: 2,
        allowPosting: true,
        isActive: true,
      } as any);
    });
    await as(B, () => accounts.set(PostingKey.SALES_REVENUE, exportSales.id));
    const inv = await invoice(
      B,
      { invoiceType: InvoiceType.SALES_INVOICE, subtotal: 500, taxAmount: 0, totalAmount: 500 },
      [{ quantity: 5, unitPrice: 100 }],
    );
    await as(B, () => invoices.postToGL(inv.id));
    expect(await posted(B, inv.id)).toEqual({ '1110': 500, '4012': -500 });

    // Every ledger line and account used is the company's own.
    const mixed = await ds.query(
      `SELECT count(*)::int AS n FROM general_ledger g JOIN chart_of_accounts a ON a.id::text = g."accountId"::text
        WHERE g."companyId"::text IS DISTINCT FROM a."companyId"::text`,
    );
    expect(mixed[0].n).toBe(0);
    // A cannot post B's invoice.
    await expect(as(A, () => invoices.postToGL(inv.id))).rejects.toThrow('not found');
  });

  it('posts a sales credit note as the reverse through sales returns', async () => {
    const cn = await invoice(
      A,
      { invoiceType: InvoiceType.CREDIT_NOTE, subtotal: 200, taxAmount: 36, totalAmount: 236 },
      [{ quantity: 1, unitPrice: 200 }],
    );
    await as(A, () => invoices.postToGL(cn.id));
    expect(await posted(A, cn.id)).toEqual({ '1110': -236, '4110': 200, '2112': 36 });
  });
});
