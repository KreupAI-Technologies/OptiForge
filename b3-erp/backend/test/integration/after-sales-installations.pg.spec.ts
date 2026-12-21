import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ServiceRequestEvent } from '../../src/modules/after-sales-service/entities/service-request-event.entity';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import { SlaPolicy } from '../../src/modules/after-sales-service/entities/sla-policy.entity';
import { WarrantyRecord } from '../../src/modules/after-sales-service/entities/warranty-record.entity';
import { WarrantyClaimRecord } from '../../src/modules/after-sales-service/entities/warranty-claim-record.entity';
import { ServiceContractRecord } from '../../src/modules/after-sales-service/entities/service-contract-record.entity';
import { FieldServiceJobRecord } from '../../src/modules/after-sales-service/entities/field-service-job.entity';
import { Technician } from '../../src/modules/after-sales-service/entities/technician.entity';
import { WarrantiesService } from '../../src/modules/after-sales-service/warranties/warranties.service';
import { ServiceContractsService } from '../../src/modules/after-sales-service/service-contracts/service-contracts.service';
import { FieldServiceService } from '../../src/modules/after-sales-service/field-service/field-service.service';
import { ServiceRequestsService } from '../../src/modules/after-sales-service/service-requests/service-requests.service';
import { InstallationsTable1797470300000 } from '../../src/database/migrations/1797470300000-InstallationsTable';
import { InstallationRecord } from '../../src/modules/after-sales-service/entities/installation-record.entity';
import { InstallationsService } from '../../src/modules/after-sales-service/installations/installations.service';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';

