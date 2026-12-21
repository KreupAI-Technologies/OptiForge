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
import { WarrantiesAndContractsTables1797470100000 } from '../../src/database/migrations/1797470100000-WarrantiesAndContractsTables';
import { CrmCustomer } from '../../src/modules/crm/entities/crm-customer.entity';

/**
 * GAP-23 After-sales warranties, claims and service contracts: claims only
 * inside the warranty period and limits, approval capped by coverage;
 * contracts draft -> active -> renewed, visit allowance used by field jobs;
 * another company sees nothing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'after_sales_wc_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'desk', fn);

describePg('After-sales warranties and service contracts', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: ServiceRequestsService;
  let ws: WarrantiesService;
  let cs: ServiceContractsService;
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
    ws = new WarrantiesService(
      ds.getRepository(WarrantyRecord),
      ds.getRepository(WarrantyClaimRecord),
      ds.getRepository(CrmCustomer),
      ds.getRepository(ServiceRequestRecord),
    );
    cs = new ServiceContractsService(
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

  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const monthsAgo = (n: number) => {
    const d = new Date();
    d.setMonth(d.getMonth() - n);
    return iso(d);
  };

  it('validates warranty claims against the period, limits and coverage', async () => {
    const w = await desk(() =>
      ws.create({
        customerId,
        productName: 'Combi oven',
        serialNumber: 'CO-1001',
        purchaseDate: monthsAgo(6),
        durationMonths: 12,
        coverageType: 'parts_only',
        maxClaimsAllowed: 2,
        maxClaimAmount: 1000,
      }),
    );
    expect(w).toMatchObject({
      state: 'active',
      customerName: 'Harbour Grill',
      registeredBy: 'desk',
      claimsLeft: 2,
      amountLeft: 1000,
    });
    expect(w.warrantyNumber).toMatch(/^WRN-\d{4}-00001$/);
    await expect(
      desk(() =>
        ws.create({
          customerId,
          productName: 'Combi oven',
          serialNumber: 'CO-1001',
          purchaseDate: monthsAgo(1),
          durationMonths: 12,
          coverageType: 'comprehensive',
        }),
      ),
    ).rejects.toThrow(/already covered/);

    // Failure before the warranty started.
    await expect(
      desk(() =>
        ws.createClaim(w.id, { issueDescription: 'Fan noise', failureDate: monthsAgo(8) }),
      ),
    ).rejects.toThrow(/before/);
    const claim = await desk(() =>
      ws.createClaim(w.id, {
        issueDescription: 'Fan motor failed',
        partsReplaced: [{ description: 'Fan motor', quantity: 1, unitPrice: 800 }],
        laborCost: 300,
      }),
    );
    // Parts-only coverage: labour is not covered.
    expect(claim).toMatchObject({
      status: 'submitted',
      totalClaimValue: '1100.00',
      coveredAmount: '800.00',
    });
    await desk(() =>
      ws.reviewClaim(claim.id, { rootCause: 'Bearing wear', isManufacturerDefect: true }),
    );
    await expect(desk(() => ws.approveClaim(claim.id, { approvedAmount: 900 }))).rejects.toThrow(
      /At most 800.00/,
    );
    const approved = await desk(() => ws.approveClaim(claim.id, {}));
    expect(approved).toMatchObject({
      status: 'approved',
      approvedAmount: '800.00',
      approvedBy: 'desk',
    });
    let now = await desk(() => ws.findOne(w.id));
    expect(now).toMatchObject({
      claimsUsed: 1,
      amountClaimed: '800.00',
      amountLeft: 200,
      claimsLeft: 1,
    });
    await desk(() =>
      ws.closeClaim(claim.id, { resolutionType: 'replace', resolution: 'Motor replaced' }),
    );

    // Two approvals at once against the same allowance: one at a time, never past the cap.
    const cap = await desk(() =>
      ws.create({
        customerId,
        productName: 'Fryer',
        serialNumber: 'FR-77',
        purchaseDate: monthsAgo(1),
        durationMonths: 12,
        coverageType: 'comprehensive',
        maxClaimAmount: 100,
      }),
    );
    const k1 = await desk(() =>
      ws.createClaim(cap.id, { issueDescription: 'Element A', laborCost: 100 }),
    );
    const k2 = await desk(() =>
      ws.createClaim(cap.id, { issueDescription: 'Element B', laborCost: 100 }),
    );
    const both = await Promise.allSettled([
      desk(() => ws.approveClaim(k1.id, { approvedAmount: 100 })),
      desk(() => ws.approveClaim(k2.id, { approvedAmount: 100 })),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await desk(() => ws.findOne(cap.id))).toMatchObject({
      claimsUsed: 1,
      amountClaimed: '100.00',
    });

    // Second claim: only 200 left under the cap.
    const c2 = await desk(() =>
      ws.createClaim(w.id, {
        issueDescription: 'Door seal',
        partsReplaced: [{ description: 'Seal', quantity: 1, unitPrice: 500 }],
      }),
    );
    expect((await desk(() => ws.approveClaim(c2.id, {}))).approvedAmount).toBe('200.00');
    // Claim count used up.
    await expect(desk(() => ws.createClaim(w.id, { issueDescription: 'Again' }))).rejects.toThrow(
      /none left/,
    );

    const cover = await desk(() => ws.coverage('CO-1001'));
    expect(cover).toMatchObject({ covered: false, reason: 'Claim limit reached' });

    // Expired warranty: claim refused; extension within 90 days revives it.
    const old = await desk(() =>
      ws.create({
        customerName: 'Walk-in',
        productName: 'Fryer',
        serialNumber: 'FR-9',
        purchaseDate: monthsAgo(13),
        durationMonths: 12,
        coverageType: 'comprehensive',
      }),
    );
    expect(old.state).toBe('expired');
    await expect(
      desk(() => ws.createClaim(old.id, { issueDescription: 'Thermostat' })),
    ).rejects.toThrow(/outside the warranty period/);
    const ext = await desk(() => ws.extend(old.id, { months: 12, cost: 2500 }));
    expect(ext.state).toBe('active');
    const c3 = await desk(() =>
      ws.createClaim(old.id, { issueDescription: 'Thermostat', laborCost: 400 }),
    );
    expect(c3.coveredAmount).toBe('400.00');
    expect((await desk(() => ws.rejectClaim(c3.id, 'Customer damage'))).status).toBe('rejected');
    await desk(() => ws.void(old.id, 'Unit resold abroad'));
    await expect(desk(() => ws.createClaim(old.id, { issueDescription: 'x y z' }))).rejects.toThrow(
      /void/,
    );

    now = await desk(() => ws.findOne(w.id));
    expect(now.timeline.map((e) => e.action)).toEqual([
      'registered',
      'claim_submitted',
      'claim_approved',
      'claim_submitted',
      'claim_approved',
    ]);
    expect((await desk(() => ws.findAll({ state: 'void' }))).map((x) => x.id)).toEqual([old.id]);

    // Another company sees none of it.
    expect(await as(B, 'other', () => ws.findAll())).toHaveLength(0);
    expect(await as(B, 'other', () => ws.findAllClaims())).toHaveLength(0);
    await expect(
      as(B, 'other', () => ws.createClaim(w.id, { issueDescription: 'x y z' })),
    ).rejects.toThrow(/not found/);
  });

  it('runs a contract from draft to renewal and counts covered visits', async () => {
    const c = await desk(() =>
      cs.create({
        customerId,
        contractType: 'amc',
        coverageType: 'labor_only',
        startDate: monthsAgo(11),
        durationMonths: 12,
        contractValue: 10000,
        taxPercent: 18,
        visitsIncluded: 2,
      }),
    );
    expect(c).toMatchObject({
      status: 'draft',
      state: 'draft',
      totalAmount: '11800.00',
      taxAmount: '1800.00',
    });
    expect(c.contractNumber).toMatch(/^AMC-\d{4}-0001$/);
    await expect(desk(() => cs.suspend(c.id, 'late payment'))).rejects.toThrow(/Only an active/);
    const active = await desk(() => cs.activate(c.id));
    expect(active).toMatchObject({
      status: 'active',
      approvedBy: 'desk',
      state: 'expiring',
      renewalDue: true,
    });
    await expect(desk(() => cs.update(c.id, { contractValue: 1 }))).rejects.toThrow(/fixed/);
    await expect(desk(() => cs.recordPayment(c.id, { amount: 20000 }))).rejects.toThrow(
      /Only 11800.00/,
    );
    expect((await desk(() => cs.recordPayment(c.id, { amount: 5000 }))).outstanding).toBe(6800);

    // A field visit for the customer goes under the contract; labour is covered, so a visit
    // with nothing else to charge is not billed (parts would still be).
    const job = await desk(() => fs.createJob({ customerId, scheduledDate: iso(new Date()) }));
    expect(job).toMatchObject({ contractId: c.id, isBillable: true });
    const tech = await desk(() => fs.createTechnician({ technicianName: 'Ravi', phone: '90000' }));
    await desk(() => fs.assignEngineer(job.id, { technicianId: tech.id }));
    await desk(() => fs.dispatchJob(job.id));
    await desk(() => fs.startJob(job.id));
    expect(
      (await desk(() => fs.completeJob(job.id, { workPerformed: 'Service visit' }))).billingStatus,
    ).toBe('not_billable');
    expect(await desk(() => cs.findOne(c.id))).toMatchObject({ visitsUsed: 1, visitsLeft: 1 });
    expect((await desk(() => cs.coverage(customerId))).covered).toBe(true);

    const next = await desk(() => cs.renew(c.id, { priceChangePercent: 10 }));
    expect(next).toMatchObject({
      status: 'draft',
      contractValue: '11000.00',
      totalAmount: '12980.00',
      visitsUsed: 0,
      renewedFromId: c.id,
    });
    await expect(desk(() => cs.renew(c.id, {}))).rejects.toThrow(/already drafted/);
    await desk(() => cs.activate(next.id));
    expect((await desk(() => cs.findOne(c.id))).status).toBe('renewed');
    // Renewed early: the current period still covers the customer until it ends.
    expect(await desk(() => cs.coverage(customerId))).toMatchObject({
      covered: true,
      contract: expect.objectContaining({ id: c.id }),
    });
    await expect(desk(() => cs.remove(next.id))).rejects.toThrow(/Only a draft/);
    const stats = await desk(() => cs.statistics());
    expect(stats.total).toBe(2);
    expect(await as(B, 'other', () => cs.findAll())).toHaveLength(0);
  });

  it('moves stored warranty, claim and contract documents into the tables', async () => {
    const put = (collection: string, docId: string, data: object) =>
      ds.query(
        `INSERT INTO app_documents ("collection", "docId", "companyId", "data") VALUES ($1, $2, $3, $4)`,
        [collection, docId, A, JSON.stringify(data)],
      );
    await put('after-sales.warranties', 'WARRANTY-000042', {
      warrantyNumber: 'WRN-2025-00042',
      customerName: 'Harbour Grill',
      equipmentModel: 'Dishwasher',
      equipmentSerialNumber: 'DW-42',
      startDate: '2025-01-01T00:00:00.000Z',
      endDate: '2026-01-01T00:00:00.000Z',
      durationMonths: 12,
      coverage: 'parts_and_labor',
      status: 'active',
    });
    await put('after-sales.warranty-claims', 'CLAIM-000042', {
      claimNumber: 'WCL-2025-00042',
      warrantyId: 'WARRANTY-000042',
      customerName: 'Harbour Grill',
      faultDescription: 'Pump leak',
      status: 'completed',
      totalCost: 700,
    });
    await put('after-sales.service-contracts', 'CONTRACT-000042', {
      contractNumber: 'AMC-2025-0042',
      contractType: 'amc',
      customerName: 'Harbour Grill',
      startDate: '2025-01-01T00:00:00.000Z',
      endDate: '2025-12-31T00:00:00.000Z',
      duration: 12,
      contractValue: 5000,
      partsIncluded: true,
      laborIncluded: true,
      status: 'active',
    });
    const qr = ds.createQueryRunner();
    await new WarrantiesAndContractsTables1797470100000().up(qr);
    await qr.release();
    const w = await desk(() => ws.findOne('WARRANTY-000042'));
    expect(w).toMatchObject({
      serialNumber: 'DW-42',
      coverageType: 'limited',
      productName: 'Dishwasher',
    });
    expect(w.claims.map((c) => [c.claimNumber, c.status])).toEqual([['WCL-2025-00042', 'closed']]);
    expect(await desk(() => cs.findOne('CONTRACT-000042'))).toMatchObject({
      coverageType: 'comprehensive',
      totalAmount: '5000.00',
    });
    const left = await ds.query(
      `SELECT count(*)::int AS n FROM app_documents WHERE "collection" LIKE 'after-sales.%'`,
    );
    expect(left[0].n).toBe(0);
  });
});
