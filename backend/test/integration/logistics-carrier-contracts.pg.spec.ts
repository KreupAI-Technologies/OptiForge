import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { CarrierContractService } from '../../src/modules/logistics/services/carrier-contract.service';

/**
 * GAP-23 carrier contracts on a real PostgreSQL (Prisma schema pushed into
 * its own schema): draft -> approval -> in force, one overlapping contract
 * per carrier, termination, renewal into the next period, lapse into
 * expired, rate edits, and company isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const SCHEMA = 'misc2_carrier_contracts';
const A = '0a0a0a0a-0000-4000-8000-0000000000c1';
const B = '0b0b0b0b-0000-4000-8000-0000000000c2';
const as = <T>(companyId: string, fn: () => Promise<T>, user = 'buyer') =>
  TenantContext.run(
    { companyId, userId: user, username: user, isSystemAdmin: false },
    async () => await fn(),
  );
const inA = <T>(fn: () => Promise<T>, user?: string) => as(A, fn, user);
const day = (offset: number) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
};

describePg('Carrier contracts', () => {
  jest.setTimeout(300_000);
  let prisma: PrismaService;
  let raw: PrismaClient;
  let svc: CarrierContractService;
  let carrier: string;
  let rateId: string;

  beforeAll(async () => {
    const url = `${baseUrl}${baseUrl!.includes('?') ? '&' : '?'}schema=${SCHEMA}`;
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.$disconnect();
    execSync('npx prisma db push --skip-generate', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'ignore',
    });
    process.env.DATABASE_URL = url;
    prisma = new PrismaService();
    raw = new PrismaClient({ datasourceUrl: url });
    svc = new CarrierContractService(prisma);
    for (const [id, name] of [
      [A, 'Alpha'],
      [B, 'Beta'],
    ]) {
      await raw.company.create({ data: { id, name, taxId: name, updatedAt: new Date() } as any });
    }
    carrier = (
      await raw.carrier.create({
        data: { carrierCode: 'BD', carrierName: 'BlueDart', carrierType: 'road', companyId: A },
      })
    ).id;
    rateId = (
      await raw.carrierRate.create({
        data: {
          rateCode: 'R1',
          carrierId: carrier,
          rateType: 'contract',
          baseRate: 500,
          effectiveFrom: new Date(day(-30)),
          approvedBy: 'mgr',
          approvedAt: new Date(),
          companyId: A,
        },
      })
    ).id;
  }, 180_000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await raw?.$disconnect();
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
    await admin.$disconnect();
  });

  const draft = (start: number, end: number, name = 'Annual road') =>
    inA(() =>
      svc.create({
        carrierId: carrier,
        contractName: name,
        contractType: 'annual',
        startDate: day(start),
        endDate: day(end),
        minimumGuarantee: 1_200_000,
        sla: '98% on time',
      }),
    );

  it('drafts, edits, submits and approves a contract into force', async () => {
    await expect(draft(10, 5)).rejects.toThrow(/end date must be after/);
    const c = await draft(-300, 60);
    expect(c).toMatchObject({
      status: 'draft',
      carrier: 'BlueDart',
      value: 1_200_000,
      sla: '98% on time',
    });
    expect(c.contractNo).toMatch(/^CC-\d{4}-0001$/);
    const edited = await inA(() => svc.update(c.id, { minimumGuarantee: 1_500_000 }));
    expect(edited.value).toBe(1_500_000);
    await expect(inA(() => svc.approve(c.id))).rejects.toThrow(/Cannot approve a draft/);
    await inA(() => svc.submit(c.id));
    await expect(inA(() => svc.update(c.id, { contractName: 'x' }))).rejects.toThrow(/only drafts/);
    const back = await inA(() => svc.reject(c.id));
    expect(back.status).toBe('draft');
    await inA(() => svc.submit(c.id));
    const active = await inA(() => svc.approve(c.id), 'manager');
    expect(active).toMatchObject({
      status: 'active',
      approvedBy: 'manager',
      expiring: true,
      daysToExpiry: 60,
    });
    expect((await inA(() => svc.list({ status: 'expiring' }))).map((x) => x.id)).toEqual([c.id]);
    // Another company sees none of it.
    expect(await as(B, () => svc.list())).toEqual([]);
    await expect(as(B, () => svc.submit(c.id))).rejects.toThrow(/not found/);
  });

  it('allows one contract of a type in force per carrier, renews into the next period and terminates', async () => {
    const [active] = await inA(() => svc.list({ status: 'active' }));
    const overlap = await draft(30, 400, 'Overlap');
    await inA(() => svc.submit(overlap.id));
    await expect(inA(() => svc.approve(overlap.id))).rejects.toThrow(/already covers BlueDart/);
    await inA(() => svc.terminate(overlap.id, 'duplicate'));

    const renewal = await inA(() => svc.renew(active.id));
    expect(renewal).toMatchObject({
      status: 'draft',
      startDate: day(61),
      sla: '98% on time',
      value: 1_500_000,
    });
    await expect(inA(() => svc.renew(active.id))).rejects.toThrow(
      /already covers the renewal period/,
    );

    const t = await inA(() => svc.terminate(active.id, 'service failures'), 'manager');
    expect(t).toMatchObject({
      status: 'terminated',
      terminatedBy: 'manager',
      terminationReason: 'service failures',
    });
    await expect(inA(() => svc.terminate(active.id, 'again'))).rejects.toThrow(
      /Cannot terminate a terminated/,
    );
    await expect(inA(() => svc.renew(active.id))).rejects.toThrow(/Only active or expired/);
  });

  it('expires lapsed contracts when read', async () => {
    const old = await draft(-400, -20, 'Old');
    await raw.carrierContract.update({ where: { id: old.id }, data: { status: 'active' } });
    expect((await inA(() => svc.get(old.id))).status).toBe('expired');
  });

  it('edits a rate card line and clears its approval', async () => {
    await expect(
      inA(() => svc.updateRate(rateId, { minWeight: 50, maxWeight: 10 })),
    ).rejects.toThrow(/Max weight/);
    const r = await inA(() => svc.updateRate(rateId, { baseRate: 550, fuelSurcharge: 12.5 }));
    expect(r).toMatchObject({ baseRate: 550, fuelSurcharge: 12.5 });
    const row = await raw.carrierRate.findUniqueOrThrow({ where: { id: rateId } });
    expect(row.approvedBy).toBeNull();
    await expect(as(B, () => svc.updateRate(rateId, { baseRate: 1 }))).rejects.toThrow(/not found/);
  });
});
