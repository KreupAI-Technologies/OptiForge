import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { NCR, NCRSeverity, NCRStatus } from '../../src/modules/quality/entities/ncr.entity';
import { CAPA, CAPAStatus } from '../../src/modules/quality/entities/capa.entity';
import {
  Inspection,
  InspectionResultEnum,
  InspectionStatus,
  InspectionType,
} from '../../src/modules/quality/entities/inspection.entity';
import { NCRService } from '../../src/modules/quality/services/ncr.service';
import { CAPAService } from '../../src/modules/quality/services/capa.service';
import { InspectionService } from '../../src/modules/quality/services/inspection.service';

/**
 * GAP-23 Quality: NCR workflow stages persist (migration extends the enum),
 * CAPA and inspection numbers are generated per company, and the dashboard
 * statistics only see the signed-in company's records.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'quality_workflow_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'qa', username: 'qa.lead', isSystemAdmin: false }, fn);

describePg('Quality workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let ncrs: NCRService;
  let capas: CAPAService;
  let inspections: InspectionService;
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
        `Company ${id.slice(-2)}`,
        id,
      ]);
    }
    ncrs = new NCRService(ds.getRepository(NCR));
    capas = new CAPAService(ds.getRepository(CAPA));
    const events = {
      emitInspectionPassed: async () => undefined,
      emitInspectionFailed: async () => undefined,
    };
    inspections = new InspectionService(ds.getRepository(Inspection), events as any);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('moves an NCR through workflow stages and closes it', async () => {
    const ncr = await as(A, () =>
      ncrs.create({
        title: 'Burr on edge',
        source: 'Final inspection',
        severity: NCRSeverity.MAJOR,
        description: 'd',
        reportedBy: 'op',
      }),
    );
    expect(ncr.ncrNumber).toMatch(/^NCR-\d{4}-001$/);
    expect(
      (
        await as(A, () =>
          ncrs.assign(ncr.id, { status: NCRStatus.CONTAINMENT, assignedTo: 'Priya' }),
        )
      ).status,
    ).toBe(NCRStatus.CONTAINMENT);
    const closed = await as(A, () => ncrs.close(ncr.id, { closureNotes: 'Deburred' }));
    expect(closed).toMatchObject({
      status: NCRStatus.CLOSED,
      closedBy: 'qa.lead',
      resolution: 'Deburred',
    });
    await as(B, () =>
      ncrs.create({
        title: 'Other',
        source: 'Incoming',
        severity: NCRSeverity.MINOR,
        description: 'd',
        reportedBy: 'op',
      }),
    );
    expect(await as(A, () => ncrs.statistics())).toMatchObject({ total: 1, open: 0, closed: 1 });
    expect(await as(B, () => ncrs.statistics())).toMatchObject({ total: 1, open: 1 });
  });

  it('numbers CAPAs and inspections per company and runs their actions', async () => {
    const capa = await as(A, () =>
      capas.create({
        title: 'Deburr station',
        description: 'd',
        problemStatement: 'p',
        rootCauseAnalysis: 'Worn tool',
        actionPlan: 'Replace tool',
        targetDate: '2027-01-31',
      } as any),
    );
    expect(capa.capaNumber).toMatch(/^CAPA-\d{4}-001$/);
    await as(A, () => capas.initiate(capa.id));
    await as(A, () => capas.approve(capa.id));
    expect((await as(A, () => capas.start(capa.id))).status).toBe(CAPAStatus.IN_PROGRESS);
    expect((await as(A, () => capas.statistics())).open).toBe(1);
    expect((await as(B, () => capas.statistics())).total).toBe(0);

    const insp = await as(A, () =>
      inspections.create({
        inspectionName: 'Final check',
        inspectionType: InspectionType.FINAL,
        itemCode: 'SINK-01',
        itemName: 'Sink unit',
        lotQuantity: 10,
        sampleSize: 2,
        scheduledDate: '2026-12-20',
        workOrderNumber: 'WO-1',
      } as any),
    );
    expect(insp.inspectionNumber).toMatch(/^INS-\d{4}-0001$/);
    const done = await as(A, () =>
      inspections.recordResult(insp.id, {
        result: InspectionResultEnum.PASSED,
        acceptedQuantity: 10,
        rejectedQuantity: 0,
      }),
    );
    expect(done).toMatchObject({ status: InspectionStatus.COMPLETED, workOrderNumber: 'WO-1' });
    expect((await as(A, () => inspections.approve(insp.id, ''))).status).toBe(
      InspectionStatus.APPROVED,
    );
    expect(await as(A, () => inspections.statistics())).toMatchObject({
      totalInspections: 1,
      passRate: 100,
    });
  });
});
