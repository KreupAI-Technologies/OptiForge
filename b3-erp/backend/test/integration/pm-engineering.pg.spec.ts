import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { SegregationOfDutiesSubscriber } from '../../src/common/approvals/segregation-of-duties.subscriber';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Project } from '../../src/modules/project/entities/project.entity';
import { BOQ } from '../../src/modules/project/entities/boq.entity';
import { BOQItem } from '../../src/modules/project/entities/boq-item.entity';
import { Item } from '../../src/modules/core/entities/item.entity';
import { BOQService } from '../../src/modules/project-management/services/boq.service';
import { PmBomItemEntity } from '../../src/modules/project-management/entities/pm-bom-item.entity';
import { PmBomItemsService } from '../../src/modules/project-management/services/pm-bom-items.service';
import { HandoverCertificate } from '../../src/modules/project-management/entities/handover-certificate.entity';
import {
  InstallationTask,
  InstallationStatus,
} from '../../src/modules/project-management/entities/installation-task.entity';
import { SiteIssueEntity } from '../../src/modules/project-management/entities/site-issue.entity';
import { ProjectTask } from '../../src/modules/project-management/entities/project-task.entity';
import { Invoice } from '../../src/modules/finance/entities/invoice.entity';
import { ProjectClosureService } from '../../src/modules/project-management/services/project-closure.service';

/**
 * GAP-23 Projects engineering: BOQ submit/approve with separation of duties,
 * BOM lock, and project closure gated on open items that closes the project.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_c_engineering_it';
const A = '00000000-0000-4000-8000-0000000000c2';
const as = <T>(user: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: user, username: user, isSystemAdmin: false }, fn);

describePg('Project engineering + closure', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let boqs: BOQService;
  let bom: PmBomItemsService;
  let closure: ProjectClosureService;
  let project: Project;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber, SegregationOfDutiesSubscriber],
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    boqs = new BOQService(ds.getRepository(BOQ), ds.getRepository(BOQItem), ds.getRepository(Item));
    bom = new PmBomItemsService(ds.getRepository(PmBomItemEntity));
    closure = new ProjectClosureService(
      ds.getRepository(HandoverCertificate),
      ds.getRepository(InstallationTask),
      ds.getRepository(Project),
      ds.getRepository(SiteIssueEntity),
      ds.getRepository(ProjectTask),
      ds.getRepository(Invoice),
    );
    project = await as('pm', () =>
      ds.getRepository(Project).save({ name: 'Harbour Kitchen', status: 'active' } as any),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('BOQ: lines priced, submit, creator cannot approve, other user approves, then locked', async () => {
    const boq = await as('pm', () => boqs.createBOQ({ projectId: project.id, name: 'v1' }));
    expect(boq).toMatchObject({ status: 'draft', createdBy: 'pm' });
    await expect(as('pm', () => boqs.submit(boq.id))).rejects.toThrow(/at least one line/);
    await as('pm', () =>
      boqs.bulkCreateItems(boq.id, [
        { description: 'Sink', quantity: 2, rate: 1500, unit: 'NOS' },
        { description: 'Hood', quantity: 1, rate: 9000, unit: 'NOS' },
      ]),
    );
    expect(Number((await as('pm', () => boqs.getBOQ(boq.id))).totalAmount)).toBe(12000);
    await as('pm', () => boqs.submit(boq.id));
    await expect(as('pm', () => boqs.approve(boq.id))).rejects.toThrow(/cannot approve/);
    await expect(
      as('pm', () => boqs.addItem(boq.id, { description: 'x', quantity: 1, rate: 1, unit: 'NOS' })),
    ).rejects.toThrow(/no longer be edited/);
    const approved = await as('qs', () => boqs.approve(boq.id));
    expect(approved).toMatchObject({ status: 'approved', approvedBy: 'qs' });
  });

  it('BOQ rejection needs a reason and reopens editing', async () => {
    const boq = await as('pm', () => boqs.createBOQ({ projectId: project.id, name: 'v2' }));
    await as('pm', () =>
      boqs.addItem(boq.id, { description: 'Table', quantity: 3, rate: 100, unit: 'NOS' }),
    );
    await as('pm', () => boqs.submit(boq.id));
    await expect(as('qs', () => boqs.reject(boq.id, ' '))).rejects.toThrow(/reason/);
    const r = await as('qs', () => boqs.reject(boq.id, 'Rates outdated'));
    expect(r).toMatchObject({ status: 'rejected', rejectionReason: 'Rates outdated' });
    await as('pm', () =>
      boqs.addItem(boq.id, { description: 'Chair', quantity: 1, rate: 50, unit: 'NOS' }),
    );
  });

  it('BOM lines lock and unlock', async () => {
    const root = await as('pm', () =>
      bom.create({ projectId: project.id, name: 'Range', quantity: 1 }),
    );
    const child = await as('pm', () =>
      bom.create({ projectId: project.id, parentId: root.id, name: 'Burner', quantity: 4 }),
    );
    expect(child.level).toBe(1);
    await as('pm', () => bom.setLocked(project.id, true));
    await expect(as('pm', () => bom.update(child.id, { quantity: 5 }))).rejects.toThrow(/locked/);
    await expect(
      as('pm', () => bom.create({ projectId: project.id, name: 'X', quantity: 1 })),
    ).rejects.toThrow(/locked/);
    await as('pm', () => bom.setLocked(project.id, false));
    await as('pm', () => bom.remove(root.id));
    expect(await as('pm', () => bom.findAll(A, undefined, project.id))).toHaveLength(0);
  });

  it('closure is blocked by open items, then signing closes the project', async () => {
    const task = await as('pm', () =>
      ds.getRepository(InstallationTask).save({
        projectId: project.id,
        taskName: 'Fix hood',
        status: InstallationStatus.IN_PROGRESS,
      } as any),
    );
    const s1 = await as('pm', () => closure.getProjectClosureStatus(project.id));
    expect(s1.handoverReady).toBe(false);
    expect(s1.openItems.find((i) => i.key === 'installation')!.open).toBe(1);
    await expect(as('pm', () => closure.initiateHandover(project.id))).rejects.toThrow(
      /installation tasks not done/,
    );

    await ds.getRepository(InstallationTask).update(task.id, { status: InstallationStatus.DONE });
    const cert = await as('pm', () => closure.initiateHandover(project.id));
    await expect(as('pm', () => closure.signHandover(cert.id, '', 'GM'))).rejects.toThrow(
      /required/,
    );
    await as('pm', () => closure.signHandover(cert.id, 'R. Menon', 'GM'));
    const p = await ds.getRepository(Project).findOneBy({ id: project.id });
    expect(p).toMatchObject({ status: 'completed' });
    expect(Number(p!.progress)).toBe(100);
    const s2 = await as('pm', () => closure.getProjectClosureStatus(project.id));
    expect(s2.certificate).toMatchObject({ status: 'signed', clientSignatory: 'R. Menon' });
  });
});
