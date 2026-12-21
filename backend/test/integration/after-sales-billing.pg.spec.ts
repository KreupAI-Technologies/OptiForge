import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ServiceRequestEvent } from '../../src/modules/after-sales-service/entities/service-request-event.entity';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import { SlaPolicy } from '../../src/modules/after-sales-service/entities/sla-policy.entity';
import { WarrantyRecord } from '../../src/modules/after-sales-service/entities/warranty-record.entity';
import { WarrantyClaimRecord } from '../../src/modules/after-sales-service/entities/warranty-claim-record.entity';
import { ServiceContractRecord } from '../../src/modules/after-sales-service/entities/service-contract-record.entity';
import { FieldServiceJobRecord } from '../../src/modules/after-sales-service/entities/field-service-job.entity';
import { Technician } from '../../src/modules/after-sales-service/entities/technician.entity';
import { WarrantiesService } from '../../src/modules/after-sales-service/warranties/warranties.service';
import { ServiceContractsService } from '../../src/modules/after-sales-service/service-contracts/service-contracts.service';
import { FieldServiceService } from '../../src/modules/after-sales-service/field-service/field-service.service';
import { ServiceRequestsService } from '../../src/modules/after-sales-service/service-requests/service-requests.service';
import { ServiceInvoicesTable1797470200000 } from '../../src/database/migrations/1797470200000-ServiceInvoicesTable';
import { LegacyServiceInvoicesActionable1797484000000 } from '../../src/database/migrations/1797484000000-LegacyServiceInvoicesActionable';
import { ServiceInvoiceRecord } from '../../src/modules/after-sales-service/entities/service-invoice-record.entity';
import { ServiceBillingService } from '../../src/modules/after-sales-service/service-billing/service-billing.service';
import {
  Invoice,
  InvoiceLine,
  InvoiceStatus,
} from '../../src/modules/finance/entities/invoice.entity';
import { InvoiceService } from '../../src/modules/finance/services/invoice.service';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';

