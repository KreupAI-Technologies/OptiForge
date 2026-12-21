import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import { ProjectAttachment } from '../../src/modules/project/entities/project-attachment.entity';
import { ProjectService } from '../../src/modules/project-management/project.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { BOM, BOMStatus } from '../../src/modules/production/entities/bom.entity';
import {
  WorkOrder,
  WorkOrderStatus,
} from '../../src/modules/production/entities/work-order.entity';
import { WorkOrderItem } from '../../src/modules/production/entities/work-order-item.entity';
import { SalesHandoverListener } from '../../src/modules/production/listeners/sales-handover.listener';
import { WorkOrderService } from '../../src/modules/production/services/work-order.service';
import { Handover } from '../../src/modules/sales/entities/handover.entity';
import { HandoverPackageDocument } from '../../src/modules/sales/entities/handover-package-document.entity';
import { OrderStatus } from '../../src/modules/sales/entities/order.entity';
import { HandoverService } from '../../src/modules/sales/services/handover.service';
import { OrderService } from '../../src/modules/sales/services/order.service';
import { WorkflowEventType } from '../../src/modules/workflow/events/event-types';

/**
 * GAP-23 Production: accepting a sales handover gives production one draft
 * work order per order line, on the item's active BOM, linked to the order,
 * customer and new project; retrying never duplicates them.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'sales_handover_wo_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(company: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: company, userId: username, username, isSystemAdmin: false }, fn);
const sales = <T>(fn: () => Promise<T>) => as(A, 'sales', fn);
const pm = <T>(fn: () => Promise<T>) => as(A, 'pm', fn);

describePg('Sales handover creates production work orders', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let orders: OrderService;
  let handovers: HandoverService;
  let workOrders: WorkOrderService;
  let failNext = false;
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
    for (const c of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        c,
        `Company ${c.slice(-2)}`,
        c,
      ]);
    }

    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const quietBus = {
      emitWorkOrderCreated: () => undefined,
      emitWorkOrderReleased: () => undefined,
    } as any;
    workOrders = new WorkOrderService(
      ds.getRepository(WorkOrder),
      ds.getRepository(WorkOrderItem),
      quietBus,
    );
    const listener = new SalesHandoverListener(workOrders);
    const bus = {
      emit: async (type: string, payload: any) => {
        if (type !== WorkflowEventType.ORDER_HANDOVER_ACCEPTED) return;
        if (failNext) {
          failNext = false;
          // The listener must swallow production failures: simulate one.
          return listener.onHandoverAccepted({ ...payload, items: [] });
        }
        return listener.onHandoverAccepted(payload);
      },
    } as any;
    orders = new OrderService(prisma, bus, undefined, ds);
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
      workOrders,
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

  let n = 0;
  const acceptedHandover = async () => {
    const order = await sales(() =>
      prisma.salesOrder.create({
        data: {
          orderNumber: `SO-W-${++n}`,
          customerId: '11111111-1111-4111-8111-111111111111',
          customerName: 'Harbour Grill',
          status: OrderStatus.APPROVED,
          companyId: A,
          totalAmount: 400000,
          requestedDeliveryDate: new Date('2027-02-15'),
          items: {
            create: [
              {
                lineNumber: 1,
                itemId: 'ITEM-RANGE',
                itemCode: 'RNG-6B',
                itemName: 'Six burner range',
                quantity: 2,
                uom: 'Nos',
                unitPrice: 150000,
                lineTotal: 300000,
                requestedDate: new Date('2027-02-01'),
              },
              {
                lineNumber: 2,
                itemId: 'ITEM-HOOD',
                itemCode: 'HOOD-3M',
                itemName: 'Exhaust hood 3m',
                quantity: 1,
                unitPrice: 100000,
                lineTotal: 100000,
              },
              {
                lineNumber: 3,
                itemCode: 'FREIGHT',
                itemName: 'Freight',
                quantity: 0,
                unitPrice: 0,
                lineTotal: 0,
              },
            ],
          },
        } as any,
      }),
    );
    const ho = await sales(() => handovers.create({ orderId: order.id }));
    for (const d of await sales(() => handovers.documents(ho.id))) {
      await sales(() => handovers.provideDocument(ho.id, d.id, { content: `${d.name} attached` }));
    }
    await sales(() => handovers.submit(ho.id));
    const accepted = await pm(() =>
      handovers.accept(ho.id, { startDate: '2027-01-04', endDate: '2027-03-31' }),
    );
    return { order, accepted };
  };

  it('creates one draft work order per line on the active BOM, linked to the order and project', async () => {
    await sales(() =>
      ds.getRepository(BOM).save([
        {
          bomCode: 'BOM-RNG-1',
          bomName: 'Range v1',
          itemId: 'ITEM-RANGE',
          itemCode: 'RNG-6B',
          itemName: 'Six burner range',
          status: BOMStatus.ACTIVE,
          version: 1,
          isActive: true,
        } as any,
        {
          bomCode: 'BOM-RNG-2',
          bomName: 'Range v2',
          itemId: 'ITEM-RANGE',
          itemCode: 'RNG-6B',
          itemName: 'Six burner range',
          status: BOMStatus.ACTIVE,
          version: 2,
          isActive: true,
        } as any,
        {
          bomCode: 'BOM-RNG-3',
          bomName: 'Range draft',
          itemId: 'ITEM-RANGE',
          itemCode: 'RNG-6B',
          itemName: 'Six burner range',
          status: BOMStatus.DRAFT,
          version: 3,
          isActive: true,
        } as any,
      ]),
    );
    const { order, accepted } = await acceptedHandover();

    const rows = await pm(() =>
      ds
        .getRepository(WorkOrder)
        .find({ where: { salesOrderId: order.id }, order: { itemCode: 'ASC' } }),
    );
    expect(rows).toHaveLength(2); // the zero-quantity freight line is skipped
    const [hood, range] = rows;
    expect(range).toMatchObject({
      companyId: A,
      status: WorkOrderStatus.DRAFT,
      itemId: 'ITEM-RANGE',
      itemName: 'Six burner range',
      uom: 'Nos',
      salesOrderNumber: order.orderNumber,
      customerName: 'Harbour Grill',
      projectId: accepted.projectId,
      projectCode: accepted.projectNumber,
      bomCode: 'BOM-RNG-2',
      bomVersion: 2,
      createdBy: 'pm',
    });
    expect(Number(range.plannedQuantity)).toBe(2);
    expect(Number(range.pendingQuantity)).toBe(2);
    expect(String(range.requiredByDate)).toContain('2027-02-01');
    expect(range.workOrderNumber).toMatch(/^WO-\d{4}-\d{5}$/);
    expect(hood).toMatchObject({ uom: 'PCS', bomId: null });
    expect(String(hood.requiredByDate)).toContain('2027-02-15');

    // Retrying returns the same work orders; nothing is duplicated.
    const again = await pm(() => handovers.workOrdersFor(accepted.id));
    expect(again.created).toBe(false);
    expect(again.workOrders.map((w) => w.id).sort()).toEqual(rows.map((w) => w.id).sort());

    // Another company sees none of them.
    expect(
      await as(B, 'other', () => ds.getRepository(WorkOrder).countBy({ salesOrderId: order.id })),
    ).toBe(0);
  });

  it('a production failure does not undo the handover, and the retry creates the work orders', async () => {
    failNext = true;
    const { order, accepted } = await acceptedHandover();
    expect(accepted.status).toBe('Accepted');
    expect((await orders.findOne(order.id)).status).toBe(OrderStatus.HANDOVER_ACCEPTED);
    expect(await pm(() => ds.getRepository(WorkOrder).countBy({ salesOrderId: order.id }))).toBe(0);

    const retry = await pm(() => handovers.workOrdersFor(accepted.id));
    expect(retry.created).toBe(true);
    expect(retry.workOrders).toHaveLength(2);
    expect(retry.workOrders.every((w: any) => w.salesOrderId === order.id)).toBe(true);
  });

  it('only an accepted handover has work orders', async () => {
    const order = await sales(() =>
      prisma.salesOrder.create({
        data: {
          orderNumber: `SO-W-${++n}`,
          customerId: '1',
          customerName: 'X',
          status: OrderStatus.APPROVED,
          companyId: A,
          totalAmount: 1,
        } as any,
      }),
    );
    const ho = await sales(() => handovers.create({ orderId: order.id }));
    await expect(pm(() => handovers.workOrdersFor(ho.id))).rejects.toThrow(/accepted handover/);
  });

  it('a failure part-way creates nothing, so the retry creates every line', async () => {
    failNext = true;
    const { order, accepted } = await acceptedHandover();
    const insert = jest.spyOn(workOrders as any, 'insertWorkOrder');
    let calls = 0;
    insert.mockImplementation(async (...args: any[]) => {
      if (++calls === 2) throw new Error('second line failed');
      return (WorkOrderService.prototype as any).insertWorkOrder.apply(workOrders, args);
    });
    try {
      await expect(pm(() => handovers.workOrdersFor(accepted.id))).rejects.toThrow(
        /second line failed/,
      );
    } finally {
      insert.mockRestore();
    }
    expect(await pm(() => ds.getRepository(WorkOrder).countBy({ salesOrderId: order.id }))).toBe(0);

    const retry = await pm(() => handovers.workOrdersFor(accepted.id));
    expect(retry.created).toBe(true);
    expect(retry.workOrders).toHaveLength(2);
  });

  it('concurrent generation for the same sales order creates each line once', async () => {
    failNext = true;
    const { order, accepted } = await acceptedHandover();
    const results = await Promise.all(
      [1, 2, 3].map(() => pm(() => handovers.workOrdersFor(accepted.id))),
    );
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect(await pm(() => ds.getRepository(WorkOrder).countBy({ salesOrderId: order.id }))).toBe(2);
    const ids = results.map((r) =>
      r.workOrders
        .map((w) => w.id)
        .sort()
        .join(),
    );
    expect(new Set(ids).size).toBe(1);
  });
});
