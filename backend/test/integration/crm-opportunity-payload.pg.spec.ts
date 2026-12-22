import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { validatePrismaBody } from '../../src/common/validation/prisma-body.pipe';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { CrmCampaign } from '../../src/modules/crm/entities/crm-campaign.entity';
import { CrmMastersService } from '../../src/modules/crm/crm-masters.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * The opportunity pages post `customerName` / `ownerName` (mapped from the
 * page's account / owner); the CrmOpportunity body pipe keeps them and the
 * opportunity is saved with them. `account` / `owner` would be dropped.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'crm_opportunity_payload_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const rep = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'rep', username: 'rep', isSystemAdmin: false }, fn);

describePg('CRM opportunity create/update payload', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let svc: CrmMastersService;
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
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [
      A,
      A,
    ]);
    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    svc = new CrmMastersService(prisma, ds.getRepository(CrmCampaign));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('saves the account and owner the opportunity page sends', async () => {
    // Body exactly as OpportunityService.createOpportunity sends it.
    const body = validatePrismaBody('CrmOpportunity', {
      name: 'Hotel kitchen',
      customerName: 'Grand Stay',
      ownerName: 'Emily',
      stage: 'proposal',
      amount: 350000,
      probability: 70,
      expectedCloseDate: '2026-03-01',
    });
    const created = await rep(() => svc.createOpportunity({ ...body, companyId: A }));
    expect(created).toMatchObject({
      customerName: 'Grand Stay',
      ownerName: 'Emily',
      stage: 'proposal',
      companyId: A,
    });
    expect(created.opportunityNumber).toMatch(/^OPP-/);

    const update = validatePrismaBody('CrmOpportunity', {
      ownerName: 'Sam',
      stage: 'closed_lost',
      lossReason: 'Price',
      competitor: 'X',
    });
    const saved = await rep(() => svc.updateOpportunity(created.id, update));
    expect(saved).toMatchObject({ ownerName: 'Sam', stage: 'closed_lost', lossReason: 'Price' });

    // The old field names never reach the database.
    expect(validatePrismaBody('CrmOpportunity', { name: 'x', account: 'A', owner: 'B' })).toEqual({
      name: 'x',
    });
  });

  it('numbers an SLA the page sends without a code, and reads one interaction by id', async () => {
    const first = await rep(() =>
      svc.createSla({ ...validatePrismaBody('CrmSla', { name: 'Gold' }), companyId: A }),
    );
    const second = await rep(() =>
      svc.createSla({ ...validatePrismaBody('CrmSla', { name: 'Silver' }), companyId: A }),
    );
    expect(first.slaCode).toMatch(/^SLA-/);
    expect(second.slaCode).not.toBe(first.slaCode);
    await expect(
      rep(async () => svc.findInteraction('00000000-0000-4000-8000-00000000dead')),
    ).rejects.toThrow('not found');
  });
});