/**
 * GAP-23 After-sales service billing: completed billable field visits and
 * contract instalments become service invoices, posted to Finance as draft
 * sales invoices through Finance's InvoiceService; payment status is read
 * back; cancelling gives the work back to be billed; another company sees
 * nothing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'after_sales_bill_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'desk', fn);

describePg('After-sales service billing', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ServiceRequestsService;
  let ws: WarrantiesService;
  let cs: ServiceContractsService;
  let fs: FieldServiceService;
  let bill: ServiceBillingService;
  let finance: InvoiceService;
  let customerId: string;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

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
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'A', $2), ($3, 'B', $4)`,
      [A, A, B, B],
    );
    svc = new ServiceRequestsService(
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(ServiceRequestEvent),
      ds.getRepository(SlaPolicy),
      ds.getRepository(CrmCustomer),
    );
    ws = new WarrantiesService(
      ds.getRepository(WarrantyRecord),
      ds.getRepository(WarrantyClaimRecord),
      ds.getRepository(CrmCustomer),
      ds.getRepository(ServiceRequestRecord),
    );
    cs = new ServiceContractsService(
      ds.getRepository(ServiceContractRecord),
      ds.getRepository(CrmCustomer),
    );
    fs = new FieldServiceService(
      ds.getRepository(FieldServiceJobRecord),
      ds.getRepository(Technician),
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(CrmCustomer),
      svc,
      cs,
    );
    finance = new InvoiceService(
      ds.getRepository(Invoice),
      ds.getRepository(InvoiceLine),
      ds,
      {} as any,
    );
    bill = new ServiceBillingService(
      ds.getRepository(ServiceInvoiceRecord),
      ds.getRepository(FieldServiceJobRecord),
      ds.getRepository(ServiceContractRecord),
      ds.getRepository(CrmCustomer),
      finance,
    );
    const c = await desk(() =>
      ds
        .getRepository(CrmCustomer)
        .save(
          ds
            .getRepository(CrmCustomer)
            .create({ customerName: 'Harbour Grill', phone: '98450 00000', location: 'Kochi' }),
        ),
    );
    customerId = c.id;
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const today = () => new Date().toISOString().slice(0, 10);

  const completedJob = async (billable = true) => {
    const tech = await desk(() =>
      fs.createTechnician({ technicianName: `Tech ${Math.random()}`, phone: '9000' }),
    );
    const job = await desk(() =>
      fs.createJob({ customerId, scheduledDate: today(), isBillable: billable }),
    );
    await desk(() => fs.assignEngineer(job.id, { technicianId: tech.id }));
    await desk(() => fs.dispatchJob(job.id));
    await desk(() => fs.startJob(job.id));
    return desk(() =>
      fs.completeJob(job.id, {
        workPerformed: 'Replaced igniter',
        partsUsed: [{ partNumber: 'IG-1', description: 'Igniter', quantity: 2, unitPrice: 250 }],
        laborHours: 2,
        laborRate: 400,
        travelCost: 150,
      }),
    );
  };

  it('bills a field visit and posts it to Finance as a draft invoice', async () => {
    const job = await completedJob();
    expect(job.billingStatus).toBe('to_invoice');
    const pending = await desk(() => bill.pending());
    expect(pending.fieldJobs.map((j) => j.id)).toEqual([job.id]);

    const inv = await desk(() => bill.createFromFieldJob(job.id, { discountPercent: 10 }));
    // 800 labour + 500 parts + 150 travel = 1450; -10% = 1305; +18% GST = 1539.90 -> 1540.
    expect(inv).toMatchObject({
      status: 'draft',
      invoiceType: 'field_service',
      subtotal: '1450.00',
      taxableAmount: '1305.00',
      cgst: '117.45',
      sgst: '117.45',
      grandTotal: '1540.00',
      createdBy: 'desk',
    });
    expect(inv.invoiceNumber).toMatch(/^SVI-\d{4}-00001$/);
    await expect(desk(() => bill.createFromFieldJob(job.id, {}))).rejects.toThrow(
      /already invoiced/,
    );
    expect((await desk(() => bill.pending())).fieldJobs).toHaveLength(0);

    const posted = await desk(() => bill.post(inv.id));
    expect(posted).toMatchObject({ status: 'posted', financeStatus: InvoiceStatus.DRAFT });
    const f = await desk(() => finance.findOne(posted.financeInvoiceId!));
    expect(f).toMatchObject({
      partyId: customerId,
      referenceNumber: inv.invoiceNumber,
      status: InvoiceStatus.DRAFT,
    });
    // Finance carries the round-off and the CGST/SGST split: its receivable is the service invoice's 1540.
    expect(Number(f.totalAmount)).toBe(1540);
    const raw = await ds
      .getRepository(Invoice)
      .findOneOrFail({ where: { id: posted.financeInvoiceId! } });
    expect(raw.taxBreakup.map((t) => [t.taxName, Number(t.taxAmount)])).toEqual([
      ['CGST', 117.45],
      ['SGST', 117.45],
    ]);
    await expect(desk(() => bill.update(inv.id, { taxRate: 5 }))).rejects.toThrow(/Only a draft/);

    // Cancelled while Finance's invoice is still a draft: both cancelled, the visit can be billed again.
    const cancelled = await desk(() => bill.cancel(inv.id, 'Wrong discount'));
    expect(cancelled.status).toBe('cancelled');
    expect((await desk(() => finance.findOne(posted.financeInvoiceId!))).status).toBe(
      InvoiceStatus.CANCELLED,
    );
    expect((await desk(() => bill.pending())).fieldJobs.map((j) => j.id)).toEqual([job.id]);

    const again = await desk(() => bill.createFromFieldJob(job.id, {}));
    // Two posts at once (a double click): one Finance invoice, linked once.
    const both = await Promise.allSettled([
      desk(() => bill.post(again.id)),
      desk(() => bill.post(again.id)),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await ds.getRepository(Invoice).count({ where: { referenceId: again.id } })).toBe(1);
    const p2 = await desk(() => bill.findOne(again.id));
    // Finance takes over: once paid there, sync reads it back.
    await ds.query(
      `UPDATE invoices SET status = $1, "paidAmount" = "totalAmount", "balanceAmount" = 0 WHERE id = $2`,
      [InvoiceStatus.PAID, p2.financeInvoiceId],
    );
    expect(await desk(() => bill.sync())).toEqual({ updated: 1 });
    const paid = await desk(() => bill.findOne(again.id));
    expect(paid).toMatchObject({ status: 'paid', paymentStatus: 'paid', balanceDue: '0.00' });
    await expect(desk(() => bill.cancel(again.id, 'too late'))).rejects.toThrow(
      /cannot be cancelled/,
    );

    // A non-billable visit is refused; a walk-in invoice cannot go to Finance without a CRM customer.
    const free = await completedJob(false);
    await expect(desk(() => bill.createFromFieldJob(free.id, {}))).rejects.toThrow(/not billable/);
    const manual = await desk(() =>
      bill.create({
        customerName: 'Walk-in',
        items: [{ kind: 'parts', description: 'Gasket', quantity: 1, unitPrice: 100 }],
        taxRate: 12,
        supply: 'inter',
      }),
    );
    expect(manual).toMatchObject({ igst: '12.00', grandTotal: '112.00' });
    await expect(desk(() => bill.post(manual.id))).rejects.toThrow(/CRM customer/);

    expect(await as(B, 'other', () => bill.findAll())).toHaveLength(0);
    await expect(as(B, 'other', () => bill.post(manual.id))).rejects.toThrow(/not found/);
  });

  it('bills contract instalments up to the unbilled value', async () => {
    const c = await desk(() =>
      cs.create({
        customerId,
        contractType: 'amc',
        coverageType: 'comprehensive',
        startDate: today(),
        durationMonths: 12,
        contractValue: 12000,
        taxPercent: 18,
        billingFrequency: 'quarterly',
      }),
    );
    await desk(() => cs.activate(c.id));
    const pending = await desk(() => bill.pending());
    expect(pending.contracts.find((x) => x.id === c.id)).toMatchObject({
      nextInstalment: 3540,
      unbilled: 14160,
    });
    const inv = await desk(() => bill.createFromContract(c.id, {}));
    expect(inv).toMatchObject({
      invoiceType: 'contract',
      taxableAmount: '3000.00',
      grandTotal: '3540.00',
    });
    expect((await desk(() => cs.findOne(c.id))).amountBilled).toBe('3540.00');
    await expect(desk(() => bill.createFromContract(c.id, { amount: 20000 }))).rejects.toThrow(
      /unbilled/,
    );
    // Repricing the draft moves what the contract counts as billed with it.
    const zero = await desk(() => bill.update(inv.id, { taxRate: 0 }));
    expect(zero.grandTotal).toBe('3000.00');
    expect((await desk(() => cs.findOne(c.id))).amountBilled).toBe('3000.00');
    await desk(() => bill.cancel(inv.id, 'Billing date moved'));
    expect((await desk(() => cs.findOne(c.id))).amountBilled).toBe('0.00');

    // Posted, then cancelled directly in Finance: sync reads it back and releases the instalment.
    const inv2 = await desk(() => bill.createFromContract(c.id, {}));
    expect((await desk(() => cs.findOne(c.id))).amountBilled).toBe('3540.00');
    const posted2 = await desk(() => bill.post(inv2.id));
    await ds.query(`UPDATE invoices SET status = $1 WHERE id = $2`, [
      InvoiceStatus.CANCELLED,
      posted2.financeInvoiceId,
    ]);
    const synced = await desk(() => bill.sync(inv2.id));
    expect(synced).toMatchObject({ status: 'cancelled', financeStatus: InvoiceStatus.CANCELLED });
    expect((await desk(() => cs.findOne(c.id))).amountBilled).toBe('0.00');
    // A second sync is a no-op: the instalment is not released twice.
    expect(await desk(() => bill.sync())).toEqual({ updated: 0 });
    expect((await desk(() => cs.findOne(c.id))).amountBilled).toBe('0.00');
    const stats = await desk(() => bill.statistics());
    expect(stats.total).toBeGreaterThan(0);
  });

  it('moves stored service invoice documents into the table, lines included, and keeps them actionable', async () => {
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.service-invoices', 'SI-77', $1, $2)`,
      [
        A,
        JSON.stringify({
          invoiceNumber: 'SI-2025-00077',
          customerName: 'Harbour Grill',
          invoiceType: 'amc',
          totalAmount: 1000,
          grandTotal: 1180,
          status: 'sent',
          lineItems: [
            {
              itemType: 'amc_fee',
              description: 'AMC Q1',
              quantity: 1,
              unitPrice: 1000,
              amount: 1000,
            },
          ],
        }),
      ],
    );
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.service-invoices', 'SI-78', $1, $2)`,
      [
        A,
        JSON.stringify({
          invoiceNumber: 'SI-2025-00078',
          customerName: 'Harbour Grill',
          totalAmount: 500,
          grandTotal: 590,
          status: 'overdue',
          lineItems: [{ itemType: 'labor', description: 'Repair', quantity: 2, unitPrice: 250 }],
        }),
      ],
    );
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.service-payments', 'PAY-1', $1, $2)`,
      [A, JSON.stringify({ invoiceId: 'SI-77', amount: 180 })],
    );
    const qr = ds.createQueryRunner();
    await new ServiceInvoicesTable1797470200000().up(qr);
    await new LegacyServiceInvoicesActionable1797484000000().up(qr);
    await qr.release();
    const part = await desk(() => bill.findOne('SI-77'));
    expect(part).toMatchObject({
      invoiceType: 'contract',
      status: 'partially_paid',
      grandTotal: '1180.00',
      amountPaid: '180.00',
      balanceDue: '1000.00',
      paymentStatus: 'partial',
      items: [
        { kind: 'contract', description: 'AMC Q1', quantity: 1, unitPrice: 1000, amount: 1000 },
      ],
    });
    // Part-paid before Finance existed: settled here.
    await expect(desk(() => bill.recordLegacyPayment('SI-77', { amount: 2000 }))).rejects.toThrow(
      /Only 1000.00/,
    );
    expect(
      await desk(() => bill.recordLegacyPayment('SI-77', { amount: 1000, reference: 'NEFT 1' })),
    ).toMatchObject({
      status: 'paid',
      paymentStatus: 'paid',
      balanceDue: '0.00',
    });
    // Unpaid: back to draft, with its lines, ready to post to Finance.
    expect(await desk(() => bill.findOne('SI-78'))).toMatchObject({
      status: 'draft',
      items: [{ kind: 'labor', description: 'Repair', quantity: 2, unitPrice: 250, amount: 500 }],
    });
    // The source documents stay as an archive.
    const [{ n }] = await ds.query(
      `SELECT count(*)::int AS n FROM app_documents WHERE "collection" = 'after-sales.service-invoices'`,
    );
    expect(n).toBe(2);
  });
});