/**
 * GAP-23 After-sales installations: survey -> schedule (ready site, free
 * lead technician) -> start -> progress -> complete (tests + serials) ->
 * handover with warranties registered; stored documents move into the
 * table; another company sees nothing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'after_sales_install_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'planner', fn);

describePg('After-sales installations', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let ws: WarrantiesService;
  let fs: FieldServiceService;
  let inst: InstallationsService;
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
    const svc = new ServiceRequestsService(
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(ServiceRequestEvent),
      ds.getRepository(SlaPolicy),
      ds.getRepository(CrmCustomer),
    );
    ws = new WarrantiesService(
      ds.getRepository(WarrantyRecord),
      ds.getRepository(WarrantyClaimRecord),
      ds.getRepository(CrmCustomer),
      ds.getRepository(ServiceRequestRecord),
    );
    const cs = new ServiceContractsService(
      ds.getRepository(ServiceContractRecord),
      ds.getRepository(CrmCustomer),
    );
    fs = new FieldServiceService(
      ds.getRepository(FieldServiceJobRecord),
      ds.getRepository(Technician),
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(CrmCustomer),
      svc,
      cs,
    );
    inst = new InstallationsService(
      ds.getRepository(InstallationRecord),
      ds.getRepository(Technician),
      ds.getRepository(FieldServiceJobRecord),
      ds.getRepository(CrmCustomer),
      ws,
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

  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  it('runs an installation from survey to handover and registers warranties', async () => {
    const tech = await desk(() => fs.createTechnician({ technicianName: 'Ravi', phone: '9000' }));
    const job = await desk(() =>
      inst.create({
        customerId,
        installationAddress: 'MG Road, Kochi',
        equipmentItems: [
          { productName: 'Combi oven', quantity: 1, warrantyMonths: 24 },
          { productName: 'Dishwasher', quantity: 1, serialNumber: 'DW-1' },
        ],
      }),
    );
    expect(job).toMatchObject({
      status: 'pending',
      totalItems: 2,
      customerName: 'Harbour Grill',
      createdBy: 'planner',
    });
    expect(job.installationNumber).toMatch(/^INS-\d{4}-00001$/);

    const slot = {
      scheduledDate: day(1),
      scheduledTimeSlot: '10:00-12:00',
      leadTechnicianId: tech.id,
    };
    await expect(desk(() => inst.schedule(job.id, slot))).rejects.toThrow(
      'Complete the site survey first',
    );
    await desk(() => inst.siteSurvey(job.id, { checks: { electrical: true, water: false } }));
    await expect(desk(() => inst.schedule(job.id, slot))).rejects.toThrow('not ready');
    await expect(
      desk(() => inst.schedule(job.id, { ...slot, overrideReadiness: true })),
    ).rejects.toThrow('reason');
    await desk(() => inst.siteSurvey(job.id, { checks: { electrical: true, water: true } }));
    const sched = await desk(() => inst.schedule(job.id, slot));
    expect(sched).toMatchObject({ status: 'scheduled', leadTechnician: 'Ravi', siteReady: true });

    // The same lead cannot take a second installation in that slot.
    const other = await desk(() =>
      inst.create({
        customerName: 'Walk-in',
        installationAddress: 'Fort Kochi',
        equipmentItems: [{ productName: 'Fryer', quantity: 1 }],
      }),
    );
    await desk(() => inst.siteSurvey(other.id, { checks: { electrical: true } }));
    await expect(desk(() => inst.schedule(other.id, slot))).rejects.toThrow('already leads');
    await expect(
      desk(() => inst.schedule(other.id, { ...slot, scheduledDate: day(-1) })),
    ).rejects.toThrow('today');

    await expect(
      desk(() => inst.complete(job.id, { installationReport: 'All done' })),
    ).rejects.toThrow('cannot be completed');
    await desk(() => inst.start(job.id));
    const prog = await desk(() =>
      inst.progress(job.id, { stepsDone: ['unpacking', 'positioning', 'functional_test'] }),
    );
    expect(prog.completionPercentage).toBe(43);
    await expect(
      desk(() =>
        inst.complete(job.id, {
          installationReport: 'All done',
          serials: [{ index: 0, serialNumber: 'CO-9' }],
        }),
      ),
    ).rejects.toThrow('functional and safety tests');
    await desk(() =>
      inst.progress(job.id, {
        stepsDone: ['unpacking', 'functional_test', 'safety_test', 'customer_training'],
      }),
    );
    await expect(
      desk(() => inst.complete(job.id, { installationReport: 'All done' })),
    ).rejects.toThrow('serial number for Combi oven');
    const done = await desk(() =>
      inst.complete(job.id, {
        installationReport: 'All done',
        serials: [{ index: 0, serialNumber: 'CO-9' }],
      }),
    );
    expect(done).toMatchObject({
      status: 'completed',
      completionPercentage: 100,
      testingDone: true,
    });

    const handed = await desk(() =>
      inst.handover(job.id, {
        signedOffBy: 'Chef Anil',
        trainingProvided: true,
        customerRating: 5,
        registerWarranties: true,
      }),
    );
    expect(handed.status).toBe('handed_over');
    expect(handed.equipmentItems.every((i) => !!i.warrantyId)).toBe(true);
    const cover = await desk(() => ws.coverage('CO-9'));
    expect(cover).toMatchObject({ covered: true });
    const w = await desk(() => ws.findOne(handed.equipmentItems[0].warrantyId!));
    expect(w.durationMonths).toBe(24);

    const stats = await desk(() => inst.statistics());
    expect(stats).toMatchObject({ total: 2, completed: 1, pending: 1, avgRating: 5 });
    expect(await as(B, 'other', () => inst.findAll())).toHaveLength(0);
  });

  it('cancels only before work starts and deletes only pending or cancelled jobs', async () => {
    const job = await desk(() =>
      inst.create({
        customerName: 'Cafe Blue',
        installationAddress: 'Ernakulam',
        equipmentItems: [{ productName: 'Range', quantity: 2 }],
      }),
    );
    const cancelled = await desk(() => inst.cancel(job.id, { reason: 'Customer postponed' }));
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      cancellationReason: 'Customer postponed',
    });
    await expect(desk(() => inst.update(job.id, { remarks: 'x' }))).rejects.toThrow(
      'cannot be edited',
    );
    await desk(() => inst.remove(job.id));
    await expect(desk(() => inst.findOne(job.id))).rejects.toThrow('not found');
  });

  it('moves stored installation documents into the table', async () => {
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.installations', 'INSTALL-000009', $1, $2)`,
      [
        A,
        JSON.stringify({
          installationNumber: 'INS-2025-00009',
          customerName: 'Harbour Grill',
          installationAddress: 'MG Road',
          equipmentModel: 'Tandoor',
          equipmentQuantity: 2,
          scheduledDate: '2025-03-01T00:00:00.000Z',
          status: 'site_survey_completed',
          teamLeaderName: 'Ravi',
        }),
      ],
    );
    // Started and completed through the old service: its own field names for the times.
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.installations', 'INSTALL-000010', $1, $2)`,
      [
        A,
        JSON.stringify({
          installationNumber: 'INS-2025-00010',
          customerName: 'Harbour Grill',
          installationAddress: 'MG Road',
          equipmentModel: 'Chiller',
          status: 'completed',
          actualStartDate: '2025-03-02T09:00:00.000Z',
          actualCompletionDate: '2025-03-03T17:30:00.000Z',
        }),
      ],
    );
    const qr = ds.createQueryRunner();
    await new InstallationsTable1797470300000().up(qr);
    await qr.release();
    const [row] = await desk(() => inst.findAll({ search: 'INS-2025-00009' }));
    expect(row).toMatchObject({
      status: 'scheduled',
      totalItems: 2,
      leadTechnician: 'Ravi',
      overdue: true,
    });
    expect(row.equipmentItems[0]).toMatchObject({ productName: 'Tandoor', quantity: 2 });
    const [done] = await desk(() => inst.findAll({ search: 'INS-2025-00010' }));
    expect(done.status).toBe('completed');
    expect(done.actualStartDate).not.toBeNull();
    expect(done.actualEndDate).not.toBeNull();
    // The source documents stay as an archive.
    const left = await ds.query(
      `SELECT count(*)::int AS n FROM app_documents WHERE "collection" = 'after-sales.installations'`,
    );
    expect(left[0].n).toBe(2);
  });
});
