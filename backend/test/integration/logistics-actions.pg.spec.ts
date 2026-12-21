import 'reflect-metadata';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { AppDocument, AppDocumentCounter, DocumentStore } from '../../src/common/persistence';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { FreightCharge } from '../../src/modules/logistics/entities';
import { FreightChargeService } from '../../src/modules/logistics/services/freight-charge.service';
import { GatePassService } from '../../src/modules/logistics/services/gate-pass.service';

/**
 * GAP-23 Logistics: freight quotes are approved by someone other than the
 * person who raised them, and the gate-pass register lists what was issued.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'misc_logistics_it';
const A = '00000000-0000-4000-8000-0000000000a1';

const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);

describePg('Logistics actions', () => {
  jest.setTimeout(600_000);
  let admin: DataSource;
  let ds: DataSource;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
    });
    await ds.initialize();
    await ds.runMigrations();
  });

  afterAll(async () => {
    await ds?.destroy();
    await admin?.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin?.destroy();
  });

  it('approves a freight charge once, and never by the person who raised it', async () => {
    const repo = ds.getRepository(FreightCharge);
    const charge = await repo.save(
      repo.create({
        chargeType: 'Base Freight' as any,
        chargeName: 'Carrier quote',
        baseAmount: 1000,
        totalAmount: 1180,
        createdBy: 'alice',
        companyId: A,
      } as any),
    );
    const svc = new FreightChargeService(repo);
    const id = (charge as unknown as FreightCharge).id;

    // The carrier's bill: variance = billed - expected.
    const billed = (await as('alice', () =>
      svc.recordBill(id, {
        invoiceNumber: ' CAR-9 ',
        invoiceDate: '2026-12-01',
        billedAmount: 1300,
      }),
    )) as unknown as FreightCharge;
    expect(billed).toMatchObject({ invoiceNumber: 'CAR-9', updatedBy: 'alice' });
    expect(Number(billed.actualAmount)).toBe(1300);
    expect(Number(billed.variance)).toBe(120);

    await expect(as('alice', () => svc.approve(id))).rejects.toBeInstanceOf(ForbiddenException);
    const approved = (await as('bob', () => svc.approve(id))) as unknown as FreightCharge;
    expect(approved.isApproved).toBe(true);
    expect(approved.approvedBy).toBe('bob');
    expect(approved.approvedAt).toBeTruthy();
    await expect(as('carol', () => svc.approve(id))).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      as('carol', () => svc.recordBill(id, { invoiceNumber: 'CAR-9', billedAmount: 1 })),
    ).rejects.toThrow(/already approved/);
    await expect(
      as('alice', () =>
        svc.create({
          chargeType: 'Toll' as any,
          chargeName: 'x',
          baseAmount: 1,
          transportCompanyId: '00000000-0000-0000-0000-000000000000',
        } as any),
      ),
    ).rejects.toThrow(/Unknown carrier/);
  });

  it('lists issued gate passes newest first and rejects incomplete ones', async () => {
    const store = new DocumentStore(
      ds.getRepository(AppDocument),
      ds.getRepository(AppDocumentCounter),
    );
    const svc = new GatePassService(store);
    await as('guard', async () => {
      const first = await svc.createGatePass({
        type: 'returnable',
        referenceId: '',
        vehicleNumber: 'KA01',
        driverName: 'Ravi',
        items: [],
        issuedBy: 'guard',
      });
      const second = await svc.createGatePass({
        type: 'non-returnable',
        referenceId: 'SHP-2',
        vehicleNumber: 'KA02',
        driverName: 'Anil',
        items: [],
        issuedBy: 'guard',
      });
      const list = await svc.listGatePasses();
      expect(list.map((p) => p.id)).toEqual([second.id, first.id]);
      await expect(
        svc.createGatePass({
          type: 'returnable',
          referenceId: '',
          vehicleNumber: ' ',
          driverName: 'X',
          items: [],
          issuedBy: 'guard',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        svc.createGatePass({
          type: 'loan' as any,
          referenceId: '',
          vehicleNumber: 'KA03',
          driverName: 'X',
          items: [],
          issuedBy: 'guard',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
