import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ProjectCostEntity } from '../../src/modules/project-management/entities/project-cost.entity';
import { PmAnalyticsConfigEntity } from '../../src/modules/project-management/entities/pm-analytics-config.entity';
import { ProjectCostingService } from '../../src/modules/project-management/services/project-costing.service';
import { PmAnalyticsConfigService } from '../../src/modules/project-management/services/pm-analytics-config.service';

/**
 * GAP-23 Projects: cost entries move a cost sheet's actuals, the cost-sheet
 * approval keeps separation of duties, and saved analytics settings stay per tenant.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_a_costing_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A, username = 'pm') =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);

describePg('Project costing and analytics settings', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let costing: ProjectCostingService;
  let configs: PmAnalyticsConfigService;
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
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        `Company ${id}`,
        id,
      ]);
    }
    costing = new ProjectCostingService(ds.getRepository(ProjectCostEntity));
    configs = new PmAnalyticsConfigService(ds.getRepository(PmAnalyticsConfigEntity), {} as any);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('posts cost entries and runs the approval', async () => {
    const sheet = await as(() =>
      costing.create({
        projectName: 'Harbour Grill',
        totalBudget: 100000,
        costBreakdown: [{ category: 'Material', budgeted: 60000, actual: 0 }],
      } as any),
    );
    await expect(
      as(() => costing.addEntry(sheet.id, { category: 'Material', amount: 0 })),
    ).rejects.toThrow(/more than zero/);
    await as(() =>
      costing.addEntry(sheet.id, { category: 'Material', amount: 70000, vendor: 'Steel Co' }),
    );
    const after = await as(() => costing.addEntry(sheet.id, { category: 'Labour', amount: 10000 }));
    expect(Number(after.actualCost)).toBe(80000);
    expect(after.entries).toHaveLength(2);
    const material = after.costBreakdown.find((b: any) => b.category === 'Material');
    expect(material).toMatchObject({ actual: 70000, variance: -10000, status: 'Over Budget' });
    expect(Number(after.actualProfit)).toBe(20000);

    await expect(as(() => costing.decide(sheet.id, { decision: 'approved' }))).rejects.toThrow(
      /Nothing is waiting/,
    );
    await as(
      () => costing.requestApproval(sheet.id, { approver: 'Finance head', comments: 'Month end' }),
      A,
      'pm',
    );
    await expect(as(() => costing.requestApproval(sheet.id, { approver: 'x' }))).rejects.toThrow(
      /already waiting/,
    );
    await expect(
      as(() => costing.decide(sheet.id, { decision: 'approved' }), A, 'pm'),
    ).rejects.toThrow();
    await expect(
      as(() => costing.decide(sheet.id, { decision: 'rejected' }), A, 'fin'),
    ).rejects.toThrow(/why/);
    const ok = await as(() => costing.decide(sheet.id, { decision: 'approved' }), A, 'fin');
    expect(ok).toMatchObject({ approvalStatus: 'approved', approvedBy: 'fin', submittedBy: 'pm' });

    await expect(as(() => costing.findOne(sheet.id), B)).rejects.toThrow(/not found/);
  });

  it('serializes concurrent postings and measures variance against the raised forecast', async () => {
    const sheet = await as(() =>
      costing.create({
        projectName: 'Busy site',
        totalBudget: 100000,
        forecastedCost: 70000,
      } as any),
    );
    await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        as(() => costing.addEntry(sheet.id, { category: 'Material', amount: 20000 + i })),
      ),
    );
    const after = await as(() => costing.findOne(sheet.id));
    expect(after.entries).toHaveLength(6);
    expect(Number(after.actualCost)).toBe(120015);
    expect(Number(after.forecastedCost)).toBe(120015);
    expect(Number(after.variance)).toBe(-20015);
  });

  it('keeps one cost-alert threshold per company', async () => {
    const saved = await as(() =>
      configs.save({
        kind: 'cost-alerts',
        name: 'Cost overrun alert',
        config: { threshold: 10 },
      } as any),
    );
    await as(() =>
      configs.save(
        { kind: 'cost-alerts', name: 'Cost overrun alert', config: { threshold: 15 } } as any,
        saved.id,
      ),
    );
    const list = await as(() => configs.list('cost-alerts'));
    expect(list).toHaveLength(1);
    expect(list[0].config).toMatchObject({ threshold: 15 });
    expect(await as(() => configs.list('cost-alerts'), B)).toHaveLength(0);
    await expect(
      as(() => configs.save({ kind: 'schedule', name: 'Weekly' } as any)),
    ).rejects.toThrow(/recipient/);
  });
});
