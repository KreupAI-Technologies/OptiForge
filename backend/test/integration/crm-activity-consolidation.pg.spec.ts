import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ConsolidateCrmActivities1797525000000 } from '../../src/database/migrations/1797525000000-ConsolidateCrmActivities';
import { ActivityRecord } from '../../src/modules/crm/entities/activity-record.entity';
import { CrmActivityLike } from '../../src/modules/crm/entities/crm-activity-like.entity';
import { ActivityRecordService } from '../../src/modules/crm/services/activity-record.service';

/**
 * CRM activities have one store, crm_activity_records. The migration copies
 * the live rows of the legacy Prisma table crm_activities across (ids kept,
 * links mapped), once, and the activity-record service finds them by
 * opportunity, contact and customer.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'crm_activity_consolidation_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'rep', username: 'rep', isSystemAdmin: false }, fn);

describePg('CRM activity store consolidation', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ActivityRecordService;
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };
  const migrate = async () => {
    const qr = ds.createQueryRunner();
    try {
      await new ConsolidateCrmActivities1797525000000().up(qr);
    } finally {
      await qr.release();
    }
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
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    svc = new ActivityRecordService(
      ds.getRepository(ActivityRecord),
      ds.getRepository(CrmActivityLike),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('copies legacy crm_activities rows once, with their links', async () => {
    const opp = '11111111-1111-4111-8111-111111111111';
    const contact = '22222222-2222-4222-8222-222222222222';
    const legacyId = '33333333-3333-4333-8333-333333333333';
    await ds.query(
      `INSERT INTO crm_contacts (id, "firstName", "lastName", "companyId", tags, "updatedAt") VALUES ($1, 'Meera', 'Nair', $2, '{}', now())`,
      [contact, A],
    );
    await ds.query(
      `INSERT INTO crm_opportunities (id, "opportunityNumber", name, "companyId", tags, "updatedAt") VALUES ($1, 'OPP-1', 'Hotel kitchen', $2, '{}', now())`,
      [opp, A],
    );
    await ds.query(
      `INSERT INTO crm_activities (id, type, subject, description, status, priority, "startDate", "completedDate", duration,
         "opportunityId", "contactId", "customerId", "assignedToName", "nextSteps", tags, "companyId", "isActive", "createdAt", "updatedAt")
       VALUES
         ($1, 'call', 'Discovery call', 'Needs', 'completed', 'high', '2026-01-10T10:00:00Z', '2026-01-10T10:30:00Z', 30,
          $2, $3, 'cust-1', 'Sarah', 'Send proposal', '{hot,kitchen}', $4, true, '2026-01-10T09:00:00Z', now()),
         ('legacy-text-id', 'meeting', 'Site visit', NULL, 'pending', 'medium', NULL, NULL, NULL,
          NULL, NULL, 'cust-1', NULL, NULL, '{}', $4, true, now(), now()),
         ('deleted-row', 'note', 'Removed', NULL, 'pending', 'low', NULL, NULL, NULL,
          NULL, NULL, NULL, NULL, NULL, '{}', $4, false, now(), now()),
         ('other-company', 'call', 'B call', NULL, 'pending', 'low', NULL, NULL, NULL,
          NULL, NULL, NULL, NULL, NULL, '{}', $5, true, now(), now())`,
      [legacyId, opp, contact, A, B],
    );

    await migrate();
    await migrate(); // idempotent

    const all = await ds.query(`SELECT * FROM crm_activity_records ORDER BY subject`);
    expect(all.map((r: any) => r.subject)).toEqual(['B call', 'Discovery call', 'Site visit']);
    const call = all.find((r: any) => r.subject === 'Discovery call');
    expect(call).toMatchObject({
      id: legacyId,
      companyId: A,
      relatedType: 'opportunity',
      relatedId: opp,
      relatedTo: 'Hotel kitchen',
      contactId: contact,
      contactName: 'Meera Nair',
      customerId: 'cust-1',
      assignedTo: 'Sarah',
      durationMinutes: 30,
      status: 'completed',
      tags: 'hot,kitchen',
    });
    expect(call.description).toBe('Needs\n\nNext steps: Send proposal');
    expect(new Date(call.scheduledAt).toISOString()).toBe('2026-01-10T10:00:00.000Z');
    expect(call.completedAt).toBeTruthy();
    const visit = all.find((r: any) => r.subject === 'Site visit');
    expect(visit.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(visit).toMatchObject({ relatedType: 'customer', relatedId: 'cust-1' });

    // The service finds them by opportunity, contact and customer, per company.
    const byOpp = await as(A, () => svc.findAll({ relatedType: 'opportunity', relatedId: opp }));
    expect(byOpp.map((r) => r.subject)).toEqual(['Discovery call']);
    expect(byOpp[0].tags).toEqual(['hot', 'kitchen']);
    expect((await as(A, () => svc.findAll({ contactId: contact }))).map((r) => r.subject)).toEqual([
      'Discovery call',
    ]);
    const byCustomer = await as(A, () => svc.findAll({ customerId: 'cust-1' }));
    expect(byCustomer.map((r) => r.subject).sort()).toEqual(['Discovery call', 'Site visit']);
    expect(await as(B, () => svc.findAll({ customerId: 'cust-1' }))).toHaveLength(0);
  });
});
