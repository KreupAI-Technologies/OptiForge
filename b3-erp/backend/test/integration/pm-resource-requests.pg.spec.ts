import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PmResourceRequest } from '../../src/modules/project-management/entities/pm-resource-request.entity';
import { PmResourceAllocationEntity } from '../../src/modules/project-management/entities/pm-resource-allocation.entity';
import { PmResourceRequestsService } from '../../src/modules/project-management/services/pm-resource-requests.service';
import { PmResourceAllocationsService } from '../../src/modules/project-management/services/pm-resource-allocations.service';

/**
 * GAP-23 Projects: a resource request is raised (pending), approved by another
 * user into a resource allocation or rejected with a reason; overlapping
 * allocations of one resource show up as conflicts until resolved or accepted.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'pm_b_resource_requests_it';
const A = '00000000-0000-4000-8000-0000000000b1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);

describePg('Project resource requests and conflicts', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let requests: PmResourceRequestsService;
  let allocations: PmResourceAllocationsService;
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
    requests = new PmResourceRequestsService(ds.getRepository(PmResourceRequest));
    allocations = new PmResourceAllocationsService(ds.getRepository(PmResourceAllocationEntity));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('request, reject, approve into an allocation', async () => {
    const r1 = await as('lead', () =>
      requests.create({
        projectId: 'p1',
        projectName: 'Harbour Grill kitchen',
        resourceType: 'Installer',
        role: 'Installation Lead',
        quantity: 1,
        startDate: '2026-03-01',
        endDate: '2026-03-20',
        allocationPercentage: 80,
        priority: 'High',
        status: 'approved',
        requestedBy: 'someone-else',
      }),
    );
    expect(r1).toMatchObject({
      status: 'pending',
      requestedBy: 'lead',
      priority: 'high',
      companyId: A,
    });

    await expect(
      as('lead', () => requests.approve(r1.id, { resourceName: 'Suresh' })),
    ).rejects.toThrow(/cannot approve a record that you raised/);

    const approved = await as('pm', () =>
      requests.approve(r1.id, { resourceName: 'Suresh Patel' }),
    );
    expect(approved).toMatchObject({
      status: 'approved',
      approvedBy: 'pm',
      resourceName: 'Suresh Patel',
    });
    const alloc = await as('pm', () => allocations.findOne(approved.allocationId));
    expect(alloc).toMatchObject({
      resourceName: 'Suresh Patel',
      projectId: 'p1',
      projectName: 'Harbour Grill kitchen',
      startDate: '2026-03-01',
      endDate: '2026-03-20',
      allocation: 80,
      status: 'active',
      requestId: r1.id,
      companyId: A,
    });
    await expect(as('pm', () => requests.reject(r1.id, 'late'))).rejects.toThrow(
      /Only a pending request/,
    );

    const r2 = await as('lead', () => requests.create({ resourceType: 'Welder', priority: 'low' }));
    const rejected = await as('pm', () => requests.reject(r2.id, 'No budget'));
    expect(rejected).toMatchObject({
      status: 'rejected',
      rejectedBy: 'pm',
      rejectionReason: 'No budget',
    });
    expect((await as('pm', () => requests.findAll({ status: 'pending' }))).length).toBe(0);
    // Another company sees none of it.
    expect(await as('x', () => requests.findAll(), B)).toEqual([]);
  });

  it('detects, resolves and acknowledges over-allocation', async () => {
    const other = await as('pm', () =>
      allocations.create({
        resourceName: 'Suresh Patel',
        projectName: 'Lake Cafe',
        startDate: '2026-03-15',
        endDate: '2026-03-31',
        allocation: 50,
      }),
    );
    let conflicts = await as('pm', () => allocations.conflicts());
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({
      resource: 'Suresh Patel',
      overlapStart: '2026-03-15',
      overlapEnd: '2026-03-20',
      totalAllocation: 130,
      severity: 'Medium',
      projects: ['Harbour Grill kitchen', 'Lake Cafe'],
    });
    expect(await as('x', () => allocations.conflicts(), B)).toEqual([]);

    // Reschedule the second booking after the first: conflict gone.
    await as('pm', () => allocations.update(other.id, { startDate: '2026-03-21' }));
    expect(await as('pm', () => allocations.conflicts())).toHaveLength(0);

    // Overlap again, then accept it as intended.
    await as('pm', () => allocations.update(other.id, { startDate: '2026-03-10' }));
    conflicts = await as('pm', () => allocations.conflicts());
    expect(conflicts).toHaveLength(1);
    const [a, b] = conflicts[0].allocations;
    await as('pm', () => allocations.acknowledgeConflict(a.id, b.id));
    expect(await as('pm', () => allocations.conflicts())).toHaveLength(0);
    expect(await as('pm', () => allocations.conflicts(true))).toHaveLength(1);

    await expect(
      as('pm', () => allocations.update(other.id, { endDate: '2026-01-01' })),
    ).rejects.toThrow(/before startDate/);
  });

  it('resolves a cumulative over-allocation by splitting against all the other bookings', async () => {
    const book = (projectName: string, startDate: string, endDate: string) =>
      as('pm', () =>
        allocations.create({
          resourceName: 'Kavya Rao',
          projectName,
          startDate,
          endDate,
          allocation: 40,
        }),
      );
    await book('Alpha', '2026-05-01', '2026-05-31');
    const second = await book('Beta', '2026-05-05', '2026-06-10');
    const third = await book('Gamma', '2026-05-10', '2026-05-20');
    const kavya = async () =>
      (await as('pm', () => allocations.conflicts())).filter((c) => c.resource === 'Kavya Rao');
    const [c] = await kavya();
    expect(c).toMatchObject({
      totalAllocation: 120,
      overlapStart: '2026-05-10',
      overlapEnd: '2026-05-20',
    });
    expect(c.allocations.map((x) => x.id).sort()).toEqual(
      [second.id, third.id, c.allocations.find((x) => x.projectName === 'Alpha')!.id].sort(),
    );

    // Splitting against only the first booking (100 - 40 = 60% on the second) makes it worse.
    await as('pm', () => allocations.update(second.id, { allocation: 60 }));
    expect((await kavya())[0]?.totalAllocation).toBe(140);
    await as('pm', () => allocations.update(second.id, { allocation: 40 }));

    // The latest booking cut to what the other two leave (100 - 80 = 20%): resolved.
    await as('pm', () => allocations.update(third.id, { allocation: 20 }));
    expect(await kavya()).toHaveLength(0);
  });
});
