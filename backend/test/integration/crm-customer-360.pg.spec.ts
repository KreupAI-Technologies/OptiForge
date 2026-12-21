import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import {
  Invoice,
  InvoiceStatus,
  InvoiceType,
} from '../../src/modules/finance/entities/invoice.entity';
import { ActivityRecord } from '../../src/modules/crm/entities/activity-record.entity';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';
import { InformationRequest } from '../../src/modules/crm/entities/information-request.entity';
import { Lead } from '../../src/modules/crm/entities/lead.entity';
import { Customer360Service } from '../../src/modules/crm/services/customer-360.service';
import { InformationRequestService } from '../../src/modules/crm/services/information-request.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * GAP-23 CRM: information requests move through their workflow and the
 * answer lands on the customer's timeline; Customer 360 pulls the customer's
 * contacts, pipeline, orders, invoices, service and requests together, and
 * sees nothing of another company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'crm_customer_360_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const rep = <T>(fn: () => Promise<T>) => as(A, 'rep', fn);

describePg('CRM Customer 360 and information requests', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let requests: InformationRequestService;
  let c360: Customer360Service;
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
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2), ($3, 'Company B', $4)`,
      [A, A, B, B],
    );

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    requests = new InformationRequestService(
      ds.getRepository(InformationRequest),
      ds.getRepository(CrmCustomer),
      ds.getRepository(Lead),
      prisma,
    );
    c360 = new Customer360Service(
      prisma,
      ds.getRepository(CrmCustomer),
      ds.getRepository(Invoice),
      ds.getRepository(InformationRequest),
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(ActivityRecord),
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

  const customer = (companyId: string, code: string, name: string) =>
    as(companyId, 'rep', () =>
      prisma.customer.create({
        data: { customerCode: code, customerName: name, companyId } as any,
      }),
    );

  it('runs an information request through its workflow and logs the answer', async () => {
    const cust = await customer(A, 'C-IR', 'Harbour Grill');
    await expect(rep(() => requests.create({ subject: 'Spec sheet' }))).rejects.toThrow(
      /customer or the lead/,
    );

    const ir = await rep(() =>
      requests.create({
        subject: 'Burner spec sheet',
        customerId: cust.id,
        priority: 'high',
        contactName: 'Anu',
      }),
    );
    expect(ir).toMatchObject({
      status: 'new',
      customerName: 'Harbour Grill',
      createdBy: 'rep',
      isOverdue: false,
    });
    expect(ir.requestNumber).toMatch(/^IR-\d{4}-0001$/);
    expect(ir.dueDate).toBeTruthy();

    await expect(rep(() => requests.close(ir.id))).rejects.toThrow(/Cannot close/);
    const started = await rep(() => requests.start(ir.id));
    expect(started).toMatchObject({ status: 'in_progress', assignedTo: 'rep' });
    await expect(rep(() => requests.awaitCustomer(ir.id, ' '))).rejects.toThrow(/clarify/);
    expect((await rep(() => requests.awaitCustomer(ir.id, 'Which model?'))).status).toBe(
      'awaiting_customer',
    );
    const answered = await rep(() =>
      requests.respond(ir.id, 'Spec sheet for model KB-200 attached'),
    );
    expect(answered).toMatchObject({ status: 'responded', respondedBy: 'rep' });
    await expect(rep(() => requests.remove(ir.id))).rejects.toThrow(/Only new requests/);

    const logged = await rep(() =>
      prisma.crmInteraction.findMany({ where: { customerId: cust.id } }),
    );
    expect(logged).toHaveLength(1);
    expect(logged[0].subject).toContain(ir.requestNumber);

    const reopened = await rep(() => requests.reopen(ir.id, 'Needs the gas variant too'));
    expect(reopened.status).toBe('in_progress');
    await rep(() => requests.respond(ir.id, 'Gas variant sheet attached'));
    const closed = await rep(() => requests.close(ir.id));
    expect(closed.status).toBe('closed');
    expect(closed.history.map((h) => h.action)).toEqual([
      'created',
      'started',
      'awaiting_customer',
      'responded',
      'reopened',
      'responded',
      'closed',
    ]);
    await expect(rep(() => requests.cancel(ir.id, 'dup'))).rejects.toThrow(/Cannot cancel/);

    const other = await rep(() => requests.create({ subject: 'Price list', customerId: cust.id }));
    expect((await rep(() => requests.cancel(other.id, 'Raised twice'))).status).toBe('cancelled');
    const stats = await rep(() => requests.stats());
    expect(stats).toMatchObject({ total: 2, open: 0 });

    // Another company sees none of it.
    expect(await as(B, 'other', () => requests.findAll())).toHaveLength(0);
  });

  it('builds the unified customer view from every module', async () => {
    const cust = await customer(A, 'C-360', 'Spice Route Hotels');
    await rep(async () => {
      await prisma.crmContact.create({
        data: {
          firstName: 'Meera',
          lastName: 'Nair',
          customerId: cust.id,
          companyId: A,
          email: 'meera@x.in',
        } as any,
      });
      await prisma.crmOpportunity.create({
        data: {
          opportunityNumber: 'OPP-1',
          name: 'Kitchen fit-out',
          customerId: cust.id,
          stage: 'proposal',
          probability: 50,
          amount: 400000,
          companyId: A,
        } as any,
      });
      await prisma.salesOrder.create({
        data: {
          orderNumber: 'SO-360-1',
          customerId: cust.id,
          customerName: cust.customerName,
          status: 'approved',
          totalAmount: 250000,
          companyId: A,
        } as any,
      });
      await prisma.salesOrder.create({
        data: {
          orderNumber: 'SO-360-2',
          customerId: cust.id,
          customerName: cust.customerName,
          status: 'cancelled',
          totalAmount: 99999,
          companyId: A,
        } as any,
      });
      await prisma.supportTicket.create({
        data: {
          ticketCode: 'T-1',
          ticketNumber: 'TKT-1',
          channel: 'email',
          customerId: cust.id,
          customerName: cust.customerName,
          subject: 'Burner not igniting',
          description: 'x',
          priority: 'high',
          ticketType: 'incident',
          status: 'open',
          companyId: A,
        } as any,
      });
      await prisma.crmInteraction.create({
        data: {
          type: 'call',
          subject: 'Intro call',
          customerId: cust.id,
          companyId: A,
          tags: [],
        } as any,
      });
      await ds.getRepository(Invoice).save(
        ds.getRepository(Invoice).create({
          invoiceNumber: 'INV-360-1',
          invoiceType: InvoiceType.SALES_INVOICE,
          invoiceDate: new Date('2026-01-10'),
          dueDate: new Date('2026-02-10'),
          partyId: cust.id,
          partyName: cust.customerName,
          partyType: 'Customer',
          totalAmount: 118000,
          balanceAmount: 50000,
          status: InvoiceStatus.PARTIALLY_PAID,
        } as any),
      );
      await ds.getRepository(ServiceRequestRecord).save(
        ds.getRepository(ServiceRequestRecord).create({
          requestCode: 'SR-2026-T1',
          requestNumber: 'SR-2026-T1',
          requestType: 'repair',
          customerId: cust.id,
          customerName: cust.customerName,
          problemReported: 'Annual service',
          issueDescription: 'Annual service',
          priority: 'medium',
          status: 'open',
        }),
      );
      await requests.create({ subject: 'Warranty terms', customerId: cust.id });
      await ds.getRepository(ActivityRecord).save([
        // On an opportunity of the customer, linked through customerId.
        ds.getRepository(ActivityRecord).create({
          type: 'meeting',
          subject: 'Site survey',
          relatedType: 'opportunity',
          relatedId: 'x',
          customerId: cust.id,
          assignedTo: 'rep',
        }),
        // Logged on the customer itself.
        ds.getRepository(ActivityRecord).create({
          type: 'call',
          subject: 'Follow-up call',
          relatedType: 'customer',
          relatedId: cust.id,
        }),
        // Another customer's: not on this timeline.
        ds.getRepository(ActivityRecord).create({
          type: 'call',
          subject: 'Unrelated',
          relatedType: 'customer',
          relatedId: 'someone-else',
        }),
      ]);
    });

    const view = await rep(() => c360.build(cust.id));
    expect(view.customer).toMatchObject({ name: 'Spice Route Hotels', customerCode: 'C-360' });
    expect(view.contacts.map((c) => c.name)).toEqual(['Meera Nair']);
    expect(view.metrics).toMatchObject({
      lifetimeValue: 250000,
      ordersCount: 1,
      outstandingBalance: 50000,
      overdueAmount: 50000,
      overdueInvoices: 1,
      openOpportunities: 1,
      pipelineValue: 400000,
      weightedPipeline: 200000,
      openTickets: 1,
      openServiceRequests: 1,
      openInformationRequests: 1,
    });
    expect(view.metrics.healthScore).toBeLessThan(100);
    expect(view.metrics.healthFactors.join(' ')).toMatch(/Overdue invoices/);
    expect(view.orders.map((o) => o.number).sort()).toEqual(['SO-360-1', 'SO-360-2']);
    expect(view.invoices[0]).toMatchObject({ number: 'INV-360-1', overdue: true });
    expect(view.serviceRequests.map((r) => r.number)).toEqual(['SR-2026-T1']);
    const kinds = new Set(view.timeline.map((t) => t.kind));
    expect(
      view.timeline
        .filter((t) => t.kind === 'activity')
        .map((t) => t.title)
        .sort(),
    ).toEqual(['Follow-up call', 'Site survey']);
    for (const k of [
      'activity',
      'interaction',
      'opportunity',
      'order',
      'invoice',
      'ticket',
      'service_request',
      'information_request',
    ]) {
      expect(kinds).toContain(k);
    }

    // The customer belongs to company A only.
    await expect(as(B, 'other', () => c360.build(cust.id))).rejects.toThrow(/not found/);
  });
});
