import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { SafetyIncident } from '../../src/modules/hr/entities/safety-incident.entity';
import { SafetyIncidentService } from '../../src/modules/hr/services/safety-incident.service';
import { Attendance } from '../../src/modules/hr/entities/attendance.entity';
import { SafetyInspection } from '../../src/modules/hr/entities/safety-inspection.entity';
import { SafetyInspectionService } from '../../src/modules/hr/services/safety-inspection.service';

/**
 * GAP-23 safety: an incident is reported, investigated, its root cause and
 * corrective actions recorded, the actions completed and the incident closed
 * by someone other than the reporter.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'safety_incident_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);

describePg('Safety incident lifecycle', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let incidents: SafetyIncidentService;
  let inspections: SafetyInspectionService;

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
      subscribers: [TenantSubscriber],
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    incidents = new SafetyIncidentService(
      ds.getRepository(SafetyIncident),
      ds.getRepository(Attendance),
    );
    inspections = new SafetyInspectionService(ds.getRepository(SafetyInspection));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('report -> investigate -> findings -> actions done -> close', async () => {
    const inc = await as('operator', () =>
      incidents.report({
        companyId: A,
        incidentDate: new Date().toISOString().slice(0, 10),
        location: 'Welding Bay 2',
        severity: 'moderate',
        type: 'injury',
        description: 'Flash burn on forearm',
        immediateAction: 'First aid given',
      }),
    );
    expect(inc).toMatchObject({ status: 'reported', reportedBy: 'operator' });
    expect(inc.incidentNumber).toMatch(/^INC-\d{4}-0001$/);

    await expect(
      as('safety', () => incidents.recordFindings(inc.id, { rootCause: 'x', actions: [] })),
    ).rejects.toThrow(/investigation/);
    await as('safety', () => incidents.startInvestigation(inc.id, 'Sunita Rao'));
    await expect(
      as('safety', () =>
        incidents.recordFindings(inc.id, { rootCause: 'Sleeves rolled up', actions: [] }),
      ),
    ).rejects.toThrow(/at least one/);
    const withActions = await as('safety', () =>
      incidents.recordFindings(inc.id, {
        rootCause: 'FR sleeves not worn',
        daysLost: 2,
        actions: [
          { action: 'Toolbox talk on full PPE', owner: 'Supervisor', dueDate: '2030-01-01' },
          {
            action: 'Sleeve check at gate',
            owner: 'Security',
            dueDate: '2030-01-10',
            kind: 'preventive',
          },
        ],
      }),
    );
    expect(withActions.status).toBe('action-pending');
    expect(withActions.correctiveActions).toHaveLength(2);

    await expect(as('safety', () => incidents.close(inc.id))).rejects.toThrow(/still open/);

    // Adding an action later keeps the open ones (they are not silently dropped).
    const added = await as('safety', () =>
      incidents.recordFindings(inc.id, {
        rootCause: 'FR sleeves not worn',
        actions: [
          { action: 'Stock FR sleeves at the bay', owner: 'Stores', dueDate: '2030-01-05' },
        ],
      }),
    );
    expect((added.correctiveActions ?? []).map((a) => a.action)).toEqual([
      'Toolbox talk on full PPE',
      'Sleeve check at gate',
      'Stock FR sleeves at the bay',
    ]);
    await as('safety', () => incidents.completeAction(inc.id, 2));
    await as('safety', () => incidents.completeAction(inc.id, 0, 'Held on Monday'));
    await expect(as('safety', () => incidents.completeAction(inc.id, 0))).rejects.toThrow(
      /already done/,
    );
    await as('safety', () => incidents.completeAction(inc.id, 1));
    await expect(as('operator', () => incidents.close(inc.id))).rejects.toThrow(
      /reported an incident/,
    );
    const closed = await as('safety', () => incidents.close(inc.id));
    expect(closed).toMatchObject({ status: 'closed', closedBy: 'safety' });
    await expect(as('safety', () => incidents.remove(inc.id))).rejects.toThrow(/can be deleted/);

    // The generic update cannot move the lifecycle.
    const edited = await as('safety', () =>
      incidents.update(inc.id, { status: 'reported', location: 'Welding Bay 3' } as any),
    );
    expect(edited).toMatchObject({ status: 'closed', location: 'Welding Bay 3' });
    expect(
      await as('safety', () => incidents.findAll(A, 'closed,action-pending', 'injury')),
    ).toHaveLength(1);
  });

  it('schedule -> complete with findings -> resolve -> verify by someone else', async () => {
    const today = new Date().toISOString().slice(0, 10);
    await expect(
      as('safety', () =>
        inspections.schedule({
          title: 'x',
          auditType: 'Fire',
          area: 'Stores',
          auditor: 'A',
          scheduledDate: '2000-01-01',
        }),
      ),
    ).rejects.toThrow(/today or later/);
    const ins = await as('safety', () =>
      inspections.schedule({
        title: 'Fire extinguisher round',
        auditType: 'Fire',
        area: 'Whole plant',
        auditor: 'Amit',
        scheduledDate: today,
      }),
    );
    expect(ins).toMatchObject({ recordType: 'inspection', status: 'scheduled' });
    expect(ins.code).toMatch(/^INS-\d{4}-0001$/);

    const { inspection, findings } = await as('safety', () =>
      inspections.complete(ins.id, {
        score: 82,
        findings: [
          {
            title: 'CO2 extinguisher under weight',
            severity: 'High',
            assignedTo: 'maint',
            dueDate: today,
          },
          {
            title: 'Blocked exit near stores',
            severity: 'Critical',
            assignedTo: 'stores',
            dueDate: today,
          },
        ],
      }),
    );
    expect(inspection).toMatchObject({ status: 'completed', findingsCount: 2 });
    expect(Number(inspection.score)).toBe(82);
    await expect(as('safety', () => inspections.complete(ins.id, { score: 90 }))).rejects.toThrow(
      /completed/,
    );
    await expect(as('safety', () => inspections.remove(ins.id))).rejects.toThrow(
      /cannot be deleted/,
    );

    const [f1] = findings;
    await expect(as('maint', () => inspections.verifyFinding(f1.id, true))).rejects.toThrow(
      /resolved finding/,
    );
    await as('maint', () => inspections.resolveFinding(f1.id, 'Refilled and tagged'));
    await expect(as('maint', () => inspections.verifyFinding(f1.id, true))).rejects.toThrow(
      /cannot verify/,
    );
    // The generic update cannot rewrite who resolved it to get round that rule.
    const tampered = await as('maint', () =>
      inspections.update(f1.id, { meta: { resolvedBy: null, note: 'x' } } as any),
    );
    expect(tampered.meta).toMatchObject({ resolvedBy: 'maint', note: 'x' });
    await expect(as('maint', () => inspections.verifyFinding(f1.id, true))).rejects.toThrow(
      /cannot verify/,
    );
    // ...nor create a finding that is already resolved by someone else.
    const seeded = await as('maint', () =>
      inspections.create({
        companyId: A,
        recordType: 'finding',
        title: 'x',
        status: 'resolved',
        meta: { resolvedBy: 'ghost' },
      } as any),
    );
    expect(seeded.status).toBe('open');
    expect((seeded.meta as any).resolvedBy).toBeUndefined();
    await as('maint', () => inspections.remove(seeded.id));
    const reopened = await as('safety', () =>
      inspections.verifyFinding(f1.id, false, 'Tag missing'),
    );
    expect(reopened.status).toBe('open');
    await as('maint', () => inspections.resolveFinding(f1.id, 'Tag added'));
    const closed = await as('safety', () => inspections.verifyFinding(f1.id, true));
    expect(closed.status).toBe('closed');
    expect((closed.meta as any).verifiedBy).toBe('safety');
    expect(await as('safety', () => inspections.findAll(A, 'finding', 'open'))).toHaveLength(1);
  });

  it('normalises inspections saved by the old pages', async () => {
    const SafetyLegacy =
      require('../../src/database/migrations/1797483100000-SafetyLegacyStatuses').SafetyLegacyStatuses1797483100000;
    await ds.query(
      `INSERT INTO "hr_safety_inspections" ("companyId", "recordType", "title", "status") VALUES ($1, 'schedule', 'Old A', 'Scheduled'), ($1, 'inspection', 'Old B', 'In Progress'), ($1, 'inspection', 'Old C', 'Completed')`,
      [A],
    );
    const qr = ds.createQueryRunner();
    try {
      await new SafetyLegacy().up(qr);
    } finally {
      await qr.release();
    }
    const rows = await as('safety', () => inspections.findAll(A, 'inspection,schedule'));
    const by = Object.fromEntries(rows.map((r) => [r.title, r.status]));
    expect(by).toMatchObject({ 'Old A': 'scheduled', 'Old B': 'scheduled', 'Old C': 'completed' });
  });
});
