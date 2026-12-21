import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ServiceRequestEvent } from '../../src/modules/after-sales-service/entities/service-request-event.entity';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import { SlaPolicy } from '../../src/modules/after-sales-service/entities/sla-policy.entity';
import { addSlaHours } from '../../src/modules/after-sales-service/service-requests/sla';
import { ServiceRequestsService } from '../../src/modules/after-sales-service/service-requests/service-requests.service';
import { AfterSalesServiceRequestsTable1797437400000 } from '../../src/database/migrations/1797437400000-AfterSalesServiceRequestsTable';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';

/**
 * GAP-23 After-sales: service requests live in service_requests with their
 * history; SLA due times come from the company's policy (or defaults);
 * the lifecycle is enforced; escalations fire from the SLA steps; another
 * company sees nothing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'after_sales_sr_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'desk', fn);

describePg('After-sales service requests, SLA and escalations', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ServiceRequestsService;
  let customerId: string;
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
    svc = new ServiceRequestsService(
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(ServiceRequestEvent),
      ds.getRepository(SlaPolicy),
      ds.getRepository(CrmCustomer),
    );
    const c = await desk(() =>
      ds
        .getRepository(CrmCustomer)
        .save(
          ds
            .getRepository(CrmCustomer)
            .create({ customerName: 'Harbour Grill', phone: '98450 00000', location: 'Kochi' }),
        ),
    );
    customerId = c.id;
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs the lifecycle with SLA due times and history', async () => {
    await expect(desk(() => svc.create({ subject: 'No customer' }))).rejects.toThrow(/customer/);
    const sr = await desk(() =>
      svc.create({ customerId, subject: 'Oven not heating', priority: 'high', channel: 'phone' }),
    );
    expect(sr).toMatchObject({
      status: 'open',
      customerName: 'Harbour Grill',
      customerPhone: '98450 00000',
      serviceAddress: 'Kochi',
      priority: 'high',
      slaStatus: 'on_track',
      createdBy: 'desk',
    });
    expect(sr.requestNumber).toMatch(/^SR-\d{4}-00001$/);
    const hours = (d: Date | null) =>
      (new Date(d!).getTime() - new Date(sr.createdAt).getTime()) / 3_600_000;
    expect(Math.round(hours(sr.slaResponseDue))).toBe(4);
    expect(Math.round(hours(sr.slaResolutionDue))).toBe(24);

    await expect(desk(() => svc.start(sr.id))).rejects.toThrow(/Assign a technician/);
    await expect(desk(() => svc.close(sr.id, {}))).rejects.toThrow(/Cannot close/);
    const assigned = await desk(() => svc.assign(sr.id, { technician: 'Ravi' }));
    expect(assigned).toMatchObject({
      status: 'acknowledged',
      assignedTechnician: 'Ravi',
      responseBreached: false,
    });
    expect(assigned.acknowledgedAt).toBeTruthy();
    expect((await desk(() => svc.start(sr.id))).status).toBe('in_progress');
    expect((await desk(() => svc.hold(sr.id, 'Waiting for thermostat'))).status).toBe('on_hold');
    expect((await desk(() => svc.resume(sr.id))).status).toBe('in_progress');
    const resolved = await desk(() =>
      svc.resolve(sr.id, {
        resolution: 'Replaced thermostat',
        rootCause: 'Thermostat failed',
        laborHours: 1.5,
        partsUsed: [{ partNumber: 'TH-20', description: 'Thermostat', quantity: 1 }],
      }),
    );
    expect(resolved).toMatchObject({ status: 'resolved', slaStatus: 'met' });
    const reopened = await desk(() => svc.reopen(sr.id, 'Still cold on the left side'));
    expect(reopened.status).toBe('in_progress');
    await desk(() => svc.resolve(sr.id, { resolution: 'Replaced element' }));
    const closed = await desk(() => svc.close(sr.id, { customerRating: 5 }));
    expect(closed).toMatchObject({ status: 'closed', customerRating: 5 });
    await desk(() => svc.addNote(sr.id, 'Customer thanked the team'));
    const full = await desk(() => svc.findOne(sr.id));
    expect(full.history.map((h) => h.action)).toEqual([
      'created',
      'assigned',
      'started',
      'on_hold',
      'resumed',
      'resolved',
      'reopened',
      'resolved',
      'closed',
      'note_added',
    ]);
    await expect(desk(() => svc.cancel(sr.id, 'too late'))).rejects.toThrow(/Cannot cancel/);

    // Another company sees none of it.
    expect(await as(B, 'other', () => svc.findAll())).toHaveLength(0);
    await expect(as(B, 'other', () => svc.findOne(sr.id))).rejects.toThrow(/not found/);
  });

  it('uses the company SLA policy and escalates from its steps', async () => {
    await expect(
      desk(() =>
        svc.createPolicy({
          name: 'Bad',
          priority: 'critical',
          responseTimeHours: 5,
          resolutionTimeHours: 2,
        }),
      ),
    ).rejects.toThrow(/shorter/);
    const policy = await desk(() =>
      svc.createPolicy({
        name: 'Critical kitchens',
        priority: 'critical',
        responseTimeHours: 1,
        resolutionTimeHours: 4,
        escalationRules: [
          { level: 1, atPercent: 0.5, notifyTo: 'Supervisor' },
          { level: 2, atPercent: 1, notifyTo: 'Service head' },
        ],
      }),
    );
    expect(policy.slaCode).toBe('SLA-001');
    const sr = await desk(() =>
      svc.create({ customerId, subject: 'Gas leak smell', priority: 'critical' }),
    );
    expect(sr.slaPolicyId).toBe(policy.id);
    const created = new Date(sr.createdAt);
    expect(new Date(sr.slaResolutionDue!).getTime() - created.getTime()).toBe(4 * 3_600_000);

    // 2.5 h in: past half the resolution time -> level 1; the response is already late.
    const mid = await desk(() => svc.runEscalations(new Date(created.getTime() + 2.5 * 3_600_000)));
    expect(mid.escalated).toEqual([sr.requestNumber]);
    let now = await desk(() => svc.findOne(sr.id));
    expect(now).toMatchObject({ escalationLevel: 1, escalatedTo: 'Supervisor' });
    // Running again at the same time changes nothing.
    expect(
      (await desk(() => svc.runEscalations(new Date(created.getTime() + 2.5 * 3_600_000))))
        .escalated,
    ).toEqual([]);
    // 5 h in: breached -> level 2.
    await desk(() => svc.runEscalations(new Date(created.getTime() + 5 * 3_600_000)));
    now = await desk(() => svc.findOne(sr.id));
    expect(now).toMatchObject({
      escalationLevel: 2,
      escalatedTo: 'Service head',
      slaBreached: true,
    });
    expect(now.history.filter((h) => h.action === 'escalated')).toHaveLength(2);

    // Manual escalation goes one level higher.
    expect(
      (await desk(() => svc.escalate(sr.id, 'Customer called the MD', 'GM Service')))
        .escalationLevel,
    ).toBe(3);

    const dash = await desk(() => svc.slaDashboard());
    expect(dash.byPriority.critical.total).toBe(1);
    expect(dash.escalatedOpen).toBe(1);
    expect(dash.watchList.map((r) => r.id)).toContain(sr.id);
    const filtered = await desk(() => svc.findAll({ escalated: true }));
    expect(filtered.map((r) => r.id)).toEqual([sr.id]);

    // A policy in use is deactivated, not deleted.
    expect(await desk(() => svc.removePolicy(policy.id))).toMatchObject({ deactivated: true });
  });

  it('moves stored service request documents into the table', async () => {
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.service-requests', 'SR-000099', $1, $2)`,
      [
        A,
        JSON.stringify({
          id: 'SR-000099',
          requestNumber: 'SR-2025-000099',
          customerId: customerId,
          customerName: 'Harbour Grill',
          subject: 'Old ticket',
          description: 'Fryer thermostat',
          priority: 'p1_critical',
          status: 'assigned',
          channel: 'phone',
          assignedToName: 'Mani',
          responseDeadline: '2025-01-01T10:00:00.000Z',
          resolutionDeadline: '2025-01-01T14:00:00.000Z',
          createdAt: '2025-01-01T08:00:00.000Z',
        }),
      ],
    );
    const qr = ds.createQueryRunner();
    await new AfterSalesServiceRequestsTable1797437400000().up(qr);
    await qr.release();
    const [moved] = await desk(() => svc.findAll({ search: 'SR-2025-000099' }));
    expect(moved).toMatchObject({
      priority: 'critical',
      status: 'acknowledged',
      assignedTechnician: 'Mani',
      subject: 'Old ticket',
      issueDescription: 'Fryer thermostat',
      slaStatus: 'breached',
    });
    const left = await ds.query(
      `SELECT count(*)::int AS n FROM app_documents WHERE "collection" = 'after-sales.service-requests'`,
    );
    expect(left[0].n).toBe(0);
  });

  it('counts business hours when the policy says so', () => {
    // Friday 17:00 + 3 business hours (Mon-Sat 09-18) -> Saturday 11:00.
    const fri = new Date(2026, 11, 18, 17, 0, 0);
    const due = addSlaHours(fri, 3, true);
    expect([due.getDay(), due.getHours()]).toEqual([6, 11]);
    // Saturday 17:30 + 1 h -> Monday 09:30 (Sunday is off).
    const sat = new Date(2026, 11, 19, 17, 30, 0);
    const due2 = addSlaHours(sat, 1, true);
    expect([due2.getDay(), due2.getHours(), due2.getMinutes()]).toEqual([1, 9, 30]);
  });
});
