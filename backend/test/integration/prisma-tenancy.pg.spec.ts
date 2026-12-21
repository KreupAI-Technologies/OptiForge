import { execSync } from 'child_process';
import { ForbiddenException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * Company isolation and separation of duties for Prisma, against a real
 * PostgreSQL. The Prisma schema is pushed into its own schema of the test
 * database. TENANT_TEST_DATABASE_URL runs it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const A = '0a0a0a0a-0000-4000-8000-00000000000a';
const B = '0b0b0b0b-0000-4000-8000-00000000000b';
const as = <T>(companyId: string | null, fn: () => Promise<T>, userId = 'u-a') =>
  TenantContext.run(
    { companyId, userId, username: userId, isSystemAdmin: companyId === null },
    async () => await fn(),
  );

describePg('Prisma company isolation on a real PostgreSQL', () => {
  let prisma: PrismaService;
  let raw: PrismaClient;
  let deptB: string;

  beforeAll(async () => {
    const url = `${baseUrl}${baseUrl!.includes('?') ? '&' : '?'}schema=prisma_scope`;
    // The test owns the prisma_scope schema; start it empty each run.
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe('DROP SCHEMA IF EXISTS prisma_scope CASCADE');
    await admin.$disconnect();
    execSync('npx prisma db push --skip-generate', {
      env: { ...process.env, DATABASE_URL: url },
      stdio: 'ignore',
    });
    process.env.DATABASE_URL = url;
    prisma = new PrismaService();
    raw = new PrismaClient({ datasourceUrl: url });
    for (const [id, name] of [
      [A, 'Alpha'],
      [B, 'Beta'],
    ]) {
      await raw.company.create({ data: { id, name, taxId: name, updatedAt: new Date() } as any });
    }
    await raw.department.create({ data: { name: 'Alpha Ops', companyId: A } });
    deptB = (await raw.department.create({ data: { name: 'Beta Ops', companyId: B } })).id;
    await raw.crmSavedReports.create({
      data: { name: 'Shared', reportType: 't', companyId: null } as any,
    });
    await raw.crmSavedReports.create({
      data: { name: 'Beta only', reportType: 't', companyId: B } as any,
    });
  }, 120000);

  afterAll(async () => {
    await prisma?.$disconnect();
    await raw?.$disconnect();
    const admin = new PrismaClient({ datasourceUrl: baseUrl });
    await admin.$executeRawUnsafe('DROP SCHEMA IF EXISTS prisma_scope CASCADE');
    await admin.$disconnect();
  });

  it('lists only the caller company rows, whatever company the service asked for', async () => {
    const names = await as(A, () =>
      prisma.department.findMany({ where: { companyId: 'default-company-id' } }),
    );
    expect(names.map((d) => d.name)).toEqual(['Alpha Ops']);
    expect(await as(A, () => prisma.department.count())).toBe(1);
  });

  it('treats another company row as not found by id, and cannot change or delete it', async () => {
    expect(await as(A, () => prisma.department.findUnique({ where: { id: deptB } }))).toBeNull();
    await expect(
      as(A, () => prisma.department.update({ where: { id: deptB }, data: { name: 'pwned' } })),
    ).rejects.toMatchObject({ code: 'P2025' });
    await expect(
      as(A, () => prisma.department.delete({ where: { id: deptB } })),
    ).rejects.toMatchObject({
      code: 'P2025',
    });
    const bulk = await as(A, () => prisma.department.updateMany({ data: { isActive: false } }));
    expect(bulk.count).toBe(1);
    expect((await raw.department.findUniqueOrThrow({ where: { id: deptB } })).isActive).toBe(true);
  });

  it('stamps creates with the caller company, even when another one was sent', async () => {
    const d = await as(A, () =>
      prisma.department.create({ data: { name: 'Sneaky', companyId: B } }),
    );
    expect(d.companyId).toBe(A);
    const moved = await as(A, () =>
      prisma.department.update({ where: { id: d.id }, data: { companyId: B } }),
    );
    expect(moved.companyId).toBe(A);
  });

  it('shows shared rows (no company) on optional-company models, but not other companies', async () => {
    const rows = await as(A, () => prisma.crmSavedReports.findMany({ orderBy: { name: 'asc' } }));
    expect(rows.map((r) => r.name)).toEqual(['Shared']);
  });

  it('leaves an unscoped system admin and code outside a request unrestricted', async () => {
    expect(await as(null, () => prisma.department.count())).toBeGreaterThanOrEqual(2);
    expect(await prisma.department.count()).toBeGreaterThanOrEqual(2);
  });

  it('refuses approving your own record through Prisma', async () => {
    const move = await raw.hrEmployeeMovements.create({
      data: { companyId: A, type: 'transfer', status: 'pending', requestedBy: 'u-a' } as any,
    });
    const approve = (userId: string) =>
      as(
        A,
        () =>
          prisma.hrEmployeeMovements.update({
            where: { id: move.id },
            data: { status: 'approved', approvedBy: userId } as any,
          }),
        userId,
      );
    await expect(approve('u-a')).rejects.toBeInstanceOf(ForbiddenException);
    expect(((await approve('u-b')) as any).approvedBy).toBe('u-b');
  });
});
