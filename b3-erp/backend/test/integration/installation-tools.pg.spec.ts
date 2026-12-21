import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import {
  ToolDeployment,
  ToolDeploymentStatus,
} from '../../src/modules/project-management/entities/tool-deployment.entity';
import {
  InstallationTool,
  InstallationToolStatus,
} from '../../src/modules/project-management/entities/installation-tool.entity';
import { ToolManagementService } from '../../src/modules/project-management/services/tool-management.service';

/**
 * GAP-23 Projects installation: tools come from a register, are issued to one
 * site at a time, and come back available, to maintenance or missing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_d_install_tools_it';
const A = '00000000-0000-4000-8000-0000000000d3';
const B = '00000000-0000-4000-8000-0000000000d4';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'u1', username: 'stores', isSystemAdmin: false }, fn);

describePg('Installation tool register and deployments', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ToolManagementService;
  let p1: string;
  let p2: string;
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
    svc = new ToolManagementService(
      ds.getRepository(ToolDeployment),
      ds.getRepository(InstallationTool),
    );
    p1 = (await as(A, () => ds.getRepository(Project).save({ name: 'Site One' } as any))).id;
    p2 = (await as(A, () => ds.getRepository(Project).save({ name: 'Site Two' } as any))).id;
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('issues register tools to one site at a time and returns them', async () => {
    const drill = await as(A, () =>
      svc.createTool({ code: 'hd-drill-01', name: 'Hammer drill', category: 'Power Tool' }),
    );
    expect(drill).toMatchObject({
      code: 'HD-DRILL-01',
      status: InstallationToolStatus.AVAILABLE,
      companyId: A,
    });
    await as(A, () =>
      svc.createTool({ code: 'LVL-01', name: 'Laser level', category: 'Measuring' }),
    );
    await as(A, () =>
      svc.createTool({ code: 'SAW-01', name: 'Circular saw', category: 'Power Tool' }),
    );
    await expect(as(A, () => svc.createTool({ code: 'HD-DRILL-01', name: 'Dup' }))).rejects.toThrow(
      /already in the register/,
    );
    // Another company has its own register.
    expect(await as(B, () => svc.listTools())).toEqual([]);
    await expect(as(B, () => svc.issueToolToSite('HD-DRILL-01', p1))).rejects.toThrow(
      /not in the tool register/,
    );

    const dep = await as(A, () => svc.issueToolToSite('HD-DRILL-01', p1));
    expect(dep).toMatchObject({
      status: ToolDeploymentStatus.ISSUED,
      issuedBy: 'stores',
      conditionAtIssue: 'Good',
    });
    await expect(as(A, () => svc.issueToolToSite('HD-DRILL-01', p2))).rejects.toThrow(
      /not available \(issued\)/,
    );
    // A batch with one unavailable tool issues nothing.
    await expect(as(A, () => svc.issueTools(p2, ['LVL-01', 'HD-DRILL-01']))).rejects.toThrow(
      /HD-DRILL-01/,
    );
    expect((await as(A, () => svc.listTools({ status: 'available' }))).map((t) => t.code)).toEqual([
      'LVL-01',
      'SAW-01',
    ]);
    const batch = await as(A, () => svc.issueTools(p2, ['lvl-01', 'SAW-01']));
    expect(batch).toHaveLength(2);

    const onSite = await as(A, () => svc.getDeployedTools(p1));
    expect(onSite[0]).toMatchObject({
      toolId: 'HD-DRILL-01',
      toolName: 'Hammer drill',
      category: 'Power Tool',
    });

    await as(A, () => svc.returnToolFromSite(dep.id, { condition: 'Fair' }));
    await expect(as(A, () => svc.returnToolFromSite(dep.id, {}))).rejects.toThrow(/not on site/);
    const saw = batch.find((d) => d.toolId === 'SAW-01')!;
    const lvl = batch.find((d) => d.toolId === 'LVL-01')!;
    await as(A, () => svc.returnToolFromSite(saw.id, { outcome: 'DAMAGED', depreciation: 30 }));
    await as(A, () => svc.returnToolFromSite(lvl.id, { outcome: 'LOST' }));

    const byCode = Object.fromEntries((await as(A, () => svc.listTools())).map((t) => [t.code, t]));
    expect(byCode['HD-DRILL-01']).toMatchObject({
      status: 'available',
      condition: 'Fair',
      currentProjectId: null,
    });
    expect(byCode['SAW-01']).toMatchObject({ status: 'maintenance', condition: 'Poor' });
    expect(byCode['LVL-01']).toMatchObject({ status: 'missing' });
    await expect(
      as(A, () => svc.updateTool(byCode['SAW-01'].id, { status: InstallationToolStatus.ISSUED })),
    ).rejects.toThrow(/site deployments/);
    expect(
      (
        await as(A, () =>
          svc.updateTool(byCode['SAW-01'].id, {
            status: InstallationToolStatus.AVAILABLE,
            condition: 'Good',
          }),
        )
      ).status,
    ).toBe('available');

    // Re-issue after return; history shows both trips newest first.
    await as(A, () => svc.issueToolToSite('HD-DRILL-01', p2));
    const history = await as(A, () => svc.getToolHistory('hd-drill-01'));
    expect(history.map((h) => h.status)).toEqual([
      ToolDeploymentStatus.ISSUED,
      ToolDeploymentStatus.RETURNED,
    ]);
  });
});
