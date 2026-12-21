import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { SupplierOnboardingApplication } from '../../src/modules/procurement/entities/supplier-onboarding-application.entity';
import { Vendor } from '../../src/modules/procurement/entities/vendor.entity';
import { SupplierOnboardingService } from '../../src/modules/procurement/services/supplier-onboarding.service';
import { VendorService } from '../../src/modules/procurement/services/vendor.service';

/**
 * GAP-23 Procurement: a supplier onboarding application is screened,
 * documented, verified and approved, and approval creates an active vendor
 * through the vendor service.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'supplier_onboarding_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'buyer', username: 'buyer', isSystemAdmin: false }, fn);
const buyer = <T>(fn: () => Promise<T>) => as(A, fn);

describePg('Supplier onboarding to an approved vendor', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: SupplierOnboardingService;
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
    service = new SupplierOnboardingService(
      ds.getRepository(SupplierOnboardingApplication),
      new VendorService(ds.getRepository(Vendor)),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('walks an application through every stage and creates the vendor', async () => {
    const app = await buyer(() =>
      service.create(A, {
        companyName: 'Kochi Steel Fabricators',
        contactName: 'Anil',
        email: 'anil@example.com',
        category: 'Sheet Metal',
        gstNumber: '32ABCDE1234F1Z5',
      }),
    );
    expect(app).toMatchObject({ status: 'submitted', createdBy: 'buyer' });
    expect(app.applicationNumber).toMatch(/^SOA-\d{4}-0001$/);
    const required = app.documents.filter((d) => d.required).map((d) => d.name);
    expect(required.length).toBeGreaterThan(0);

    await buyer(() => service.advance(A, app.id));
    const requested = await buyer(() =>
      service.requestDocuments(A, app.id, { message: 'Within 7 days' }),
    );
    expect(requested.status).toBe('documentation');
    expect(requested.documents.filter((d) => d.status === 'requested').map((d) => d.name)).toEqual(
      required,
    );

    await expect(buyer(() => service.advance(A, app.id))).rejects.toThrow(/not received/);
    for (const name of required) {
      await buyer(() =>
        service.updateDocument(A, app.id, { name, status: 'received', reference: `${name} #1` }),
      );
    }
    await buyer(() => service.advance(A, app.id));
    await expect(buyer(() => service.advance(A, app.id))).rejects.toThrow(/not verified/);
    for (const name of required) {
      await buyer(() => service.updateDocument(A, app.id, { name, status: 'verified' }));
    }
    await expect(buyer(() => service.advance(A, app.id))).rejects.toThrow(/risk score/);
    await buyer(() => service.update(A, app.id, { riskScore: 25 }));
    await expect(buyer(() => service.approve(A, app.id))).rejects.toThrow(/approval stage/);
    const ready = await buyer(() => service.advance(A, app.id));
    expect(ready.status).toBe('approval');

    const { application, vendor } = await buyer(() =>
      service.approve(A, app.id, 'Strategic sheet supplier'),
    );
    expect(application).toMatchObject({
      status: 'approved',
      vendorId: vendor.id,
      decidedBy: 'buyer',
    });
    expect(vendor.status).toBe('active');
    const stored = await buyer(() => ds.getRepository(Vendor).findOneByOrFail({ id: vendor.id }));
    expect(stored).toMatchObject({
      companyId: A,
      legalName: 'Kochi Steel Fabricators',
      gstNumber: '32ABCDE1234F1Z5',
      status: 'Active',
      categories: ['Sheet Metal'],
    });
    expect(stored.documents).toHaveLength(required.length);
    expect(application.history.map((h) => h.to)).toEqual([
      'submitted',
      'screening',
      'documentation',
      'verification',
      'approval',
      'approved',
    ]);

    await expect(buyer(() => service.reject(A, app.id, 'late'))).rejects.toThrow(
      /already approved/,
    );
    await expect(as(B, () => service.findOne(B, app.id))).rejects.toThrow(/not found/);
  });

  it('rejects with a reason and creates no vendor', async () => {
    const before = await buyer(() => ds.getRepository(Vendor).count());
    const app = await buyer(() =>
      service.create(A, { companyName: 'Shell Co', requiredDocuments: ['Trade licence'] }),
    );
    expect(app.documents).toEqual([{ name: 'Trade licence', required: true, status: 'pending' }]);
    await expect(buyer(() => service.reject(A, app.id, ' '))).rejects.toThrow(/reason/);
    const rejected = await buyer(() => service.reject(A, app.id, 'Failed sanctions screening'));
    expect(rejected).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Failed sanctions screening',
    });
    expect(await buyer(() => ds.getRepository(Vendor).count())).toBe(before);
    await expect(buyer(() => service.advance(A, app.id))).rejects.toThrow(/already rejected/);
  });
});
