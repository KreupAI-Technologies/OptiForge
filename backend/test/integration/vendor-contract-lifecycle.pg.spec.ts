import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  ContractStatus,
  VendorContract,
} from '../../src/modules/procurement/entities/vendor-contract.entity';
import { ContractService } from '../../src/modules/procurement/services/contract.service';
import { PurchaseOrder } from '../../src/modules/procurement/entities/purchase-order.entity';

/**
 * GAP-23 vendor contracts: draft -> submit -> approve/reject -> amend ->
 * renew -> terminate, and expiry of active contracts past their end date.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'vendor_contract_lifecycle_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const buyer = <T>(fn: () => Promise<T>) => as('buyer', fn);
const manager = <T>(fn: () => Promise<T>) => as('manager', fn);
const isoDay = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
};

describePg('Vendor contract lifecycle', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let contracts: ContractService;
  const events: string[] = [];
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
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        id,
        id,
      ]);
    }
    const bus = { emit: async (type: string) => void events.push(type) };
    contracts = new ContractService(
      bus as any,
      ds.getRepository(VendorContract),
      ds.getRepository(PurchaseOrder),
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const draft = (startOffset = -10, endOffset = 365) =>
    buyer(() =>
      contracts.create({
        title: 'Annual steel supply',
        vendorId: 'V1',
        vendorName: 'Alpha Steels',
        startDate: isoDay(startOffset),
        endDate: isoDay(endOffset),
        totalValue: 100000,
        currency: 'INR',
        department: 'Production',
      }),
    );

  it('runs draft -> approve -> amend -> renew -> terminate', async () => {
    const c = await draft();
    expect(c).toMatchObject({
      status: ContractStatus.DRAFT,
      createdBy: 'buyer',
      department: 'Production',
    });
    expect(c.contractNumber).toMatch(/^CTR-/);

    await expect(
      buyer(() =>
        contracts.create({
          title: 'x',
          vendorId: 'V1',
          vendorName: 'A',
          startDate: isoDay(5),
          endDate: isoDay(1),
        }),
      ),
    ).rejects.toThrow(/end date must be after/);

    const edited = await buyer(() => contracts.update(c.id, { title: 'Annual steel supply 2027' }));
    expect(edited.title).toBe('Annual steel supply 2027');

    await buyer(() => contracts.submitForApproval(c.id));
    await expect(buyer(() => contracts.update(c.id, { title: 'no' }))).rejects.toThrow(
      /Only a draft/,
    );
    // The drafter cannot approve their own contract.
    await expect(buyer(() => contracts.approve(c.id))).rejects.toThrow(/cannot approve/);

    const back = await manager(() => contracts.reject(c.id, 'Add the SLA'));
    expect(back.status).toBe(ContractStatus.DRAFT);
    await buyer(() => contracts.submitForApproval(c.id));
    const active = await manager(() => contracts.approve(c.id, 'OK'));
    expect(active).toMatchObject({ status: ContractStatus.ACTIVE, approvedBy: 'manager' });
    await expect(buyer(() => contracts.delete(c.id))).rejects.toThrow(/Only a draft/);

    const amended = await buyer(() =>
      contracts.amend(c.id, {
        amendmentType: 'value',
        description: 'Added 316 grade',
        newValue: 125000,
      }),
    );
    expect(Number(amended.totalValue)).toBe(125000);

    await expect(buyer(() => contracts.renew(c.id, { newEndDate: isoDay(100) }))).rejects.toThrow(
      /after the current end date/,
    );
    const renewed = await buyer(() =>
      contracts.renew(c.id, { newEndDate: isoDay(730), newValue: 250000 }),
    );
    expect(renewed.status).toBe(ContractStatus.ACTIVE);
    expect(renewed.endDate.toISOString().slice(0, 10)).toBe(isoDay(730));

    const ended = await buyer(() =>
      contracts.terminate(c.id, {
        reason: 'Vendor quality failures',
        terminationType: 'breach',
        penaltyAmount: 5000,
      }),
    );
    expect(ended).toMatchObject({
      status: ContractStatus.TERMINATED,
      terminationReason: 'Vendor quality failures',
    });
    await expect(buyer(() => contracts.renew(c.id, { newEndDate: isoDay(900) }))).rejects.toThrow(
      /active or expired/,
    );

    const history = (await buyer(() => contracts.findOne(c.id))).lifecycleHistory!.map(
      (e) => e.action,
    );
    expect(history).toEqual([
      'created',
      'submitted',
      'rejected',
      'submitted',
      'approved',
      'amended',
      'renewed',
      'terminated',
    ]);
    expect(events.length).toBeGreaterThanOrEqual(6); // created, submitted x2, approved, renewed, terminated
  });

  it('expires active contracts past their end date, and an expired one can be renewed', async () => {
    const c = await draft(-400, 30);
    await buyer(() => contracts.submitForApproval(c.id));
    await manager(() => contracts.approve(c.id));
    // Its end date passes.
    await ds.query(
      `UPDATE vendor_contracts SET "endDate" = now() - interval '2 days' WHERE id = $1`,
      [c.id],
    );

    // Another company's list does not touch it.
    await as('other', () => contracts.findAll(), B);
    expect((await buyer(() => contracts.findOne(c.id))).status).toBe(ContractStatus.ACTIVE);

    // The nightly sweep (no tenant context) expires it.
    expect(await contracts.expireDueContracts()).toBeGreaterThanOrEqual(1);
    const expired = await buyer(() => contracts.findOne(c.id));
    expect(expired.status).toBe(ContractStatus.EXPIRED);
    expect(expired.lifecycleHistory!.at(-1)!.action).toBe('expired');
    await expect(
      buyer(() => contracts.amend(c.id, { amendmentType: 'terms', description: 'x' })),
    ).rejects.toThrow(/active/);

    const renewed = await buyer(() => contracts.renew(c.id, { newEndDate: isoDay(200) }));
    expect(renewed.status).toBe(ContractStatus.ACTIVE);

    // A list read expires due contracts of the caller's company too.
    await ds.query(
      `UPDATE vendor_contracts SET "endDate" = now() - interval '1 day' WHERE id = $1`,
      [c.id],
    );
    const list = await buyer(() => contracts.findAll({ status: ContractStatus.EXPIRED }));
    expect(list.map((x) => x.id)).toContain(c.id);
    await expect(as('other', () => contracts.findOne(c.id), B)).rejects.toThrow(/not found/);
  });
});
