import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { ServiceRequestEvent } from '../../src/modules/after-sales-service/entities/service-request-event.entity';
import { ServiceRequestRecord } from '../../src/modules/after-sales-service/entities/service-request-record.entity';
import { SlaPolicy } from '../../src/modules/after-sales-service/entities/sla-policy.entity';
import { FieldServiceJobRecord } from '../../src/modules/after-sales-service/entities/field-service-job.entity';
import { ServiceContractRecord } from '../../src/modules/after-sales-service/entities/service-contract-record.entity';
import { ServiceContractsService } from '../../src/modules/after-sales-service/service-contracts/service-contracts.service';
import { Technician } from '../../src/modules/after-sales-service/entities/technician.entity';
import {
  FieldServiceService,
  planRoute,
} from '../../src/modules/after-sales-service/field-service/field-service.service';
import { ServiceRequestsService } from '../../src/modules/after-sales-service/service-requests/service-requests.service';
import { FieldServiceJobsTable1797470000000 } from '../../src/database/migrations/1797470000000-FieldServiceJobsTable';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';

/**
 * GAP-23 After-sales field service: jobs in field_service_jobs, technicians in
 * technicians; assign (slot clash, daily limit) -> dispatch -> start ->
 * complete drives the linked service request; routes are planned per day;
 * another company sees nothing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'after_sales_fs_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'desk', fn);

describePg('After-sales field service dispatch and routing', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ServiceRequestsService;
  let fs: FieldServiceService;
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
    fs = new FieldServiceService(
      ds.getRepository(FieldServiceJobRecord),
      ds.getRepository(Technician),
      ds.getRepository(ServiceRequestRecord),
      ds.getRepository(CrmCustomer),
      svc,
      new ServiceContractsService(
        ds.getRepository(ServiceContractRecord),
        ds.getRepository(CrmCustomer),
      ),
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

  const tomorrow = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  };

  it('books, dispatches and completes a visit for a service request', async () => {
    const ravi = await desk(() =>
      fs.createTechnician({
        technicianName: 'Ravi',
        phone: '90000 00001',
        skills: ['repair'],
        serviceAreas: ['Kochi'],
        baseLocation: '9.97,76.28',
        maxJobsPerDay: 2,
      }),
    );
    const anu = await desk(() =>
      fs.createTechnician({
        technicianName: 'Anu',
        phone: '90000 00002',
        baseLocation: '10.5,76.2',
      }),
    );
    expect(ravi.technicianCode).toBe('TECH-0001');

    const sr = await desk(() =>
      svc.create({ customerId, subject: 'Oven not heating', priority: 'high' }),
    );
    const day = tomorrow();
    const job = await desk(() =>
      fs.createJob({
        serviceRequestId: sr.id,
        scheduledDate: day,
        scheduledTimeSlot: '10:00-12:00',
        city: 'Kochi',
        gpsCoordinates: '9.98,76.29',
      }),
    );
    expect(job).toMatchObject({
      status: 'scheduled',
      customerName: 'Harbour Grill',
      serviceAddress: 'Kochi',
      priority: 'high',
      createdBy: 'desk',
    });
    // The booked day comes back as that day, whatever the server's time zone.
    expect(job.scheduledDate).toBe(day);
    expect((await desk(() => fs.findOneJob(job.id))).scheduledDate).toBe(day);
    expect(job.jobNumber).toMatch(/^FSJ-\d{4}-00001$/);

    // Ravi is the better match: skill, area, nearest.
    const sugg = await desk(() => fs.suggestTechnicians(job.id));
    expect(sugg[0].technicianId).toBe(ravi.id);
    expect(sugg[0].reasons).toContain('covers Kochi');

    await expect(desk(() => fs.dispatchJob(job.id))).rejects.toThrow(/Cannot dispatch/);
    const assigned = await desk(() => fs.assignEngineer(job.id, { technicianId: ravi.id }));
    expect(assigned).toMatchObject({ status: 'assigned', technicianName: 'Ravi' });
    // The request is assigned (and acknowledged) too.
    expect(await desk(() => svc.findOne(sr.id))).toMatchObject({
      status: 'acknowledged',
      assignedTechnician: 'Ravi',
    });

    // Same slot clash, then the daily limit.
    const clash = await desk(() =>
      fs.createJob({
        customerId,
        scheduledDate: day,
        scheduledTimeSlot: '10:00-12:00',
        gpsCoordinates: '9.99,76.30',
      }),
    );
    await expect(
      desk(() => fs.assignEngineer(clash.id, { technicianId: ravi.id })),
    ).rejects.toThrow(/already has FSJ/);
    await desk(() =>
      fs.rescheduleJob(clash.id, { scheduledDate: day, scheduledTimeSlot: '08:00-10:00' }),
    );
    await desk(() => fs.assignEngineer(clash.id, { technicianId: ravi.id }));
    // Booking straight onto a full day fails as a whole: no job is left behind.
    const before = (await desk(() => fs.findAllJobs({}))).length;
    await expect(
      desk(() =>
        fs.createJob({
          customerName: 'Walk-in',
          serviceAddress: 'Aluva',
          scheduledDate: day,
          scheduledTimeSlot: '16:00-18:00',
          technicianId: ravi.id,
        }),
      ),
    ).rejects.toThrow(/limit 2/);
    expect((await desk(() => fs.findAllJobs({}))).length).toBe(before);
    const third = await desk(() =>
      fs.createJob({
        customerName: 'Walk-in',
        serviceAddress: 'Aluva',
        scheduledDate: day,
        scheduledTimeSlot: '14:00-16:00',
      }),
    );
    await expect(
      desk(() => fs.assignEngineer(third.id, { technicianId: ravi.id })),
    ).rejects.toThrow(/limit 2/);
    await desk(() => fs.assignEngineer(third.id, { technicianId: anu.id }));

    // Route: earlier slot first, then the later one.
    const route = await desk(() => fs.optimizeRoute(ravi.id, day));
    expect(route.stops.map((s) => s.job.id)).toEqual([clash.id, job.id]);
    expect(route.totalKm).toBeGreaterThan(0);
    const board = await desk(() => fs.dispatchBoard(day));
    expect(board.technicians.find((t) => t.id === ravi.id)!.load).toBe(2);

    expect((await desk(() => fs.dispatchJob(job.id))).status).toBe('dispatched');
    const onTheWay = (await desk(() => fs.listTechnicians())).find((t) => t.id === ravi.id)!;
    expect(onTheWay.availabilityStatus).toBe('en_route');
    await expect(
      desk(() => fs.setTechnicianStatus(ravi.id, { availabilityStatus: 'off_duty' })),
    ).rejects.toThrow(/in the field/);
    expect((await desk(() => fs.startJob(job.id, '9.98,76.29'))).status).toBe('in_progress');
    expect((await desk(() => svc.findOne(sr.id))).status).toBe('in_progress');

    await expect(desk(() => fs.cancelJob(job.id, 'no longer needed'))).rejects.toThrow(
      /Cannot cancel/,
    );
    const done = await desk(() =>
      fs.completeJob(job.id, {
        workPerformed: 'Replaced thermostat',
        partsUsed: [
          { partNumber: 'TH-20', description: 'Thermostat', quantity: 2, unitPrice: 450 },
        ],
        laborHours: 1.5,
        laborRate: 600,
        travelCost: 100,
        customerSignature: 'Chef Joseph',
        customerRating: 5,
      }),
    );
    expect(done).toMatchObject({
      status: 'completed',
      partsCost: '900.00',
      laborCost: '900.00',
      totalCost: '1900.00',
      firstTimeFix: true,
      billingStatus: 'to_invoice',
    });
    expect(done.timeline.map((e) => e.action)).toEqual([
      'created',
      'assigned',
      'dispatched',
      'started',
      'completed',
    ]);
    expect(done.timeline.every((e) => e.by === 'desk')).toBe(true);
    const resolved = await desk(() => svc.findOne(sr.id));
    expect(resolved.status).toBe('resolved');
    expect(resolved.resolution).toContain('Replaced thermostat');
    const perf = await desk(() => fs.technicianPerformance(ravi.id));
    expect(perf).toMatchObject({ completed: 1, firstTimeFixRate: 100, averageRating: 5 });
    expect(perf.technician.availabilityStatus).toBe('available');

    const stats = await desk(() => fs.getStatistics());
    expect(stats).toMatchObject({ completed: 1, toInvoice: 1, revenueToInvoice: '1900.00' });

    // Another company sees none of it.
    expect(await as(B, 'other', () => fs.findAllJobs())).toHaveLength(0);
    expect(await as(B, 'other', () => fs.listTechnicians())).toHaveLength(0);
    await expect(as(B, 'other', () => fs.findOneJob(job.id))).rejects.toThrow(/not found/);
    await expect(
      as(B, 'other', () => fs.assignEngineer(third.id, { technicianId: anu.id })),
    ).rejects.toThrow(/not found/);
  });

  it('plans a route by slot, then nearest stop', () => {
    const stops = [
      { id: 'far', gpsCoordinates: '10.5,76.5', scheduledTimeSlot: '10:00-12:00' },
      { id: 'near', gpsCoordinates: '10.01,76.01', scheduledTimeSlot: '10:00-12:00' },
      { id: 'early', gpsCoordinates: '11,77', scheduledTimeSlot: '08:00-10:00' },
      { id: 'nogps', gpsCoordinates: null, scheduledTimeSlot: '10:00-12:00' },
    ];
    const plan = planRoute({ lat: 10, lng: 76 }, stops);
    expect(plan.map((p) => p.stop.id)).toEqual(['early', 'far', 'near', 'nogps']);
    expect(plan[3].legKm).toBeNull();
  });

  it('moves stored field service job documents into the table', async () => {
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.field-service-jobs', 'FSJ-000007', $1, $2)`,
      [
        A,
        JSON.stringify({
          id: 'FSJ-000007',
          jobNumber: 'FS-2025-000007',
          customerName: 'Harbour Grill',
          serviceAddress: 'Kochi',
          problemDescription: 'Fryer check',
          priority: 'P1 - Critical',
          status: 'en_route',
          assignedEngineerName: 'Mani',
          scheduledDate: '2025-01-02T00:00:00.000Z',
          estimatedDuration: 2,
        }),
      ],
    );
    // A completed job whose report went through submitServiceReport: the work description
    // lived on the report, the costs and sign-off too.
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.field-service-jobs', 'FSJ-000008', $1, $2)`,
      [
        A,
        JSON.stringify({
          id: 'FSJ-000008',
          jobNumber: 'FS-2025-000008',
          customerName: 'Harbour Grill',
          serviceAddress: 'Kochi',
          status: 'completed',
          workPerformed: '',
          serviceReport: { workPerformed: 'Replaced igniter' },
          partsUsed: [{ partId: 'IG-1', partName: 'Igniter', quantity: 2, cost: 250 }],
          partsCost: 500,
          laborHours: 2,
          laborCost: 800,
          totalCost: 1300,
        }),
      ],
    );
    await ds.query(
      `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ('after-sales.service-reports', 'SR-000001', $1, $2)`,
      [
        A,
        JSON.stringify({
          id: 'SR-000001',
          fieldServiceJobId: 'FSJ-000008',
          workDescription: 'Replaced igniter',
          customerSignature: 'Chef Joseph',
          signedDate: '2025-01-03T10:00:00.000Z',
        }),
      ],
    );
    const qr = ds.createQueryRunner();
    await new FieldServiceJobsTable1797470000000().up(qr);
    await qr.release();
    const [served] = await desk(() => fs.findAllJobs({ search: 'FS-2025-000008' }));
    expect(served).toMatchObject({
      status: 'completed',
      workPerformed: 'Replaced igniter',
      partsCost: '500.00',
      laborCost: '800.00',
      totalCost: '1300.00',
      customerSignature: 'Chef Joseph',
      partsUsed: [{ partNumber: 'IG-1', description: 'Igniter', quantity: 2, unitPrice: 250 }],
    });
    expect(JSON.parse(served.jobReport!)).toMatchObject({ id: 'SR-000001' });
    const [moved] = await desk(() => fs.findAllJobs({ search: 'FS-2025-000007' }));
    expect(moved).toMatchObject({
      priority: 'critical',
      status: 'dispatched',
      technicianName: 'Mani',
      estimatedDuration: 120,
      workDescription: 'Fryer check',
    });
    expect(moved.technicianId).toBeTruthy();
    // The source documents stay as an archive.
    const left = await ds.query(
      `SELECT count(*)::int AS n FROM app_documents WHERE "collection" = 'after-sales.field-service-jobs'`,
    );
    expect(left[0].n).toBe(2);
  });
});
