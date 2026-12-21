import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ProcurementInspection } from '../../src/modules/procurement/entities/procurement-inspection.entity';
import { ProcurementInspectionTemplate } from '../../src/modules/procurement/entities/procurement-inspection-template.entity';
import { ProcurementNcr } from '../../src/modules/procurement/entities/procurement-ncr.entity';
import { ProcurementQualityService } from '../../src/modules/procurement/services/procurement-quality.service';

/**
 * GAP-23 Procurement quality: a supplier NCR raised from a rejected inspection
 * runs open -> investigating -> capa -> verification -> closed, each step
 * needing its evidence, and is scoped to its company.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'supplier_ncr_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const qa = <T>(fn: () => Promise<T>) => as(A, 'qa', fn);

describePg('Supplier NCR lifecycle', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let service: ProcurementQualityService;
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
    service = new ProcurementQualityService(
      ds.getRepository(ProcurementInspection),
      ds.getRepository(ProcurementInspectionTemplate),
      ds.getRepository(ProcurementNcr),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('raises an NCR from a rejected inspection and takes it to closure', async () => {
    const inspection = await qa(() =>
      service.createInspection(A, {
        poNumber: 'PO-77',
        supplier: 'Steelco',
        supplierId: 'V-1',
        quantity: 40,
      }),
    );
    await qa(() =>
      service.rejectInspection(A, inspection.id, {
        rejectionReason: 'Sheet thickness 1.1mm, spec 1.2mm',
      }),
    );

    const ncr = await qa(() =>
      service.createNcr(A, {
        title: 'Undersize sheet',
        severity: 'major',
        inspectionId: inspection.id,
        quantityAffected: 40,
        containmentAction: 'Lot quarantined in bay 3',
      }),
    );
    expect(ncr).toMatchObject({
      status: 'open',
      supplier: 'Steelco',
      supplierId: 'V-1',
      raisedBy: 'qa',
    });
    expect(ncr.ncrNumber).toMatch(/^NCR-\d{4}-000001$/);
    expect(ncr.history).toHaveLength(1);

    await expect(qa(() => service.transitionNcr(A, ncr.id, { status: 'closed' }))).rejects.toThrow(
      /cannot move from open to closed/,
    );
    await qa(() => service.transitionNcr(A, ncr.id, { status: 'investigating' }));
    await expect(qa(() => service.transitionNcr(A, ncr.id, { status: 'capa' }))).rejects.toThrow(
      /root cause/,
    );
    await qa(() =>
      service.transitionNcr(A, ncr.id, {
        status: 'capa',
        rootCause: 'Mill rolled to wrong gauge',
        disposition: 'return_to_supplier',
      }),
    );
    await expect(
      qa(() => service.transitionNcr(A, ncr.id, { status: 'verification' })),
    ).rejects.toThrow(/corrective action/);
    await qa(() =>
      service.updateNcr(A, ncr.id, { correctiveAction: 'Supplier added gauge check at slitting' }),
    );
    await qa(() => service.transitionNcr(A, ncr.id, { status: 'verification' }));

    // The fix did not hold on the next lot: back to capa, then verified.
    await qa(() =>
      service.transitionNcr(A, ncr.id, { status: 'capa', notes: 'Lot 2 also undersize' }),
    );
    await qa(() => service.transitionNcr(A, ncr.id, { status: 'verification' }));
    await expect(qa(() => service.transitionNcr(A, ncr.id, { status: 'closed' }))).rejects.toThrow(
      /verified/,
    );
    const closed = await qa(() =>
      service.transitionNcr(A, ncr.id, { status: 'closed', verificationNotes: '3 lots in spec' }),
    );
    expect(closed).toMatchObject({
      status: 'closed',
      closedBy: 'qa',
      disposition: 'return_to_supplier',
      rootCause: 'Mill rolled to wrong gauge',
    });
    expect(closed.closedAt).toBeTruthy();
    expect(closed.history.map((h) => h.to)).toEqual([
      'open',
      'investigating',
      'capa',
      'verification',
      'capa',
      'verification',
      'closed',
    ]);
    await expect(qa(() => service.updateNcr(A, ncr.id, { title: 'x' }))).rejects.toThrow(
      /no longer be edited/,
    );
    await expect(
      qa(() => service.transitionNcr(A, ncr.id, { status: 'cancelled', notes: 'x' })),
    ).rejects.toThrow();

    // Filter by supplier, and another company sees nothing.
    expect((await qa(() => service.findNcrs(A, { supplierId: 'V-1' }))).map((n) => n.id)).toEqual([
      ncr.id,
    ]);
    await expect(as(B, 'other', () => service.findNcr(B, ncr.id))).rejects.toThrow(/not found/);
  });

  it('cancelling needs a reason', async () => {
    const ncr = await qa(() => service.createNcr(A, { title: 'Label missing', supplier: 'Boxco' }));
    expect(ncr.ncrNumber).toMatch(/000002$/);
    await expect(
      qa(() => service.transitionNcr(A, ncr.id, { status: 'cancelled' })),
    ).rejects.toThrow(/reason/);
    const cancelled = await qa(() =>
      service.transitionNcr(A, ncr.id, { status: 'cancelled', notes: 'Raised in error' }),
    );
    expect(cancelled).toMatchObject({ status: 'cancelled', closedBy: 'qa' });
  });
});
