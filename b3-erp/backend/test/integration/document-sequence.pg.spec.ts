import 'reflect-metadata';
import { Column, DataSource, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { DocumentSequence } from '../../src/common/numbering/document-sequence.entity';
import { PrismaClient } from '@prisma/client';
import {
  nextDocumentNumber,
  nextDocumentNumberPrisma,
} from '../../src/common/numbering/document-sequence';
import { TenantContext } from '../../src/common/tenancy/tenant-context';

/** Document numbers against a real PostgreSQL. Set TENANT_TEST_DATABASE_URL to run it. */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;

@Entity('seq_test_docs')
class SeqDoc {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  docNumber: string;

  @Column({ type: 'uuid', nullable: true })
  companyId: string | null;
}

@Entity('seq_test_global')
class SeqGlobal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  code: string;
}

const A = '0a000000-0000-4000-8000-000000000001';
const B = '0b000000-0000-4000-8000-000000000002';
const asCompany = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'u', isSystemAdmin: false } as any, fn);

describePg('document numbers on a real PostgreSQL', () => {
  let ds: DataSource;

  beforeAll(async () => {
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [DocumentSequence, SeqDoc, SeqGlobal],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  const repo = () => ds.getRepository(SeqDoc);

  it('continues after the highest number already used, ignoring non-numeric tails', async () => {
    await repo().insert([
      { docNumber: 'NCR-2026-007', companyId: A },
      { docNumber: 'NCR-2026-OPENING', companyId: A },
      { docNumber: 'NCR-2025-950', companyId: A },
      { docNumber: 'NCR-2026-900', companyId: B },
    ]);
    const n = await asCompany(A, () =>
      nextDocumentNumber(repo(), 'docNumber', { prefix: 'NCR-2026-', width: 3 }),
    );
    expect(n).toBe('NCR-2026-008');
  });

  it('gives concurrent callers distinct consecutive numbers', async () => {
    const got = await asCompany(A, () =>
      Promise.all(
        Array.from({ length: 25 }, () =>
          nextDocumentNumber(repo(), 'docNumber', { prefix: 'RFQ-202612-', width: 5 }),
        ),
      ),
    );
    expect(new Set(got).size).toBe(25);
    expect([...got].sort()).toEqual(
      Array.from({ length: 25 }, (_, i) => `RFQ-202612-${String(i + 1).padStart(5, '0')}`),
    );
  });

  it('numbers each company separately; the signed-in company beats a passed one', async () => {
    const a = await asCompany(A, () =>
      nextDocumentNumber(repo(), 'docNumber', { prefix: 'QT-', width: 4 }),
    );
    // Rows are stamped with the signed-in company, so the series must be too.
    const a2 = await asCompany(A, () =>
      nextDocumentNumber(repo(), 'docNumber', {
        prefix: 'QT-',
        width: 4,
        companyId: 'default-company-id',
      }),
    );
    // Outside a request (a job), the passed company is used.
    const b = await nextDocumentNumber(repo(), 'docNumber', {
      prefix: 'QT-',
      width: 4,
      companyId: B,
    });
    const b2 = await asCompany(B, () =>
      nextDocumentNumber(repo(), 'docNumber', { prefix: 'QT-', width: 4 }),
    );
    expect([a, a2, b, b2]).toEqual(['QT-0001', 'QT-0002', 'QT-0001', 'QT-0002']);
  });

  it('starts a new series when the prefix changes (new year or month)', async () => {
    const n = await asCompany(B, () =>
      nextDocumentNumber(repo(), 'docNumber', { prefix: 'NCR-2027-', width: 3 }),
    );
    expect(n).toBe('NCR-2027-001');
  });

  it('keeps one series for tables without a company', async () => {
    await ds.getRepository(SeqGlobal).insert({ code: 'FAQ-041' });
    const x = await asCompany(A, () =>
      nextDocumentNumber(ds.getRepository(SeqGlobal), 'code', { prefix: 'FAQ-', width: 3 }),
    );
    const y = await asCompany(B, () =>
      nextDocumentNumber(ds.getRepository(SeqGlobal), 'code', { prefix: 'FAQ-', width: 3 }),
    );
    expect([x, y]).toEqual(['FAQ-042', 'FAQ-043']);
  });

  it('inside a transaction: a rollback returns the number, and others wait', async () => {
    const opts = { prefix: 'INV-2026-', width: 5, companyId: A };
    await expect(
      ds.transaction(async (m) => {
        expect(await nextDocumentNumber(m, SeqDoc, 'docNumber', opts)).toBe('INV-2026-00001');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    // The series row was created inside the rolled-back transaction.
    const again = await ds.transaction((m) => nextDocumentNumber(m, SeqDoc, 'docNumber', opts));
    expect(again).toBe('INV-2026-00001');

    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const first = ds.transaction(async (m) => {
      const n = await nextDocumentNumber(m, SeqDoc, 'docNumber', opts);
      await held;
      throw new Error(`rolled back ${n}`);
    });
    await new Promise((r) => setTimeout(r, 100));
    const second = ds.transaction((m) => nextDocumentNumber(m, SeqDoc, 'docNumber', opts));
    await new Promise((r) => setTimeout(r, 100));
    release();
    await expect(first).rejects.toThrow('rolled back INV-2026-00002');
    expect(await second).toBe('INV-2026-00002');
  });

  it('Prisma: resolves table and column names from the schema', async () => {
    const { Prisma } = await import('@prisma/client');
    const model = Prisma.dmmf.datamodel.models.find((m) => m.name === 'Asset')!;
    const table = model.dbName ?? model.name;
    await ds.query(`CREATE TABLE "${table}" ("assetCode" text, "companyId" uuid)`);
    await ds.query(`INSERT INTO "${table}" VALUES ('AST-000041', $1), ('AST-000099', $2)`, [A, B]);
    const prisma = new PrismaClient({ datasources: { db: { url } } });
    try {
      const got = await asCompany(A, () =>
        Promise.all(
          [1, 2, 3].map(() =>
            nextDocumentNumberPrisma(prisma, 'Asset', 'assetCode', { prefix: 'AST-', width: 6 }),
          ),
        ),
      );
      expect([...got].sort()).toEqual(['AST-000042', 'AST-000043', 'AST-000044']);
      await expect(
        nextDocumentNumberPrisma(prisma, 'Asset', 'noSuchField', { prefix: 'X-', width: 2 }),
      ).rejects.toThrow(/unknown field/);
    } finally {
      await prisma.$disconnect();
    }
  });
});
