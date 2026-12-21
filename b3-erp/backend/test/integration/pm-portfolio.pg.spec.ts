import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project, ProjectStatus } from '../../src/modules/project/entities/project.entity';
import { ProjectAttachment } from '../../src/modules/project/entities/project-attachment.entity';
import { ProjectTask } from '../../src/modules/project-management/entities/project-task.entity';
import { ProjectService } from '../../src/modules/project-management/project.service';

/**
 * GAP-23 Projects list actions: edit maps the form fields, clone, archive and
 * restore, notes, manager, bulk update, and delete only while it is safe.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_a_portfolio_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'pm', username: 'pm', isSystemAdmin: false }, fn);

describePg('Project list actions', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: ProjectService;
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
    service = new ProjectService(
      ds.getRepository(Project),
      ds.getRepository(ProjectAttachment),
      {} as any,
      { projectPrefix: async () => 'PRJ' } as any,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('edits, clones, notes, archives, restores and deletes safely', async () => {
    const p = await as(() =>
      service.create({
        projectName: 'Harbour Grill',
        projectType: 'Commercial Kitchen',
        customer: 'Harbour Hotels',
        location: 'Kochi',
        startDate: '2026-01-01',
        endDate: '2026-03-31',
        budget: 500000,
      }),
    );
    expect(p.status).toBe(ProjectStatus.PLANNING);

    const edited = await as(() =>
      service.update(p.id, {
        projectName: 'Harbour Grill v2',
        budget: 650000,
        projectManager: 'Ravi',
      }),
    );
    expect(edited).toMatchObject({ name: 'Harbour Grill v2', projectManagerId: 'Ravi' });
    expect(Number(edited.budgetAllocated)).toBe(650000);

    const copy = await as(() =>
      service.clone(p.id, {
        name: 'Harbour Grill Annex',
        newStartDate: '2026-06-01',
        includeBudget: false,
      }),
    );
    expect(copy).toMatchObject({
      name: 'Harbour Grill Annex',
      status: 'planning',
      clientName: 'Harbour Hotels',
    });
    expect(Number(copy.budgetAllocated)).toBe(0);
    // Same 89-day span as the source (1 Jan - 31 Mar), shifted to start on 1 Jun.
    expect(new Date(copy.endDate as any).toISOString().slice(0, 10)).toBe('2026-08-29');
    expect(copy.projectCode).not.toEqual(p.projectCode);

    const noted = await as(() =>
      service.addNote(p.id, {
        text: 'Client wants a pass-through window',
        category: 'Client Communication',
      }),
    );
    expect(noted.metadata.notes).toHaveLength(1);
    const withMgr = await as(() => service.assignManager(p.id, 'Meera', 'Ravi on leave'));
    expect(withMgr.projectManagerId).toBe('Meera');
    expect(withMgr.metadata.notes).toHaveLength(2);
    const removed = await as(() => service.removeNote(p.id, noted.metadata.notes[0].id));
    expect(removed.metadata.notes).toHaveLength(1);

    const bulk = await as(() =>
      service.bulkUpdate({ ids: [p.id, copy.id], status: ProjectStatus.ACTIVE }),
    );
    expect(bulk.done).toHaveLength(2);
    await expect(as(() => service.remove(p.id))).rejects.toThrow(/archive it instead/);

    await expect(as(() => service.archive(p.id, { reason: ' ' }))).rejects.toThrow(/why/);
    const archived = await as(() => service.archive(p.id, { reason: 'Client cancelled' }));
    expect(archived.status).toBe('archived');
    expect((await as(() => service.findAll())).map((x) => x.id)).not.toContain(p.id);
    expect((await as(() => service.findAll('archived'))).map((x) => x.id)).toEqual([p.id]);
    await expect(as(() => service.update(p.id, { projectName: 'x' }))).rejects.toThrow(/Restore/);
    expect((await as(() => service.restore(p.id))).status).toBe('active');

    // A planning project with a task cannot be deleted; without one it can.
    const fresh = await as(() => service.clone(p.id, { name: 'Scratch' }));
    await as(() =>
      ds.getRepository(ProjectTask).save({ projectId: fresh.id, name: 'Survey' } as any),
    );
    await expect(as(() => service.remove(fresh.id))).rejects.toThrow(/1 task/);
    const empty = await as(() => service.clone(p.id, { name: 'Scratch 2' }));
    await as(() => service.remove(empty.id));
    await expect(as(() => service.findOne(empty.id))).rejects.toThrow(/not found/);

    expect(await as(() => service.findAll('all'), B)).toEqual([]);
  });
});
