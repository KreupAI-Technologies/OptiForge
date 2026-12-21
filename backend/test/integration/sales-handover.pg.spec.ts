import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import { ProjectAttachment } from '../../src/modules/project/entities/project-attachment.entity';
import { ProjectService } from '../../src/modules/project-management/project.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { Handover } from '../../src/modules/sales/entities/handover.entity';
import { HandoverPackageDocument } from '../../src/modules/sales/entities/handover-package-document.entity';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import {
  HandoverService,
  STANDARD_PACKAGE,
} from '../../src/modules/sales/services/handover.service';
import { OrderService } from '../../src/modules/sales/services/order.service';

/**
 * GAP-23 Sales: an approved order is handed over to the project team with its
 * document package: submit (order handover pending), reject and resubmit, and
 * acceptance by another user creates the project and moves the order on.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'sales_handover_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const sales = <T>(fn: () => Promise<T>) => as('sales', fn);
const pm = <T>(fn: () => Promise<T>) => as('pm', fn);

describePg('Sales-to-project handover', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let orders: OrderService;
  let handovers: HandoverService;
  let n = 0;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const approvedOrder = (status: OrderStatus = OrderStatus.APPROVED) =>
    sales(() =>
      prisma.salesOrder.create({
        data: {
          orderNumber: `SO-H-${++n}`,
          customerId: '11111111-1111-4111-8111-111111111111',
          customerName: 'Harbour Grill',
          status,
          companyId: A,
          totalAmount: 250000,
          shippingAddress: { city: 'Kochi', state: 'Kerala' },
        } as any,
      }),
    );

  const uploadAll = (id: string) =>
    sales(async () => {
      for (const d of await handovers.documents(id)) {
        await handovers.provideDocument(id, d.id, { content: `${d.name} attached` });
      }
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
    orders = new OrderService(prisma, { emit: async () => undefined } as any, undefined, ds);
    const projects = new ProjectService(
      ds.getRepository(Project),
      ds.getRepository(ProjectAttachment),
      {} as any,
      { projectPrefix: async () => 'PRJ' } as any,
    );
    handovers = new HandoverService(
      ds.getRepository(Handover),
      ds.getRepository(HandoverPackageDocument),
      orders,
      projects,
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

  it('submit, reject, resubmit and accept into a project', async () => {
    const order = await approvedOrder();
    expect((await sales(() => handovers.eligibleOrders())).map((o) => o.id)).toContain(order.id);

    const ho = await sales(() => handovers.create({ orderId: order.id, projectManager: 'Deepak' }));
    expect(ho).toMatchObject({
      status: 'Pending',
      orderNumber: order.orderNumber,
      customer: 'Harbour Grill',
      requiredDocuments: STANDARD_PACKAGE.length,
      documentsAttached: 0,
      completionPercentage: 0,
      createdBy: 'sales',
    });
    expect(ho.handoverNumber).toMatch(/^HO-\d{4}-0001$/);
    expect((await sales(() => handovers.eligibleOrders())).map((o) => o.id)).not.toContain(
      order.id,
    );
    await expect(sales(() => handovers.create({ orderId: order.id }))).rejects.toThrow(
      /already has a handover/,
    );

    // Missing required documents block submission.
    await expect(sales(() => handovers.submit(ho.id))).rejects.toThrow(
      /Attach the required documents/,
    );
    const extra = await sales(() =>
      handovers.addDocument(ho.id, { name: 'Site photos', required: false }),
    );
    await uploadAll(ho.id);
    await sales(() => handovers.clearDocument(ho.id, extra.id)); // optional and now missing again
    const before = await sales(() => handovers.findOne(ho.id));
    expect(before).toMatchObject({
      completionPercentage: 100,
      documentsAttached: STANDARD_PACKAGE.length,
    });

    const submitted = await sales(() => handovers.submit(ho.id));
    expect(submitted).toMatchObject({ status: 'Submitted', submittedBy: 'sales' });
    expect((await orders.findOne(order.id)).status).toBe(OrderStatus.HANDOVER_PENDING);
    await expect(sales(() => handovers.addDocument(ho.id, { name: 'Late doc' }))).rejects.toThrow(
      /before it is submitted/,
    );

    await expect(pm(() => handovers.reject(ho.id, ' '))).rejects.toThrow(
      /what the package is missing/,
    );
    const rejected = await pm(() =>
      handovers.reject(ho.id, 'Drawings are not the approved revision'),
    );
    expect(rejected).toMatchObject({
      status: 'Rejected',
      rejectedBy: 'pm',
      rejectionReason: 'Drawings are not the approved revision',
    });
    expect((await orders.findOne(order.id)).status).toBe(OrderStatus.APPROVED);

    const docs = await sales(() => handovers.documents(ho.id));
    const drawings = docs.find((d) => /drawings/i.test(d.name))!;
    await sales(() => handovers.provideDocument(ho.id, drawings.id, { content: 'Rev C drawings' }));
    await sales(() => handovers.submit(ho.id));

    // The submitter cannot accept their own handover.
    await expect(
      sales(() => handovers.accept(ho.id, { startDate: '2027-01-04', endDate: '2027-03-31' })),
    ).rejects.toThrow(/you raised/);
    await expect(
      pm(() => handovers.accept(ho.id, { startDate: '2027-03-31', endDate: '2027-01-04' })),
    ).rejects.toThrow(/cannot end before/);

    const accepted = await pm(() =>
      handovers.accept(ho.id, {
        startDate: '2027-01-04',
        endDate: '2027-03-31',
        projectManager: 'Ravi',
      }),
    );
    expect(accepted).toMatchObject({
      status: 'Accepted',
      approvedBy: 'pm',
      projectManager: 'Ravi',
    });
    expect(accepted.projectId).toBeTruthy();
    const project = await pm(() =>
      ds.getRepository(Project).findOneByOrFail({ id: accepted.projectId }),
    );
    expect(project).toMatchObject({
      projectCode: accepted.projectNumber,
      clientName: 'Harbour Grill',
      salesOrderId: order.orderNumber,
      location: 'Kochi, Kerala',
      handoverStatus: 'approved',
      projectManagerId: 'Ravi',
    });
    expect(Number(project.budgetAllocated)).toBe(250000);
    expect((await orders.findOne(order.id)).status).toBe(OrderStatus.HANDOVER_ACCEPTED);

    // Accepting twice is refused; the package is frozen.
    await expect(
      pm(() => handovers.accept(ho.id, { startDate: '2027-01-04', endDate: '2027-03-31' })),
    ).rejects.toThrow(/Only a submitted handover/);
    await expect(sales(() => handovers.remove(ho.id))).rejects.toThrow(/not been submitted/);
  });

  it('only approved orders can be handed over, and a pending handover can be deleted', async () => {
    const draft = await approvedOrder(OrderStatus.DRAFT);
    await expect(sales(() => handovers.create({ orderId: draft.id }))).rejects.toThrow(
      /Only an approved order/,
    );

    const order = await approvedOrder();
    const ho = await sales(() => handovers.create({ orderId: order.id }));
    expect(
      (await sales(() => handovers.findAll({ status: 'Pending,Submitted' }))).map((h) => h.id),
    ).toContain(ho.id);
    await sales(() => handovers.remove(ho.id));
    expect(
      await sales(() => ds.getRepository(HandoverPackageDocument).countBy({ handoverId: ho.id })),
    ).toBe(0);
    expect((await sales(() => handovers.eligibleOrders())).map((o) => o.id)).toContain(order.id);
  });
});
