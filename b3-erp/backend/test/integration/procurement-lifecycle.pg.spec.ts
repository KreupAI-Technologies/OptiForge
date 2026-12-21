import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ProcurementBudget } from '../../src/modules/procurement/entities/procurement-budget.entity';
import { PurchaseOrder } from '../../src/modules/procurement/entities/purchase-order.entity';
import { PurchaseOrderItem } from '../../src/modules/procurement/entities/purchase-order-item.entity';
import {
  PRPriority,
  PRType,
  PurchaseRequisition,
} from '../../src/modules/procurement/entities/purchase-requisition.entity';
import { PurchaseOrderService } from '../../src/modules/procurement/services/purchase-order.service';
import { PurchaseRequisitionService } from '../../src/modules/procurement/services/purchase-requisition.service';

/**
 * GAP-23 Procurement: requisition -> approval -> purchase order -> approve
 * (budget check and commitment) -> send -> close / cancel (budget release).
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'procurement_lifecycle_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const requester = <T>(fn: () => Promise<T>) => as('requester', fn);
const manager = <T>(fn: () => Promise<T>) => as('manager', fn);
const buyer = <T>(fn: () => Promise<T>) => as('buyer', fn);

describePg('Procurement lifecycle', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prs: PurchaseRequisitionService;
  let pos: PurchaseOrderService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  const newPr = (department = 'Production', qty = 10, price = 100) =>
    requester(() =>
      prs.create({
        prDate: '2026-12-01',
        requiredByDate: '2026-12-20',
        priority: PRPriority.HIGH,
        prType: PRType.STANDARD,
        department,
        purpose: 'Steel sheet for hoods',
        items: [
          {
            lineNumber: 1,
            itemId: 'ITEM-SS',
            itemCode: 'SS-304',
            itemName: 'SS 304 sheet',
            description: '1.2 mm',
            uom: 'Nos',
            quantity: qty,
            estimatedUnitPrice: price,
            estimatedTotal: qty * price,
            requiredDate: '2026-12-20',
          },
        ],
      }),
    );

  const budgetRow = () =>
    as('admin', () =>
      ds.getRepository(ProcurementBudget).findOneOrFail({ where: { name: 'Production' } }),
    );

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
    for (const [id, name] of [
      [A, 'Company A'],
      [B, 'Company B'],
    ]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        name,
        id,
      ]);
    }
    prs = new PurchaseRequisitionService(ds.getRepository(PurchaseRequisition));
    pos = new PurchaseOrderService(
      ds.getRepository(PurchaseOrder),
      ds.getRepository(PurchaseOrderItem),
    );
    await as('admin', () =>
      ds.getRepository(ProcurementBudget).save(
        ds.getRepository(ProcurementBudget).create({
          companyId: A,
          fiscalYear: String(new Date().getFullYear()),
          name: 'Production',
          budgetType: 'department',
          budget: 2000,
        }),
      ),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs a requisition through approval into a PO, commits and spends budget', async () => {
    const pr = await newPr();
    expect(pr).toMatchObject({ status: 'Draft', requesterId: 'requester', totalAmount: '1000.00' });

    // Approval needs a submitted PR, and not by the person who raised it.
    await expect(manager(() => prs.approve(pr.id))).rejects.toThrow(/Only submitted/);
    await requester(() => prs.submit(pr.id));
    await expect(requester(() => prs.approve(pr.id))).rejects.toThrow(
      /cannot approve a record that you raised/,
    );

    // Sent back for information, then resubmitted and approved.
    await manager(() => prs.requestInfo(pr.id, { message: 'Which thickness?' }));
    await expect(manager(() => prs.approve(pr.id))).rejects.toThrow(/Information was requested/);
    await requester(() => prs.update(pr.id, { notes: '1.2 mm confirmed' }));
    await requester(() => prs.submit(pr.id));
    const approved = await manager(() => prs.approve(pr.id, { notes: 'ok' }));
    expect(approved).toMatchObject({ status: 'Approved', approvedBy: 'manager' });
    expect((await manager(() => prs.pendingApprovals())).map((p) => p.id)).not.toContain(pr.id);

    // Convert to a draft PO; the requisition is marked ordered and linked.
    const { poId, poNumber } = await buyer(() =>
      pos.createFromRequisition(pr.id, { vendorId: 'V-1', vendorName: 'Steel Co', taxRate: 18 }),
    );
    expect(poNumber).toMatch(/^PO-\d{6}-\d{5}$/);
    const ordered = await buyer(() => prs.findOne(pr.id));
    expect(ordered.status).toBe('Fully Ordered');
    expect(ordered.purchaseOrders?.[0]).toMatchObject({ poId, poNumber });
    await expect(
      buyer(() => pos.createFromRequisition(pr.id, { vendorId: 'V-1', vendorName: 'x' })),
    ).rejects.toThrow(/Only approved/);

    const draft = await buyer(() => pos.findOne(poId));
    expect(draft).toMatchObject({
      status: 'Draft',
      prNumber: pr.prNumber,
      department: 'Production',
    });
    expect(Number(draft.totalAmount)).toBe(1180);
    expect(draft.items).toHaveLength(1);

    // PO lifecycle rules.
    await expect(manager(() => pos.approve(poId))).rejects.toThrow(/Draft cannot be approved/);
    await expect(buyer(() => pos.send(poId))).rejects.toThrow(/Draft cannot be sent/);
    await buyer(() => pos.submit(poId));
    await expect(buyer(() => pos.approve(poId))).rejects.toThrow(
      /cannot approve a record that you raised/,
    );
    const poApproved = await manager(() => pos.approve(poId, { notes: 'go' }));
    expect(poApproved.status).toBe('Approved');
    expect(poApproved.budgetCommitment).toMatchObject({ amount: 1180, budgetName: 'Production' });
    let budget = await budgetRow();
    expect([Number(budget.committed), Number(budget.available)]).toEqual([1180, 820]);

    const sent = await buyer(() => pos.send(poId, { sentTo: 'orders@steel.example' }));
    expect(sent).toMatchObject({ status: 'In Progress', sentTo: 'orders@steel.example' });

    // Half was received; closing spends that and releases the rest.
    await as('admin', () => ds.getRepository(PurchaseOrder).update(poId, { receivedAmount: 590 }));
    const closed = await buyer(() => pos.close(poId));
    expect(closed.status).toBe('Closed');
    budget = await budgetRow();
    expect([Number(budget.committed), Number(budget.spent), Number(budget.available)]).toEqual([
      0, 590, 1410,
    ]);
    await expect(buyer(() => pos.cancel(poId, 'late'))).rejects.toThrow(
      /Closed cannot be cancelled/,
    );
  });

  it('refuses approval over budget, and cancel releases the commitment', async () => {
    const big = await newPr('Production', 20, 100); // 2000 > 1410 left
    await requester(() => prs.submit(big.id));
    await manager(() => prs.approve(big.id));
    const { poId } = await buyer(() =>
      pos.createFromRequisition(big.id, { vendorId: 'V-1', vendorName: 'Steel Co' }),
    );
    await buyer(() => pos.submit(poId));
    await expect(manager(() => pos.approve(poId))).rejects.toThrow(
      /Budget exceeded: Production has 1410 available/,
    );

    // Rejected, trimmed, resubmitted, approved, then cancelled.
    await manager(() => pos.reject(poId, 'Over budget, order half'));
    const po = await buyer(() => pos.findOne(poId));
    const line = (po.items as PurchaseOrderItem[])[0];
    const edited = await buyer(() =>
      pos.update(poId, {
        items: [
          {
            lineNumber: 1,
            itemId: line.itemId,
            itemCode: line.itemCode,
            itemName: line.itemName,
            description: '',
            uom: line.uom,
            orderedQuantity: 10,
            unitPrice: 100,
          },
        ],
      }),
    );
    expect(edited).toMatchObject({ status: 'Draft' });
    expect(Number(edited.totalAmount)).toBe(1000);
    await buyer(() => pos.submit(poId));
    await manager(() => pos.approve(poId));
    expect(Number((await budgetRow()).committed)).toBe(1000);

    const cancelled = await buyer(() => pos.cancel(poId, 'Project on hold'));
    expect(cancelled).toMatchObject({ status: 'Cancelled', cancellationReason: 'Project on hold' });
    const budget = await budgetRow();
    expect([Number(budget.committed), Number(budget.available)]).toEqual([0, 1410]);
  });

  it('departments without a budget are not controlled; rejected PRs need a reason', async () => {
    const pr = await newPr('Maintenance');
    await requester(() => prs.submit(pr.id));
    await expect(manager(() => prs.reject(pr.id, { reason: '' }))).rejects.toThrow(
      /reason is required/,
    );
    await manager(() => prs.reject(pr.id, { reason: 'Use stock' }));
    // Editing reopens it as a draft; cancelling closes it for good.
    expect((await requester(() => prs.update(pr.id, { notes: 'retry' }))).status).toBe('Draft');
    expect((await requester(() => prs.cancel(pr.id, 'Not needed'))).status).toBe('Cancelled');

    const other = await newPr('Maintenance');
    await requester(() => prs.submit(other.id));
    await manager(() => prs.approve(other.id));
    const { poId } = await buyer(() =>
      pos.createFromRequisition(other.id, { vendorId: 'V-2', vendorName: 'Tools Ltd' }),
    );
    await buyer(() => pos.submit(poId));
    expect((await manager(() => pos.approve(poId))).budgetCommitment).toBeNull();

    // Another company sees none of it.
    expect(await as('other', () => prs.findAll(), B)).toEqual([]);
    expect(await as('other', () => pos.findAll(), B)).toEqual([]);
  });

  it('creates a PO directly with defaults from the signed-in buyer', async () => {
    const po = await buyer(() =>
      pos.create({
        deliveryDate: '2026-12-30',
        vendorId: 'V-3',
        vendorName: 'Fasteners Inc',
        department: 'Maintenance',
        items: [
          {
            lineNumber: 1,
            itemId: 'BOLT',
            itemCode: 'B-1',
            itemName: 'Bolt',
            uom: 'Nos',
            orderedQuantity: 100,
            unitPrice: 2,
            taxRate: 18,
          },
        ],
      }),
    );
    expect(po).toMatchObject({
      status: 'Draft',
      buyerId: 'buyer',
      poType: 'Standard',
      deliveryAddress: 'Main warehouse',
    });
    const full = await buyer(() => pos.findOne(po.id));
    expect(full.items).toHaveLength(1);
    expect(Number(full.totalAmount)).toBe(236);
  });
});
