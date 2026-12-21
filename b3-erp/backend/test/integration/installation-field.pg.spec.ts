import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import { DispatchRecord } from '../../src/modules/project-management/entities/dispatch-record.entity';
import {
  SiteReadiness,
  ReadinessStatus,
} from '../../src/modules/project-management/entities/site-readiness.entity';
import {
  InstallationTask,
  InstallationStatus,
} from '../../src/modules/project-management/entities/installation-task.entity';
import { PackagingCrate } from '../../src/modules/project-management/entities/packaging-crate.entity';
import { DailyInstallReport } from '../../src/modules/project-management/entities/daily-install-report.entity';
import { InstallationTeamAssignment } from '../../src/modules/project-management/entities/installation-team-assignment.entity';
import { HandoverChecklistStep } from '../../src/modules/project-management/entities/handover-checklist-step.entity';
import { ToolDeployment } from '../../src/modules/project-management/entities/tool-deployment.entity';
import {
  LogisticsInstallationService,
  STANDARD_INSTALLATION_TASKS,
  STANDARD_READINESS_CHECKS,
} from '../../src/modules/project-management/services/logistics-installation.service';

/**
 * GAP-23 Projects installation: site readiness is verified check by check,
 * attendance is refused until the site is ready, field tasks move through
 * progress with evidence, and the site can only be completed when every task
 * is done.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_d_install_field_it';
const A = '00000000-0000-4000-8000-0000000000d1';
const B = '00000000-0000-4000-8000-0000000000d2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'u1', username: 'installer', isSystemAdmin: false }, fn);

describePg('Installation field and readiness', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: LogisticsInstallationService;
  let projectId: string;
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
        `Company ${c}`,
        c,
      ]);
    }
    svc = new LogisticsInstallationService(
      ds.getRepository(DispatchRecord),
      ds.getRepository(SiteReadiness),
      ds.getRepository(InstallationTask),
      ds.getRepository(PackagingCrate),
      ds.getRepository(DailyInstallReport),
      ds.getRepository(InstallationTeamAssignment),
      ds.getRepository(HandoverChecklistStep),
      ds.getRepository(ToolDeployment),
    );
    projectId = (
      await as(A, () => ds.getRepository(Project).save({ name: 'Harbour Grill Kitchen' } as any))
    ).id;
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('verifies readiness before attendance can be confirmed', async () => {
    const checks = await as(A, () => svc.getReadiness(projectId));
    expect(checks.map((c) => c.item)).toEqual(STANDARD_READINESS_CHECKS);
    expect((await as(A, () => svc.getReadiness(projectId))).length).toBe(checks.length); // seeded once
    expect(checks.every((c) => c.companyId === A)).toBe(true);
    expect(await as(B, () => ds.getRepository(SiteReadiness).count())).toBe(0);

    await as(A, () => svc.addReadinessCheck(projectId, { item: 'Ceiling height verified' }));
    await expect(as(A, () => svc.confirmAttendance(projectId, {}))).rejects.toThrow(
      /Site is not ready/,
    );

    const all = await as(A, () => svc.getReadiness(projectId));
    for (const c of all) {
      await as(A, () =>
        svc.updateReadiness(c.id, { status: ReadinessStatus.READY, photos: ['att-1'] }),
      );
    }
    const verified = await as(A, () => svc.getReadiness(projectId));
    expect(verified.every((c) => c.verifiedBy === 'installer' && c.photos?.[0] === 'att-1')).toBe(
      true,
    );

    const report = await as(A, () =>
      svc.confirmAttendance(projectId, { manpowerCount: 4, notes: 'Crew of four' }),
    );
    expect(report).toMatchObject({ projectId, manpowerCount: 4 });
    expect(report.workDone).toMatch(/Site attendance confirmed by installer/);
  });

  it('moves field tasks to done and completes the site', async () => {
    const tasks = await as(A, () => svc.getInstallerTasks(projectId));
    expect(tasks.map((t) => t.taskName)).toEqual(STANDARD_INSTALLATION_TASKS);

    const first = await as(A, () => svc.updateInstallationProgress(tasks[0].id, { progress: 40 }));
    expect(first.status).toBe(InstallationStatus.IN_PROGRESS);
    const evid = await as(A, () =>
      svc.updateInstallationProgress(tasks[0].id, {
        completionPhotos: ['p1'],
        snagNotes: 'Wall bow 2mm',
      }),
    );
    expect(evid).toMatchObject({ completionPhotos: ['p1'], snagNotes: 'Wall bow 2mm' });

    await expect(as(A, () => svc.completeSite(projectId, {}))).rejects.toThrow(/not done yet/);

    const extra = await as(A, () =>
      svc.addInstallerTask(projectId, { taskName: 'Chimney ducting' }),
    );
    for (const t of [...tasks, extra]) {
      await as(A, () => svc.updateInstallationProgress(t.id, { progress: 100 }));
    }
    const done = await as(A, () => svc.getInstallerTasks(projectId));
    expect(
      done.every((t) => t.status === InstallationStatus.DONE && Number(t.progress) === 100),
    ).toBe(true);

    const report = await as(A, () =>
      svc.completeSite(projectId, { notes: 'Ready for inspection' }),
    );
    expect(Number(report.overallProgress)).toBe(100);
    expect(report.progressPhotos).toEqual(['p1']);
    const summary = await as(A, () => svc.getProgressSummary(projectId));
    expect(summary).toMatchObject({ overallProgress: 100, status: 'complete' });
  });
});
