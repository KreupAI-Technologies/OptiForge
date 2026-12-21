import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PmWbsNodeEntity } from '../../src/modules/project-management/entities/pm-wbs-node.entity';
import { ProgressEntryEntity } from '../../src/modules/project-management/entities/progress-entry.entity';
import { PmProgressKpiEntity } from '../../src/modules/project-management/entities/pm-progress-kpi.entity';
import { PmWbsService } from '../../src/modules/project-management/services/pm-wbs.service';
import { ProgressService } from '../../src/modules/project-management/services/progress.service';
import { PmScheduleTaskEntity } from '../../src/modules/project-management/entities/pm-schedule-task.entity';
import { PmScheduleService } from '../../src/modules/project-management/services/pm-schedule.service';

/**
 * GAP-23 Projects: WBS edits persist (template import, add, decompose, move,
 * dependencies, progress roll-up) and daily progress entries go through
 * submit / approve with separation of duties; KPI targets are stored.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_b_wbs_progress_it';
const A = '00000000-0000-4000-8000-0000000000c1';
const B = '00000000-0000-4000-8000-0000000000c2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);

describePg('Project WBS and progress', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let wbs: PmWbsService;
  let progress: ProgressService;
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
    wbs = new PmWbsService(ds.getRepository(PmWbsNodeEntity));
    progress = new ProgressService(
      ds.getRepository(ProgressEntryEntity),
      ds.getRepository(PmProgressKpiEntity),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('builds, edits and rolls up a WBS', async () => {
    const imported = await as('pm', () => wbs.importTemplate('cold-room', 'p1'));
    expect(imported.length).toBe(13);
    const all = await as('pm', () => wbs.findAll(undefined, undefined, 'p1'));
    const design = all.find((n) => n.name === 'Design')!;
    const heat = all.find((n) => n.name === 'Heat Load Calculation')!;
    const panel = all.find((n) => n.name === 'Panel Layout')!;
    expect(design).toMatchObject({
      code: '1',
      level: 0,
      type: 'Phase',
      projectId: 'p1',
      companyId: A,
    });
    expect(heat).toMatchObject({ code: '1.1', level: 1, parentId: design.id });
    expect(await as('x', () => wbs.findAll(), B)).toEqual([]);

    // Progress rolls up weighted by hours (16h at 100%, 24h at 0% -> 40%).
    await as('pm', () =>
      wbs.recordProgress(heat.id, { progress: 100, actualHours: 15, notes: 'done' }),
    );
    let d = await as('pm', () => wbs.findOne(design.id));
    expect(d).toMatchObject({ progress: 40, status: 'In Progress' });
    expect(Number(d.actualHours)).toBe(15);

    // Decompose panel layout; its children start at 0 so its own progress is 0.
    const kids = await as('pm', () =>
      wbs.decompose(panel.id, [
        { name: 'Wall panels', hours: 8 },
        { name: 'Ceiling', hours: 8 },
      ]),
    );
    expect(kids.map((k) => k.code)).toEqual(['1.2.1', '1.2.2']);
    expect(kids[0]).toMatchObject({ level: 2, type: 'Task', projectId: 'p1' });

    // Move panel layout (with its subtree) under Supply.
    const supply = all.find((n) => n.name === 'Supply')!;
    await expect(as('pm', () => wbs.move(design.id, heat.id))).rejects.toThrow(/own children/);
    const moved = await as('pm', () => wbs.move(panel.id, supply.id));
    expect(moved).toMatchObject({ parentId: supply.id, level: 1, code: '2.3' });
    const child = await as('pm', () => wbs.findOne(kids[0].id));
    expect(child.level).toBe(2);
    d = await as('pm', () => wbs.findOne(design.id));
    expect(d.progress).toBe(100);

    // Dependencies: no self, no cycle.
    await as('pm', () => wbs.setDependencies(supply.id, [design.id]));
    await expect(as('pm', () => wbs.setDependencies(design.id, [supply.id]))).rejects.toThrow(
      /cycle/,
    );
    await expect(as('pm', () => wbs.setDependencies(design.id, [design.id]))).rejects.toThrow(
      /itself/,
    );

    const assigned = await as('pm', () => wbs.assign(supply.id, ['Suresh', ' Amit ']));
    expect(assigned.assignedTo).toBe('Suresh, Amit');

    const added = await as('pm', () => wbs.create({ name: 'Snag list', parentId: design.id }));
    expect(added).toMatchObject({ code: '1.2', level: 1, type: 'Activity', projectId: 'p1' });
    await expect(as('pm', () => wbs.remove(supply.id))).rejects.toThrow(/children first/);
  });

  it('submits and approves progress entries', async () => {
    const e = await as('site', () =>
      progress.create({
        date: '2026-03-02',
        activity: 'Panel erection',
        completionPercent: 40,
        status: 'Approved',
      } as any),
    );
    expect(e).toMatchObject({ status: 'Draft', reportedBy: 'site', companyId: A });
    await expect(as('pm', () => progress.approve(e.id))).rejects.toThrow(/Only a submitted/);
    await as('site', () => progress.submit(e.id));
    await expect(as('site', () => progress.approve(e.id))).rejects.toThrow(
      /cannot approve a record that you raised/,
    );
    const returned = await as('pm', () => progress.returnToDraft(e.id, 'add photos'));
    expect(returned).toMatchObject({ status: 'Draft', reviewNotes: 'add photos' });
    await as('site', () => progress.update(e.id, { photos: 2 } as any));
    await as('site', () => progress.submit(e.id));
    const ok = await as('pm', () => progress.approve(e.id, 'fine'));
    expect(ok).toMatchObject({ status: 'Approved', approvedBy: 'pm', photos: 2 });
    await expect(
      as('site', () => progress.update(e.id, { completionPercent: 50 } as any)),
    ).rejects.toThrow(/approved/);

    expect(await as('pm', () => progress.getKpis())).toMatchObject({ targetProgress: 80 });
    await as('pm', () =>
      progress.setKpis({ targetProgress: 70, taskCompletion: 85, budgetVariance: 10 }),
    );
    await as('pm', () =>
      progress.setKpis({ targetProgress: 75, taskCompletion: 85, budgetVariance: 10 }),
    );
    expect(await as('pm', () => progress.getKpis('p9'))).toMatchObject({
      targetProgress: 75,
      budgetVariance: 10,
    });
    expect(await as('x', () => progress.getKpis(), B)).toMatchObject({ targetProgress: 80 });
  });

  it('saves a schedule baseline and reports slip against it', async () => {
    const schedule = new PmScheduleService(ds.getRepository(PmScheduleTaskEntity));
    const t = await as('pm', () =>
      schedule.create({ name: 'Install', startDate: '2026-01-01', endDate: '2026-01-10' }),
    );
    expect(await as('pm', () => schedule.saveBaseline())).toMatchObject({ tasks: 1 });
    await as('pm', () => schedule.update(t.id, { endDate: '2026-01-13' }));
    const [v] = await as('pm', () => schedule.baselineVariance());
    expect(v).toMatchObject({
      task: 'Install',
      plannedDays: 10,
      actualDays: 13,
      variance: 3,
      status: 'Delayed',
      baselinedBy: 'pm',
    });
    expect(await as('x', () => schedule.baselineVariance(), B)).toEqual([]);
  });
});
