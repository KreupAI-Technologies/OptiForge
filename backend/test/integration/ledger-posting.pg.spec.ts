import 'reflect-metadata';
import { Vendor } from '../../src/modules/core/entities/vendor.entity';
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
import { FinanceDashboardService } from '../../src/modules/finance/services/finance-dashboard.service';
import { PartyStatementService } from '../../src/modules/finance/services/party-statement.service';
import {
  GoodsReceipt,
  GRNStatus,
} from '../../src/modules/procurement/entities/goods-receipt.entity';
import { PurchaseOrder } from '../../src/modules/procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../src/modules/procurement/entities/purchase-order-item.entity';
import { GoodsReceiptItem } from '../../src/modules/procurement/entities/goods-receipt-item.entity';
import {
  PurchaseInvoice,
  PurchaseInvoiceStatus,
  MatchingStatus,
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
/** The supplier on the orders and supplier invoices below. */
const V1 = '00000000-0000-4000-8000-0000000000f1';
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
                      'financial_years', 'financial_periods', 'purchase_orders', 'purchase_order_items') LOOP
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
    payments = new PaymentService(ds.getRepository(Payment), ds, ledger, accounts);
    receipts = new GoodsReceiptService(
      ds.getRepository(GoodsReceipt),
      ds.getRepository(GoodsReceiptItem),
      ds.getRepository(PurchaseInvoice),
      { publish: jest.fn(), emit: jest.fn() } as any,
      ds,
      ledger,
    );
    supplierInvoices = new PurchaseInvoiceService(ds.getRepository(PurchaseInvoice), ds, ledger);

    await as(A, () =>
      ds.getRepository(Vendor).save({ id: V1, vendorCode: 'V-1', vendorName: 'Steel Co' }),
    );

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
        vendorId: V1,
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
        vendorId: V1,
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

  describe('payments settle invoices (GAP-23)', () => {
    // Bounces and refunds are dated today: open the current month too.
    beforeAll(async () => {
      const now = new Date();
      const m = now.getMonth() + 1;
      if (m === 6) return;
      const pad = (n: number) => String(n).padStart(2, '0');
      const last = new Date(now.getFullYear(), m, 0).getDate();
      await as(A, async () => {
        const fy = await ds.getRepository(FinancialYear).findOneByOrFail({ yearCode: `FY${year}` });
        await ds.getRepository(FinancialPeriod).save({
          financialYearId: fy.id,
          periodCode: `P${pad(m)}`,
          periodName: `Current ${year}`,
          periodType: PeriodType.MONTH,
          periodNumber: m,
          startDate: `${year}-${pad(m)}-01` as any,
          endDate: `${year}-${pad(m)}-${pad(last)}` as any,
          status: PeriodStatus.OPEN,
        });
      });
    });

    const receipt = (
      amount: number,
      allocations: Array<{ id: string; amount: number }>,
      extra = {},
    ) =>
      as(A, () =>
        ds.getRepository(Payment).save({
          paymentNumber: `RCT-${Math.random().toString(36).slice(2, 8)}`,
          paymentType: PaymentType.RECEIPT,
          paymentDate: day as any,
          partyId: 'party-1',
          partyName: 'Acme',
          amount,
          exchangeRate: 1,
          status: PaymentStatus.APPROVED,
          invoiceAllocations: allocations.map((a) => ({
            invoiceId: a.id,
            invoiceNumber: '',
            invoiceAmount: 0,
            allocatedAmount: a.amount,
          })),
          ...extra,
        } as Partial<Payment>),
      );
    const state = (id: string) =>
      as(A, async () => {
        const i = await ds.getRepository(Invoice).findOneByOrFail({ id });
        return { paid: Number(i.paidAmount), balance: Number(i.balanceAmount), status: i.status };
      });
    const postedInvoice = async (total: number) => {
      const inv = await invoice(
        A,
        {
          invoiceType: InvoiceType.SALES_INVOICE,
          subtotal: total,
          totalAmount: total,
          paidAmount: 0,
          balanceAmount: total,
        },
        [{ quantity: 1, unitPrice: total, discountAmount: 0 }],
      );
      await as(A, () => invoices.postToGL(inv.id));
      return inv;
    };

    it('a posted receipt reduces the invoice balance, and a bounce re-opens it', async () => {
      const inv = await postedInvoice(1000);
      const r1 = await receipt(600, [{ id: inv.id, amount: 600 }]);
      await as(A, () => payments.postToGL(r1.id));
      expect(await state(inv.id)).toEqual({
        paid: 600,
        balance: 400,
        status: InvoiceStatus.PARTIALLY_PAID,
      });

      const r2 = await receipt(400, [{ id: inv.id, amount: 400 }]);
      await as(A, () => payments.postToGL(r2.id));
      expect(await state(inv.id)).toEqual({ paid: 1000, balance: 0, status: InvoiceStatus.PAID });

      const listed = await as(A, () => invoices.payments(inv.id));
      expect(listed.map((p) => [p.paymentNumber, p.allocatedAmount])).toEqual([
        [r1.paymentNumber, 600],
        [r2.paymentNumber, 400],
      ]);

      await as(A, () => payments.markBounced(r1.id, 'Insufficient funds'));
      expect(await state(inv.id)).toEqual({
        paid: 400,
        balance: 600,
        status: InvoiceStatus.PARTIALLY_PAID,
      });
      expect(sum(await posted(A, r1.id))).toBe(0);
      expect(await posted(A, r1.id)).toEqual({ '1021': 0, '1110': 0 });
    });

    it('refuses over-allocation and leaves the receipt unposted', async () => {
      const inv = await postedInvoice(500);
      const r = await receipt(800, [{ id: inv.id, amount: 800 }]);
      await expect(as(A, () => payments.postToGL(r.id))).rejects.toThrow(/exceeds the balance/);
      expect(await state(inv.id)).toEqual({
        paid: 0,
        balance: 500,
        status: InvoiceStatus.APPROVED,
      });
      expect(await posted(A, r.id)).toEqual({});
      const again = await as(A, () => ds.getRepository(Payment).findOneByOrFail({ id: r.id }));
      expect(again.isPosted).toBe(false);
    });

    it('refuses allocations to another party, an unposted invoice, or more than the receipt', async () => {
      const posted1 = await postedInvoice(300);
      const other = await receipt(100, [{ id: posted1.id, amount: 100 }], { partyId: 'party-2' });
      await expect(as(A, () => payments.postToGL(other.id))).rejects.toThrow(/another party/);

      const draft = await invoice(A, { invoiceType: InvoiceType.SALES_INVOICE, totalAmount: 100 }, [
        { quantity: 1, unitPrice: 100 },
      ]);
      const toDraft = await receipt(100, [{ id: draft.id, amount: 100 }]);
      await expect(as(A, () => payments.postToGL(toDraft.id))).rejects.toThrow(/must be posted/);

      const tooMuch = await receipt(100, [{ id: posted1.id, amount: 150 }]);
      await expect(as(A, () => payments.postToGL(tooMuch.id))).rejects.toThrow(
        /exceed the amount settled/,
      );
    });

    it('a posted receipt cannot be cancelled; a full refund reverses it', async () => {
      const inv = await postedInvoice(200);
      const r = await receipt(200, [{ id: inv.id, amount: 200 }]);
      await as(A, () => payments.postToGL(r.id));
      await expect(as(A, () => payments.cancel(r.id))).rejects.toThrow(/cannot be cancelled/);
      await as(A, () => payments.refund(r.id, { reason: 'Duplicate' }));
      expect((await state(inv.id)).paid).toBe(0);
      expect(sum(await posted(A, r.id))).toBe(0);
    });

    it('a partial refund of on-account money posts receivable against bank', async () => {
      const r = await receipt(500, []);
      await as(A, () => payments.postToGL(r.id));
      await as(A, () => payments.refund(r.id, { amount: 200 }));
      expect(await posted(A, r.id)).toEqual({ '1021': 300, '1110': -300 });
    });
  });

  describe('invoice actions (GAP-23)', () => {
    const draft = () =>
      as(A, () =>
        invoices.create({
          invoiceType: InvoiceType.SALES_INVOICE,
          invoiceDate: day,
          dueDate: day,
          partyId: 'party-9',
          partyName: 'Zenith',
          partyType: 'Customer',
          lines: [
            {
              lineNumber: 1,
              productName: 'Hob',
              quantity: 2,
              unit: 'Nos',
              unitPrice: 100,
              taxRate: 18,
              taxAmount: 36,
            } as any,
          ],
        } as any),
      );

    it('edits a draft: lines replaced and totals recomputed; a posted one is locked', async () => {
      const inv = await draft();
      expect(Number(inv.totalAmount)).toBe(236);
      const edited = await as(A, () =>
        invoices.update(inv.id, {
          notes: 'Revised',
          totalAmount: 1, // ignored: totals come from the lines
          lines: [
            {
              lineNumber: 1,
              productName: 'Hob',
              quantity: 3,
              unit: 'Nos',
              unitPrice: 100,
              taxAmount: 54,
            } as any,
            {
              lineNumber: 2,
              productName: 'Hood',
              quantity: 1,
              unit: 'Nos',
              unitPrice: 50,
              taxAmount: 9,
            } as any,
          ],
        } as any),
      );
      expect(Number(edited.totalAmount)).toBe(413);
      expect(Number(edited.balanceAmount)).toBe(413);
      expect(edited.lines).toHaveLength(2);
      expect(edited.notes).toBe('Revised');
      await as(A, () => invoices.submit(inv.id));
      await expect(as(A, () => invoices.update(inv.id, { notes: 'x' } as any))).rejects.toThrow(
        /Only a draft/,
      );
    });

    it('voids a posted unpaid invoice with a posted credit note; nothing is owed and the ledger nets out', async () => {
      const inv = await draft();
      await as(A, () => invoices.submit(inv.id));
      await as(A, () => invoices.approve(inv.id));
      await as(A, () => invoices.postToGL(inv.id));
      const voided = await as(A, () => invoices.void(inv.id, 'Raised twice'));
      expect(voided.status).toBe(InvoiceStatus.VOID);
      expect(Number(voided.balanceAmount)).toBe(0);
      const [note] = await as(A, () =>
        ds.getRepository(Invoice).find({ where: { referenceId: inv.id } }),
      );
      expect(note.invoiceType).toBe(InvoiceType.CREDIT_NOTE);
      expect(note.isPosted).toBe(true);
      const both = { ...(await posted(A, inv.id)) };
      for (const [k, v] of Object.entries(await posted(A, note.id))) both[k] = (both[k] ?? 0) + v;
      for (const k of Object.keys(both)) if (Math.abs(both[k]) < 0.005) delete both[k];
      // Receivable and GST cleared; revenue offset through sales returns.
      expect(both).toEqual({ '4011': -200, '4110': 200 });
      await expect(as(A, () => invoices.void(inv.id, 'again'))).rejects.toThrow(/Cannot void/);
    });

    it('voiding an unposted invoice cancels it', async () => {
      const inv = await draft();
      const v = await as(A, () => invoices.void(inv.id, 'Wrong customer'));
      expect(v.status).toBe(InvoiceStatus.CANCELLED);
      expect(v.notes).toContain('Wrong customer');
    });

    it('sends only a posted invoice, one email per recipient, and marks it Sent', async () => {
      const created: any[] = [];
      const withMail = new InvoiceService(
        ds.getRepository(Invoice),
        ds.getRepository(InvoiceLine),
        ds,
        (invoices as any).ledger,
        { create: async (r: any) => (created.push(r), r) } as any,
      );
      const inv = await draft();
      await expect(as(A, () => withMail.send(inv.id, { to: ['a@x.com'] }))).rejects.toThrow(
        /posted/,
      );
      await as(A, () => invoices.submit(inv.id));
      await as(A, () => invoices.approve(inv.id));
      await as(A, () => invoices.postToGL(inv.id));
      const sent = await as(A, () => withMail.send(inv.id, { to: ['a@x.com', 'b@y.com'] }));
      expect(sent.status).toBe(InvoiceStatus.SENT);
      expect(created.map((c) => c.recipientEmail)).toEqual(['a@x.com', 'b@y.com']);
      expect(created[0]).toMatchObject({
        targetType: 'invoice',
        targetId: inv.id,
        channel: 'email',
      });
      await expect(as(A, () => withMail.send(inv.id, { to: ['nope'] }))).rejects.toThrow(
        /Not an email/,
      );
    });

    it('states a customer account from the ledger: opening, invoices, receipts, running balance', async () => {
      const inv = await invoice(
        A,
        {
          invoiceType: InvoiceType.SALES_INVOICE,
          partyId: 'stmt-1',
          partyName: 'Statement Co',
          subtotal: 1000,
          totalAmount: 1000,
          paidAmount: 0,
          balanceAmount: 1000,
        },
        [{ quantity: 1, unitPrice: 1000, discountAmount: 0 }],
      );
      await as(A, () => invoices.postToGL(inv.id));
      const r = await as(A, () =>
        ds.getRepository(Payment).save({
          paymentNumber: 'RCT-STMT-1',
          paymentType: PaymentType.RECEIPT,
          paymentDate: day as any,
          partyId: 'stmt-1',
          partyName: 'Statement Co',
          amount: 600,
          exchangeRate: 1,
          status: PaymentStatus.APPROVED,
          invoiceAllocations: [
            {
              invoiceId: inv.id,
              invoiceNumber: inv.invoiceNumber,
              invoiceAmount: 1000,
              allocatedAmount: 600,
            },
          ],
        } as Partial<Payment>),
      );
      await as(A, () => payments.postToGL(r.id));
      const sent: any[] = [];
      const statements = new PartyStatementService(ds, accounts, {
        create: async (x: any) => (sent.push(x), x),
      } as any);
      const june = await as(A, () =>
        statements.statement('stmt-1', { from: `${year}-06-01`, to: `${year}-06-30` }),
      );
      expect(june.openingBalance).toBe(0);
      expect(june.lines.map((l) => [l.reference, l.debit, l.credit, l.balance])).toEqual([
        [inv.invoiceNumber, 1000, 0, 1000],
        ['RCT-STMT-1', 0, 600, 400],
      ]);
      expect(june.closingBalance).toBe(400);
      const later = await as(A, () =>
        statements.statement('stmt-1', { from: `${year}-06-16`, to: `${year}-06-30` }),
      );
      expect([later.openingBalance, later.lines.length, later.closingBalance]).toEqual([
        400, 0, 400,
      ]);
      // Another company sees nothing of it.
      const other = await as(B, () =>
        statements.statement('stmt-1', { from: `${year}-06-01`, to: `${year}-06-30` }),
      );
      expect(other.lines).toEqual([]);
      await as(A, () =>
        statements.send('stmt-1', {
          to: ['ap@statement.co'],
          from: `${year}-06-01`,
          toDate: `${year}-06-30`,
        }),
      );
      expect(sent[0]).toMatchObject({
        targetType: 'receivable',
        targetId: 'stmt-1',
        recipientEmail: 'ap@statement.co',
      });
      expect(sent[0].message).toContain('Closing balance: 400.00');
    });

    it('ages what is owed on posted invoices by days past due, per party', async () => {
      const mk = async (party: string, due: string, total: number) => {
        const inv = await invoice(
          A,
          {
            invoiceType: InvoiceType.SALES_INVOICE,
            partyId: party,
            partyName: party,
            dueDate: due as any,
            subtotal: total,
            totalAmount: total,
            paidAmount: 0,
            balanceAmount: total,
          },
          [{ quantity: 1, unitPrice: total, discountAmount: 0 }],
        );
        await as(A, () => invoices.postToGL(inv.id));
      };
      await mk('age-1', `${year}-06-10`, 100); // 20 days late on 30 June
      await mk('age-1', `${year}-07-15`, 50); // not yet due
      await mk('age-2', `${year}-03-01`, 70); // 121 days
      const r = await as(A, () =>
        invoices.getAgingReport(InvoiceType.SALES_INVOICE, `${year}-06-30`),
      );
      const mine = r.byParty.filter((p) => p.partyId.startsWith('age-'));
      expect(mine).toEqual([
        expect.objectContaining({
          partyId: 'age-1',
          current: 50,
          days1to30: 100,
          total: 150,
          invoices: 2,
        }),
        expect.objectContaining({ partyId: 'age-2', over90: 70, total: 70, invoices: 1 }),
      ]);
      expect(r.totalOverdue).toBe(round(r.totalOutstanding - r.buckets[0].amount));
    });
  });

  describe('finance dashboard (GAP-23)', () => {
    it('reads revenue, cash, receivables, trends and cash flow from the ledger, per company', async () => {
      const dash = new FinanceDashboardService(ds, invoices);
      const june = { from: `${year}-06-01`, to: `${year}-06-30` };
      const beforeB = await as(B, () => dash.stats(june));
      const beforeA = await as(A, () => dash.stats(june));

      const inv = await invoice(
        B,
        {
          invoiceType: InvoiceType.SALES_INVOICE,
          partyId: 'dash-1',
          partyName: 'Dash Co',
          invoiceDate: `${year}-06-10` as any,
          dueDate: `${year}-06-10` as any,
          subtotal: 1000,
          totalAmount: 1000,
          paidAmount: 0,
          balanceAmount: 1000,
        },
        [{ quantity: 1, unitPrice: 1000, discountAmount: 0 }],
      );
      await as(B, () => invoices.postToGL(inv.id));
      const r = await as(B, () =>
        ds.getRepository(Payment).save({
          paymentNumber: 'RCT-DASH-1',
          paymentType: PaymentType.RECEIPT,
          paymentDate: `${year}-06-20` as any,
          partyId: 'dash-1',
          partyName: 'Dash Co',
          amount: 600,
          exchangeRate: 1,
          status: PaymentStatus.APPROVED,
          invoiceAllocations: [
            {
              invoiceId: inv.id,
              invoiceNumber: inv.invoiceNumber,
              invoiceAmount: 1000,
              allocatedAmount: 600,
            },
          ],
        } as Partial<Payment>),
      );
      await as(B, () => payments.postToGL(r.id));

      const after = await as(B, () => dash.stats(june));
      const d = (a: number | null, b: number | null) => round(Number(a ?? 0) - Number(b ?? 0));
      expect(d(after.overview.totalRevenue, beforeB.overview.totalRevenue)).toBe(1000);
      expect(d(after.overview.netProfit, beforeB.overview.netProfit)).toBe(1000);
      expect(d(after.cashPosition.totalCash, beforeB.cashPosition.totalCash)).toBe(600);
      expect(d(after.accountsReceivable.total, beforeB.accountsReceivable.total)).toBe(400);
      expect(d(after.accountsReceivable.overdue, beforeB.accountsReceivable.overdue)).toBe(400);
      const lastTrend = (s: typeof after) => s.kpiTrends[s.kpiTrends.length - 1];
      expect(lastTrend(after).month).toMatch(/^Jun /);
      expect(d(lastTrend(after).revenue, lastTrend(beforeB).revenue)).toBe(1000);
      expect(d(lastTrend(after).cashFlow, lastTrend(beforeB).cashFlow)).toBe(600);
      const junFlow = (s: typeof after) => s.cashFlowData.find((m) => m.month.startsWith('Jun'));
      expect(d(junFlow(after)?.operating ?? 0, junFlow(beforeB)?.operating ?? 0)).toBe(600);
      expect(after.revenueByCategory.length).toBeGreaterThan(0);
      expect(after.alerts.map((a) => a.id)).toContain('ar-overdue');
      expect(after.recentJournals.map((j) => j.reference)).toEqual(
        expect.arrayContaining(['RCT-DASH-1', inv.invoiceNumber]),
      );

      // Company A's dashboard does not move.
      const afterA = await as(A, () => dash.stats(june));
      expect(afterA.overview.totalRevenue).toBe(beforeA.overview.totalRevenue);
      expect(afterA.cashPosition.totalCash).toBe(beforeA.cashPosition.totalCash);

      // June is still open after it ended.
      const july = await as(B, () => dash.stats({ from: `${year}-07-01`, to: `${year}-07-15` }));
      expect(july.alerts.find((a) => a.id === 'periods-open')?.message).toContain(`June ${year}`);
      await expect(
        as(B, () => dash.stats({ from: `${year}-07-15`, to: `${year}-07-01` })),
      ).rejects.toThrow('from <= to');
    });
  });

  describe('supplier invoice matching and approval (GAP-23)', () => {
    const by = <T>(username: string, fn: () => Promise<T>) =>
      TenantContext.run({ companyId: A, isSystemAdmin: false, username, userId: username }, fn);
    let po: PurchaseOrder;
    let line: PurchaseOrderItem;
    let service: PurchaseOrderItem;

    beforeAll(async () => {
      po = await as(A, () =>
        ds
          .getRepository(PurchaseOrder)
          .save({ poNumber: 'PO-M-1', vendorName: 'Steel Co' } as Partial<PurchaseOrder>),
      );
      [line, service] = await as(A, () =>
        ds.getRepository(PurchaseOrderItem).save([
          {
            purchaseOrderId: po.id,
            lineNumber: 1,
            itemId: 'i-ss',
            itemCode: 'SS304',
            orderedQuantity: 10,
            unitPrice: 50,
            netUnitPrice: 50,
          },
          {
            purchaseOrderId: po.id,
            lineNumber: 2,
            itemId: 'i-svc',
            itemCode: 'INSTALL',
            orderedQuantity: 1,
            unitPrice: 1000,
            netUnitPrice: 1000,
          },
        ] as Partial<PurchaseOrderItem>[]),
      );
      const grn = await as(A, () =>
        ds.getRepository(GoodsReceipt).save({
          grnNumber: 'GRN-M-1',
          grnDate: day as any,
          purchaseOrderId: po.id,
          status: GRNStatus.ACCEPTED,
        } as Partial<GoodsReceipt>),
      );
      await as(A, () =>
        ds.getRepository(GoodsReceiptItem).save({
          goodsReceiptId: grn.id,
          lineNumber: 1,
          purchaseOrderItemId: line.id,
          itemId: 'i-ss',
          itemCode: 'SS304',
          receivedQuantity: 10,
          acceptedQuantity: 8,
          unitPrice: 50,
        } as Partial<GoodsReceiptItem>),
      );
    });

    const bill = (
      items: Array<{ code: string; id: string; qty: number; price: number }>,
      withPo = true,
    ) =>
      by('clerk', () =>
        supplierInvoices.create({
          vendorInvoiceNumber: `S-${Math.random().toString(36).slice(2, 7)}`,
          invoiceDate: day,
          dueDate: day,
          invoiceType: PurchaseInvoiceType.STANDARD,
          ...(withPo ? { purchaseOrderId: po.id, purchaseOrderNumber: po.poNumber } : {}),
          vendorId: V1,
          vendorName: 'Steel Co',
          items: items.map((i, n) => ({
            lineNumber: n + 1,
            itemId: i.id,
            itemCode: i.code,
            invoicedQuantity: i.qty,
            unitPrice: i.price,
            netUnitPrice: i.price,
            lineTotal: i.qty * i.price,
            taxAmount: 0,
          })),
        } as any),
      );

    it('matches 3-way against accepted receipts, 2-way for unreceived service lines, within price tolerance', async () => {
      const inv = await bill([
        { code: 'SS304', id: 'i-ss', qty: 8, price: 51 }, // 2% over the order price: within tolerance
        { code: 'INSTALL', id: 'i-svc', qty: 1, price: 1000 },
      ]);
      await expect(by('boss', () => supplierInvoices.approve(inv.id, {}))).rejects.toThrow(
        'Submit the invoice',
      );
      const r = await by('clerk', () => supplierInvoices.submit(inv.id));
      expect(r.invoice).toMatchObject({
        status: PurchaseInvoiceStatus.MATCHED,
        matchingStatus: MatchingStatus.THREE_WAY_MATCHED,
      });
      expect(
        r.invoice.matchingDetails.map((d: any) => [d.itemCode, d.grnQuantity, d.status]),
      ).toEqual([
        ['SS304', 8, 'Matched'],
        ['INSTALL', 0, 'Matched'],
      ]);
      const ok = await by('boss', () => supplierInvoices.approve(inv.id, {}));
      expect(ok).toMatchObject({
        status: PurchaseInvoiceStatus.APPROVED,
        isApproved: true,
        approvedBy: 'boss',
        createdBy: 'clerk',
      });
      await expect(by('boss', () => supplierInvoices.remove(inv.id))).rejects.toThrow(
        'Only a draft',
      );
      await expect(by('clerk', () => supplierInvoices.update(inv.id, {} as any))).rejects.toThrow(
        'cannot be edited',
      );
    });

    it('stops billing beyond what was accepted less already invoiced, or above the price tolerance', async () => {
      const inv = await bill([{ code: 'SS304', id: 'i-ss', qty: 3, price: 55 }]);
      const r = await by('clerk', () => supplierInvoices.submit(inv.id));
      expect(r.invoice).toMatchObject({
        status: PurchaseInvoiceStatus.MISMATCH,
        matchingStatus: MatchingStatus.TOLERANCE_EXCEEDED,
      });
      expect(r.invoice.matchingExceptions.map((e: any) => e.type)).toEqual(['QUANTITY', 'PRICE']);
      expect(r.invoice.matchingExceptions[0].description).toContain('already invoiced 8');
      await expect(by('boss', () => supplierInvoices.approve(inv.id, {}))).rejects.toThrow(
        'give a reason',
      );
      await expect(by('boss', () => supplierInvoices.reject(inv.id, ' '))).rejects.toThrow(
        'reason',
      );
      const rej = await by('boss', () =>
        supplierInvoices.reject(inv.id, 'Nothing left to bill on PO-M-1'),
      );
      expect(rej).toMatchObject({
        status: PurchaseInvoiceStatus.REJECTED,
        rejectionReason: 'Nothing left to bill on PO-M-1',
      });
      // Corrected and resubmitted, it can still be approved with a documented override.
      const fixed = await by('clerk', () =>
        supplierInvoices.update(inv.id, {
          items: [
            {
              lineNumber: 1,
              itemId: 'i-ss',
              itemCode: 'SS304',
              invoicedQuantity: 1,
              unitPrice: 50,
              netUnitPrice: 50,
              lineTotal: 50,
              taxAmount: 0,
            },
          ],
        } as any),
      );
      expect([fixed.status, Number(fixed.totalAmount)]).toEqual([PurchaseInvoiceStatus.DRAFT, 50]);
      const again = await by('clerk', () => supplierInvoices.submit(inv.id));
      expect(again.invoice.matchingStatus).toBe(MatchingStatus.QUANTITY_MISMATCH);
      const over = await by('boss', () =>
        supplierInvoices.approve(inv.id, { notes: 'Two more sheets arrive tomorrow' }),
      );
      expect(over).toMatchObject({
        status: PurchaseInvoiceStatus.APPROVED,
        approvalNotes: 'Two more sheets arrive tomorrow',
      });
    });

    it('sends an invoice without an order to verification, and flags lines that are not on the order', async () => {
      const free = await bill([{ code: 'MISC', id: 'i-misc', qty: 1, price: 300 }], false);
      const r = await by('clerk', () => supplierInvoices.submit(free.id));
      expect(r.invoice).toMatchObject({
        status: PurchaseInvoiceStatus.UNDER_VERIFICATION,
        matchingStatus: MatchingStatus.NOT_MATCHED,
      });
      const stray = await bill([{ code: 'PAINT', id: 'i-paint', qty: 1, price: 10 }]);
      const s2 = await by('clerk', () => supplierInvoices.submit(stray.id));
      expect(s2.invoice.matchingExceptions[0]).toMatchObject({ type: 'NOT_ON_ORDER' });
      const pending = await as(A, () => supplierInvoices.getPendingInvoices());
      expect(pending.map((p) => p.id)).toEqual(expect.arrayContaining([free.id, stray.id]));
      expect(service.id).toBeTruthy();
    });

    it('computes line amounts on the server and fills order line details (invoice entry, GAP-23)', async () => {
      const header = {
        vendorInvoiceNumber: 'S-CALC-1',
        invoiceDate: day,
        dueDate: day,
        invoiceType: PurchaseInvoiceType.STANDARD,
        purchaseOrderId: po.id,
        purchaseOrderNumber: po.poNumber,
        vendorId: V1,
        vendorName: 'Steel Co',
      };
      const inv = await by('clerk', () =>
        supplierInvoices.create({
          ...header,
          // `quantity` is the older alias; the total sent by the client is ignored.
          items: [
            {
              poItemId: service.id,
              quantity: 1,
              unitPrice: 1000,
              discountPercentage: 10,
              taxRate: 18,
              totalAmount: 1,
            },
          ],
        }),
      );
      expect([
        Number(inv.subtotal),
        Number(inv.totalTaxAmount),
        Number(inv.totalAmount),
        Number(inv.balanceAmount),
      ]).toEqual([900, 162, 1062, 1062]);
      expect(inv.items?.[0]).toMatchObject({
        itemCode: 'INSTALL',
        itemId: 'i-svc',
        invoicedQuantity: 1,
        netUnitPrice: 900,
        lineTotal: 900,
        totalAmount: 1062,
      });
      await expect(
        by('clerk', () =>
          supplierInvoices.create({
            ...header,
            items: [{ poItemId: line.id + 'x', quantity: 1, unitPrice: 1 }],
          }),
        ),
      ).rejects.toThrow('not a line of the purchase order');
      await expect(
        by('clerk', () =>
          supplierInvoices.create({
            ...header,
            items: [{ poItemId: line.id, quantity: 0, unitPrice: 1 }],
          }),
        ),
      ).rejects.toThrow('greater than zero');
      await by('clerk', () => supplierInvoices.remove(inv.id));
    });

    it('a supplier payment settles a posted procurement invoice, shows in payables ageing, and a bounce re-opens it', async () => {
      const inv = await bill([{ code: 'AUDIT', id: 'i-audit', qty: 1, price: 1000 }], false);
      await by('clerk', () => supplierInvoices.submit(inv.id));
      await by('boss', () => supplierInvoices.approve(inv.id, { notes: 'Annual audit fee' }));
      const pay = () =>
        as(A, () =>
          ds.getRepository(Payment).save({
            paymentNumber: `PAY-${Math.random().toString(36).slice(2, 8)}`,
            paymentType: PaymentType.PAYMENT,
            paymentDate: day as any,
            partyId: V1,
            partyName: 'Steel Co',
            amount: 400,
            exchangeRate: 1,
            status: PaymentStatus.APPROVED,
            invoiceAllocations: [
              {
                invoiceId: inv.id,
                invoiceNumber: inv.internalInvoiceNumber,
                invoiceAmount: 1000,
                allocatedAmount: 400,
              },
            ],
          } as Partial<Payment>),
        );
      const early = await pay();
      await expect(as(A, () => payments.postToGL(early.id))).rejects.toThrow(
        'must be posted before it is settled',
      );
      await as(A, () => supplierInvoices.postToAccounting(inv.id));
      await as(A, () => payments.postToGL(early.id));
      const state = () =>
        as(A, () => ds.getRepository(PurchaseInvoice).findOneByOrFail({ id: inv.id }));
      let b = await state();
      expect([b.status, Number(b.paidAmount), Number(b.balanceAmount)]).toEqual([
        PurchaseInvoiceStatus.PARTIALLY_PAID,
        400,
        600,
      ]);
      const items = await as(A, () => payments.openItems(V1, 'Vendor'));
      expect(items.find((i) => i.id === inv.id)).toMatchObject({
        source: 'Supplier Invoice',
        balanceAmount: 600,
        paidAmount: 400,
      });
      expect(
        (await as(B, () => payments.openItems(V1, 'Vendor'))).find((i) => i.id === inv.id),
      ).toBeUndefined();
      const ageing = await as(A, () =>
        invoices.getAgingReport(InvoiceType.PURCHASE_INVOICE, `${year}-12-31`),
      );
      expect(ageing.byParty.find((p) => p.partyId === V1)?.total).toBeGreaterThanOrEqual(600);
      await as(A, () => payments.markBounced(early.id, 'Stopped'));
      b = await state();
      expect([Number(b.paidAmount), Number(b.balanceAmount)]).toEqual([0, 1000]);
      expect(b.status).not.toBe(PurchaseInvoiceStatus.PARTIALLY_PAID);
    });
  });
});
const round = (n: number) => Math.round(n * 100) / 100;
