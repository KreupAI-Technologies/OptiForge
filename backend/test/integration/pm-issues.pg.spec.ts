import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ProjectIssueEntity } from '../../src/modules/project-management/entities/project-issue.entity';
import { ProjectIssuesService } from '../../src/modules/project-management/services/project-issues.service';

/**
 * GAP-23 Projects: an issue is logged, assigned, commented, linked, escalated,
 * analysed, resolved and closed; risks get their own numbers; tenants are isolated.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_a_issues_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A, username = 'pm') =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);

describePg('Project issues', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: ProjectIssuesService;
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
    service = new ProjectIssuesService(ds.getRepository(ProjectIssueEntity));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs an issue from logged to closed', async () => {
    const issue = await as(() =>
      service.create({ title: 'Hood fan noisy', impact: 'High', projectName: 'Harbour Grill' }),
    );
    expect(issue).toMatchObject({ status: 'Open', raisedBy: 'pm', type: 'Issue' });
    expect(issue.number).toMatch(/^ISS-\d{4}-0001$/);
    const risk = await as(() => service.create({ title: 'Steel price rise', type: 'Risk' }));
    expect(risk.number).toMatch(/^RSK-\d{4}-0001$/);

    expect((await as(() => service.assign(issue.id, { assignedTo: 'Ravi' }))).status).toBe(
      'In Progress',
    );
    await as(() => service.comment(issue.id, { comment: 'Vendor visiting Monday' }));
    await as(() => service.link(issue.id, { itemType: 'Change Order', itemId: 'CO-2026-0001' }));
    await expect(
      as(() => service.link(issue.id, { itemType: 'Change Order', itemId: 'CO-2026-0001' })),
    ).rejects.toThrow(/already linked/);
    const esc = await as(() =>
      service.escalate(issue.id, {
        escalateTo: 'Ops head',
        reason: 'Client complained',
        urgency: 'Critical',
      }),
    );
    expect(esc).toMatchObject({ escalationLevel: 1, priority: 'P1', escalatedTo: 'Ops head' });
    await as(() =>
      service.rootCause(issue.id, { rootCause: 'Loose mount', preventiveMeasures: 'Torque check' }),
    );
    await expect(as(() => service.setStatus(issue.id, { status: 'Closed' }))).rejects.toThrow(
      /Use Close/,
    );
    await expect(as(() => service.close(issue.id, { verified: true }))).rejects.toThrow(
      /Resolve the issue/,
    );
    const resolved = await as(() =>
      service.resolve(issue.id, { resolution: 'Remounted fan', actualCost: 2500, actualDays: 1 }),
    );
    expect(resolved).toMatchObject({ status: 'Resolved', resolution: 'Remounted fan' });
    expect(resolved.resolvedDate).toBeTruthy();
    await expect(as(() => service.close(issue.id, { verified: false }))).rejects.toThrow(
      /verified/,
    );
    const closed = await as(() =>
      service.close(issue.id, { verified: true, closureNotes: 'Client signed off' }),
    );
    expect(closed).toMatchObject({ status: 'Closed', closedBy: 'pm' });
    await expect(as(() => service.update(issue.id, { title: 'x' }))).rejects.toThrow(/closed/);
    expect(closed.activity.filter((a) => a.kind === 'comment')).toHaveLength(1);
    expect(closed.activity.length).toBeGreaterThanOrEqual(8);
    await expect(as(() => service.remove(issue.id))).rejects.toThrow(/Only an open issue/);

    const bulk = await as(() =>
      service.bulk({ ids: [risk.id, issue.id], action: 'priority', value: 'P1' }),
    );
    expect(bulk.done).toEqual([risk.id]);
    await as(() => service.remove(risk.id));

    expect(await as(() => service.findAll(), B)).toEqual([]);
    await expect(as(() => service.findOne(issue.id), B)).rejects.toThrow(/not found/);
  });
});
