import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { SupplierCollaborationProject } from '../../src/modules/procurement/entities/supplier-collaboration-project.entity';
import { SupplierCollaborationProjectService } from '../../src/modules/procurement/services/supplier-collaboration-project.service';

/**
 * GAP-23 Procurement: joint projects with suppliers are created, run through
 * planning -> in progress (on hold and back) -> completed, and stay in their
 * company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'supplier_collab_projects_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'buyer', username: 'buyer', isSystemAdmin: false }, fn);
const buyer = <T>(fn: () => Promise<T>) => as(A, fn);

describePg('Supplier collaboration projects', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: SupplierCollaborationProjectService;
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
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    for (const c of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        c,
        `Company ${c}`,
        c,
      ]);
    }
    service = new SupplierCollaborationProjectService(
      ds.getRepository(SupplierCollaborationProject),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs a project from planning to completion', async () => {
    await expect(
      buyer(() =>
        service.create(A, {
          title: 'Bad dates',
          supplierId: 'V-1',
          startDate: '2027-02-01',
          endDate: '2027-01-01',
        }),
      ),
    ).rejects.toThrow(/cannot end before/);
    const p = await buyer(() =>
      service.create(A, {
        title: 'Sink bowl cost-down',
        supplierId: 'V-1',
        supplierName: 'Steelco',
        targetSavings: 450000,
        team: ['Anil', 'Meera'],
        startDate: '2027-01-04',
        endDate: '2027-03-31',
      }),
    );
    expect(p).toMatchObject({ status: 'planning', createdBy: 'buyer', team: ['Anil', 'Meera'] });
    expect(p.projectNumber).toMatch(/^SCP-\d{4}-0001$/);

    await expect(
      buyer(() => service.changeStatus(A, p.id, { status: 'completed' })),
    ).rejects.toThrow(/cannot move/);
    await buyer(() => service.changeStatus(A, p.id, { status: 'in_progress' }));
    await buyer(() => service.update(A, p.id, { progress: 60 }));
    await buyer(() => service.changeStatus(A, p.id, { status: 'on_hold', notes: 'Tooling delay' }));
    await buyer(() => service.changeStatus(A, p.id, { status: 'in_progress' }));
    const done = await buyer(() =>
      service.changeStatus(A, p.id, { status: 'completed', realisedSavings: 380000 }),
    );
    expect(done).toMatchObject({ status: 'completed', progress: 100 });
    expect(Number(done.realisedSavings)).toBe(380000);
    expect(done.history.map((h) => h.to)).toEqual([
      'planning',
      'in_progress',
      'on_hold',
      'in_progress',
      'completed',
    ]);
    await expect(buyer(() => service.update(A, p.id, { progress: 10 }))).rejects.toThrow(
      /no longer be edited/,
    );

    expect((await buyer(() => service.findAll(A, { supplierId: 'V-1' }))).map((x) => x.id)).toEqual(
      [p.id],
    );
    await expect(as(B, () => service.findOne(B, p.id))).rejects.toThrow(/not found/);
  });

  it('cancelling needs a reason', async () => {
    const p = await buyer(() => service.create(A, { title: 'Packaging', supplierId: 'V-2' }));
    await expect(
      buyer(() => service.changeStatus(A, p.id, { status: 'cancelled' })),
    ).rejects.toThrow(/reason/);
    const c = await buyer(() =>
      service.changeStatus(A, p.id, { status: 'cancelled', notes: 'Supplier exited' }),
    );
    expect(c.status).toBe('cancelled');
  });
});
