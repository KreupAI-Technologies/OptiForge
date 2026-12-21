import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { SegregationOfDutiesSubscriber } from '../../src/common/approvals/segregation-of-duties.subscriber';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import { Attachment } from '../../src/modules/attachments/entities/attachment.entity';
import { ChangeOrderEntity } from '../../src/modules/project-management/entities/change-order.entity';
import {
  CHANGE_ORDER_ATTACHMENT_TYPE,
  ChangeOrdersService,
} from '../../src/modules/project-management/services/change-orders.service';

/**
 * GAP-23 Projects: a change order is drafted, submitted, approved by another
 * user (which moves the project budget and end date once) or rejected and
 * resubmitted, then implemented. Only drafts can be deleted.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_a_change_orders_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const pm = <T>(fn: () => Promise<T>) => as('pm', fn);
const boss = <T>(fn: () => Promise<T>) => as('boss', fn);

describePg('Project change orders', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: ChangeOrdersService;
  let project: Project;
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
      subscribers: [TenantSubscriber, SegregationOfDutiesSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        `Company ${id}`,
        id,
      ]);
    }
    service = new ChangeOrdersService(
      ds.getRepository(ChangeOrderEntity),
      ds.getRepository(Project),
      ds.getRepository(Attachment),
      { sendMail: async (to: string) => !to.startsWith('bad') } as any,
    );
    project = await pm(() =>
      ds.getRepository(Project).save(
        ds.getRepository(Project).create({
          name: 'Harbour Grill kitchen',
          projectCode: 'PRJ-2026-0001',
          budgetAllocated: 1000000,
          endDate: '2026-12-31' as any,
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

  it('draft, submit, reject, resubmit, approve into the project budget, implement', async () => {
    const co = await pm(() =>
      service.create({
        projectId: 'PRJ-2026-0001',
        title: 'Add exhaust hood',
        changeType: 'Scope Change',
        impactOnCost: 150000,
        impactOnSchedule: 10,
      }),
    );
    expect(co).toMatchObject({
      status: 'Draft',
      projectId: project.id,
      projectName: 'Harbour Grill kitchen',
      createdBy: 'pm',
      originalEndDate: '2026-12-31',
      revisedEndDate: '2027-01-10',
    });
    expect(Number(co.revisedBudget)).toBe(1150000);
    expect(co.changeOrderNumber).toMatch(/^CO-\d{4}-0001$/);

    await expect(boss(() => service.approve(co.id))).rejects.toThrow(/Only a submitted/);
    const edited = await pm(() => service.update(co.id, { impactOnCost: 200000 }));
    expect(Number(edited.revisedBudget)).toBe(1200000);

    await pm(() => service.submit(co.id));
    await expect(pm(() => service.approve(co.id))).rejects.toThrow(
      /cannot approve a record that you raised/,
    );
    await expect(boss(() => service.reject(co.id, ' '))).rejects.toThrow(/why/);
    const rejected = await boss(() => service.reject(co.id, 'Price too high'));
    expect(rejected).toMatchObject({
      status: 'Rejected',
      rejectedBy: 'boss',
      rejectionReason: 'Price too high',
    });
    await pm(() => service.update(co.id, { impactOnCost: 120000 }));
    await pm(() => service.submit(co.id));

    const approved = await boss(() => service.approve(co.id, 'OK within contingency'));
    expect(approved).toMatchObject({
      status: 'Approved',
      approvedBy: 'boss',
      appliedToProject: true,
    });
    const p = await pm(() => ds.getRepository(Project).findOneByOrFail({ id: project.id }));
    expect(Number(p.budgetAllocated)).toBe(1120000);
    expect(
      String(p.endDate).slice(0, 10) === '2027-01-10' ||
        new Date(p.endDate).toISOString().startsWith('2027-01-10'),
    ).toBe(true);

    await expect(pm(() => service.update(co.id, { title: 'x' }))).rejects.toThrow(
      /can no longer be edited/,
    );
    await expect(pm(() => service.remove(co.id))).rejects.toThrow(/Only a draft/);

    const half = await pm(() =>
      service.implementation(co.id, { progress: 50, notes: 'Hood ordered' }),
    );
    expect(half).toMatchObject({ status: 'In Progress', implementationProgress: 50 });
    const done = await pm(() => service.implementation(co.id, { progress: 100 }));
    expect(done.status).toBe('Completed');
    expect(done.completionDate).toBeTruthy();
    expect(done.history.map((h) => h.action)).toEqual([
      'Created',
      'Edited',
      'Submitted for approval',
      'Rejected',
      'Edited',
      'Submitted for approval',
      'Approved',
      'Implementation 50%',
      'Implementation completed',
    ]);
  });

  it('applies concurrent approvals on one project cumulatively and lets only one decision win', async () => {
    const p2 = await pm(() =>
      ds.getRepository(Project).save(
        ds.getRepository(Project).create({
          name: 'Race kitchen',
          projectCode: 'PRJ-2026-0099',
          budgetAllocated: 1000,
          endDate: '2026-06-30' as any,
        }),
      ),
    );
    const cos = [];
    for (let i = 0; i < 4; i++) {
      cos.push(
        await pm(() =>
          service.create({
            projectId: p2.id,
            title: `Extra ${i}`,
            impactOnCost: 100,
            impactOnSchedule: 1,
            submit: true,
          }),
        ),
      );
    }
    await Promise.all(cos.map((co) => boss(() => service.approve(co.id))));
    const p = await pm(() => ds.getRepository(Project).findOneByOrFail({ id: p2.id }));
    expect(Number(p.budgetAllocated)).toBe(1400);

    const racing = await pm(() =>
      service.create({ projectId: p2.id, title: 'Either way', impactOnCost: 50, submit: true }),
    );
    const results = await Promise.allSettled([
      boss(() => service.approve(racing.id)),
      boss(() => service.reject(racing.id, 'No')),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const final = await pm(() => service.findOne(racing.id));
    const budget = Number(
      (await pm(() => ds.getRepository(Project).findOneByOrFail({ id: p2.id }))).budgetAllocated,
    );
    expect(
      final.status === 'Approved'
        ? budget === 1450 && final.appliedToProject
        : budget === 1400 && final.status === 'Rejected',
    ).toBe(true);
  });

  it('bulk actions, notifications, attachment counts and tenant isolation', async () => {
    const a = await pm(() =>
      service.create({ projectId: project.id, title: 'Drain move', submit: true }),
    );
    const b = await pm(() => service.create({ projectId: project.id, title: 'Draft only' }));
    expect(a.status).toBe('Submitted');

    const res = await boss(() => service.bulk({ action: 'approve', ids: [a.id, b.id] }));
    expect(res.done).toEqual([a.id]);
    expect(res.failed[0]).toMatchObject({ id: b.id });

    await pm(() =>
      ds.getRepository(Attachment).save({
        entityType: CHANGE_ORDER_ATTACHMENT_TYPE,
        entityId: b.id,
        fileName: 'sketch.pdf',
        mimeType: 'application/pdf',
        storageKey: 'local:x',
      }),
    );
    expect((await pm(() => service.findOne(b.id))).attachments).toBe(1);

    const sent = await pm(() =>
      service.notify(b.id, {
        recipients: ['client@example.com', 'bad@example.com'],
        subject: 'Change',
      }),
    );
    expect(sent).toEqual({ sent: ['client@example.com'], failed: ['bad@example.com'] });

    await pm(() => service.remove(b.id));
    await expect(pm(() => service.findOne(b.id))).rejects.toThrow(/not found/);

    expect(await as('other', () => service.findAll(), B)).toEqual([]);
    await expect(
      as('other', () => service.create({ projectId: project.id, title: 'x' }), B),
    ).rejects.toThrow(/not found/);
  });
});
