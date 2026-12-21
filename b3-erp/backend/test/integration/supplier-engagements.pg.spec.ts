import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { SupplierEngagement } from '../../src/modules/procurement/entities/supplier-engagement.entity';
import { SupplierEngagementService } from '../../src/modules/procurement/services/supplier-engagement.service';

/**
 * GAP-23 Procurement SRM: QBRs, reviews and events are scheduled, completed
 * with an outcome (reviews need a score) or cancelled, and carry action items.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'supplier_engagements_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'buyer', username: 'buyer', isSystemAdmin: false }, fn);
const buyer = <T>(fn: () => Promise<T>) => as(A, fn);

describePg('Supplier engagements', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: SupplierEngagementService;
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
      extra: { max: 4 },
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
    service = new SupplierEngagementService(ds.getRepository(SupplierEngagement));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('schedules a QBR, tracks its action items and completes it', async () => {
    await expect(
      buyer(() =>
        service.create(A, { type: 'qbr', subject: 'Q1 QBR', scheduledDate: '2027-01-15' }),
      ),
    ).rejects.toThrow(/supplier/);
    const qbr = await buyer(() =>
      service.create(A, {
        type: 'qbr',
        subject: 'Q1 QBR',
        scheduledDate: '2027-01-15',
        supplierId: 'V-1',
        supplierName: 'Steelco',
        attendees: ['Anil'],
      }),
    );
    expect(qbr).toMatchObject({ status: 'scheduled', createdBy: 'buyer' });
    await expect(buyer(() => service.complete(A, qbr.id, { outcome: ' ' }))).rejects.toThrow(
      /outcome/,
    );
    expect(
      await buyer(() => service.complete(A, qbr.id, { outcome: 'Price held for Q2' })),
    ).toMatchObject({ status: 'completed' });
    const review = await buyer(() =>
      service.create(A, {
        type: 'review',
        subject: 'H1 review',
        scheduledDate: '2027-02-01',
        supplierId: 'V-1',
      }),
    );
    await expect(buyer(() => service.complete(A, review.id, { outcome: 'Good' }))).rejects.toThrow(
      /score/,
    );
    let r = await buyer(() =>
      service.addActionItem(A, review.id, {
        text: 'Send 8D for NCR-7',
        owner: 'Steelco',
        dueDate: '2027-02-15',
      }),
    );
    expect(r.actionItems).toHaveLength(1);
    r = await buyer(() => service.setActionItem(A, review.id, r.actionItems[0].id, true));
    expect(r.actionItems[0]).toMatchObject({ done: true });
    const done = await buyer(() =>
      service.complete(A, review.id, { outcome: 'On-time delivery 94%', score: 82 }),
    );
    expect(done).toMatchObject({ status: 'completed', score: 82, completedBy: 'buyer' });
    await expect(buyer(() => service.cancel(A, review.id, 'x'))).rejects.toThrow(
      /already completed/,
    );

    expect(
      (await buyer(() => service.findAll(A, { supplierId: 'V-1', type: 'review' }))).map(
        (e) => e.id,
      ),
    ).toEqual([review.id]);
    await expect(as(B, () => service.findOne(B, review.id))).rejects.toThrow(/not found/);
  });

  it('events need no supplier and can be cancelled', async () => {
    const ev = await buyer(() =>
      service.create(A, {
        type: 'event',
        subject: 'Diverse supplier meet',
        scheduledDate: '2027-03-01',
      }),
    );
    const c = await buyer(() => service.cancel(A, ev.id, 'Venue unavailable'));
    expect(c).toMatchObject({ status: 'cancelled', cancelReason: 'Venue unavailable' });
    await expect(buyer(() => service.update(A, ev.id, { subject: 'x' }))).rejects.toThrow(
      /already cancelled/,
    );
  });
});
