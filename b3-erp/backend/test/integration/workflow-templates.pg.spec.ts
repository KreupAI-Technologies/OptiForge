import 'reflect-metadata';
import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { WorkflowConfigTemplate } from '../../src/modules/workflow/entities/workflow-config-template.entity';
import { WorkflowConfigTemplateService } from '../../src/modules/workflow/services/workflow-config-template.service';
import { WorkflowTemplateService } from '../../src/modules/workflow/services/workflow-template.service';

/**
 * Approval workflow templates are rows of workflow_config_templates: each
 * company gets the defaults, its own templates survive a restart, and another
 * company sees none of them.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'workflow_templates_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'admin', username: 'admin', isSystemAdmin: false }, fn);

describePg('Workflow approval templates in workflow_config_templates', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  // A fresh instance each time, as after a restart.
  const svc = () => new WorkflowTemplateService(ds.getRepository(WorkflowConfigTemplate));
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
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'A', $2), ($3, 'B', $4)`,
      [A, A, B, B],
    );
    for (const co of [A, B]) {
      await as(co, () => svc().seedCompany());
      await as(co, () => svc().seedCompany()); // idempotent
    }
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('gives each company its own copy of the default templates', async () => {
    const a = await as(A, () => svc().getAllTemplates());
    const b = await as(B, () => svc().getAllTemplates());
    expect(a).toHaveLength(5);
    expect(b).toHaveLength(5);
    const idsB = new Set(b.map((t) => t.id));
    expect(a.filter((t) => idsB.has(t.id))).toEqual([]);
    const pr = await as(A, () => svc().getTemplateById('pr-approval'));
    expect(pr).toMatchObject({
      name: 'Purchase Requisition Approval',
      type: 'sequential',
      status: 'active',
      isActive: true,
      category: 'procurement',
    });
    expect(pr.steps).toHaveLength(3);
    expect((await as(A, () => svc().getTemplatesByCategory('hr'))).map((t) => t.name)).toEqual([
      'Leave Request Approval',
    ]);
    // The dashboard's config-template list reads the same rows.
    const config = await as(A, () =>
      new WorkflowConfigTemplateService(ds.getRepository(WorkflowConfigTemplate)).findAll(A),
    );
    expect(config.find((c) => c.name === 'Purchase Requisition Approval')?.steps).toBe(3);
  });

  it('stores a created template with its extra fields, and keeps it from other companies', async () => {
    const created = await as(A, () =>
      svc().createTemplate({
        name: 'Capex Approval',
        description: 'Capital spend',
        category: 'finance',
        type: 'parallel',
        code: 'WF_CAPEX',
        slaSettings: { warningDays: 2, criticalDays: 4, maxDays: 5 },
        steps: [
          { stepNumber: 1, name: 'Plant Head', approverRole: 'PLANT_HEAD', slaHours: 24 },
          {
            stepNumber: 2,
            name: 'CFO',
            approverRole: 'CFO',
            condition: 'amount >= 500000 && currency == "INR"',
          },
        ],
      }),
    );
    expect(created).toMatchObject({
      type: 'parallel',
      code: 'WF_CAPEX',
      status: 'active',
      isActive: true,
    });

    const reread = await as(A, () => svc().getTemplateById(created.id));
    expect(reread).toMatchObject({ name: 'Capex Approval', slaSettings: { maxDays: 5 } });
    expect(reread.steps).toHaveLength(2);

    await expect(as(B, () => svc().getTemplateById(created.id))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      as(B, () => svc().updateTemplate(created.id, { name: 'x' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect((await as(B, () => svc().getAllTemplates())).map((t) => t.name)).not.toContain(
      'Capex Approval',
    );

    const row = await ds.getRepository(WorkflowConfigTemplate).findOneByOrFail({ id: created.id });
    expect(row.companyId).toBe(A);
  });

  it('updates in place and archives on delete', async () => {
    const t = await as(A, () => svc().createTemplate({ name: 'Scrap Approval', steps: [] }));
    const updated = await as(A, () =>
      svc().updateTemplate(t.id, { description: 'Scrap write-off', id: 'other', companyId: B }),
    );
    expect(updated).toMatchObject({ id: t.id, description: 'Scrap write-off' });
    expect(
      (await ds.getRepository(WorkflowConfigTemplate).findOneByOrFail({ id: t.id })).companyId,
    ).toBe(A);

    await as(A, () => svc().deleteTemplate(t.id));
    expect((await as(A, () => svc().getAllTemplates())).map((x) => x.id)).not.toContain(t.id);
    expect(await as(A, () => svc().getTemplateById(t.id))).toMatchObject({
      status: 'archived',
      isActive: false,
    });
  });

  it('instantiates only the steps whose conditions hold, without executing them as code', async () => {
    const pr = await as(A, () => svc().instantiateTemplate('pr-approval', { amount: 50000 }));
    expect(pr.steps.map((s) => s.stepNumber)).toEqual([1, 2]);
    const spare = await as(A, () =>
      svc().instantiateTemplate('emergency-spare-approval', { urgency: 'critical' }),
    );
    expect(spare.steps.map((s) => s.approverRole)).toEqual([
      'INVENTORY_MANAGER',
      'PROCUREMENT_HEAD',
    ]);

    (globalThis as any).__pwned = false;
    const evil = await as(A, () =>
      svc().createTemplate({
        name: 'Evil',
        steps: [{ stepNumber: 1, name: 'x', condition: '(globalThis.__pwned = true)' }],
      }),
    );
    const out = await as(A, () => svc().instantiateTemplate(evil.id, {}));
    expect(out.steps).toEqual([]);
    expect((globalThis as any).__pwned).toBe(false);
  });
});
