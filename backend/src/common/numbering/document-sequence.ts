import { Prisma } from '@prisma/client';
import { EntityManager, EntityTarget, ObjectLiteral, Repository } from 'typeorm';
import { TenantContext } from '../tenancy/tenant-context';

/**
 * Document numbers (`NCR-2026-001`, `RFQ-202612-00042`) for code that saves
 * without a surrounding transaction.
 *
 * The old pattern, `count() + 1`, gave two concurrent requests the same
 * number, restarted at 1 for each company while the unique key is global
 * in places, and went backwards after a delete. This keeps a counter per
 * company and series in `document_sequences` and bumps it with one atomic
 * statement, so concurrent callers always get different numbers. The first
 * call for a series starts after the highest number already in the table,
 * so existing data continues where it left off.
 *
 * Numbers may skip when a caller fails after taking one (like a database
 * sequence). Where a series must have no gaps, take the number inside the
 * transaction that saves the row: pass that transaction's manager / `tx`,
 * and the counter row stays locked until it commits or rolls back.
 */
export type DocumentNumberOptions = (
  | {
      /** Fixed text in front of the counter, such as `NCR-2026-`. */
      prefix: string;
      /** Digits in the counter, zero-padded. */
      width: number;
    }
  | {
      /** Builds the number from the counter, which must come last, e.g.
       * ``(n) => `NCR-${year}-${String(n).padStart(3, '0')}` ``. */
      format: (counter: number) => string;
    }
) & {
  /** The company the document belongs to, used when no company is signed
   * in (jobs, seeders). Inside a request the signed-in company wins. */
  companyId?: string | null;
};

const PROBE = 987654321;

/** Splits a format function into the fixed prefix and the counter width. */
export function seriesOf(format: (counter: number) => string): { prefix: string; width: number } {
  const probe = format(PROBE);
  const one = format(1);
  const prefix = probe.slice(0, -String(PROBE).length);
  if (
    !probe.endsWith(String(PROBE)) ||
    !one.startsWith(prefix) ||
    !/^\d+$/.test(one.slice(prefix.length))
  ) {
    throw new Error(`Document number format must end with the counter (got "${probe}")`);
  }
  return { prefix, width: one.length - prefix.length };
}

interface Target {
  table: string;
  column: string;
  companyColumn: string | null;
}

type Run = (sql: string, params: unknown[]) => Promise<Array<Record<string, unknown>>>;

const quoteIdent = (name: string) => `"${name.replace(/"/g, '""')}"`;
const quoteTable = (path: string) => path.split('.').map(quoteIdent).join('.');

export function sequenceSeries(t: Pick<Target, 'table' | 'column'>, prefix: string): string {
  return `${t.table}.${t.column}:${prefix}`;
}

async function next(run: Run, t: Target, opts: DocumentNumberOptions): Promise<string> {
  const format = 'format' in opts ? opts.format : undefined;
  const { prefix, width } = format ? seriesOf(format) : (opts as { prefix: string; width: number });
  if (!prefix || width < 1) {
    throw new Error('nextDocumentNumber needs a prefix and a width');
  }
  // The signed-in company wins, as it does when the row is saved (the
  // tenant subscriber and Prisma scope stamp it over whatever the caller
  // passed). opts.companyId counts only outside a request: jobs, seeders,
  // and system admins working without a selected company.
  const companyId = t.companyColumn ? (TenantContext.companyId() ?? opts.companyId ?? null) : null;
  const key = companyId ?? '';
  const series = sequenceSeries(t, prefix);

  // Fast path: the series exists.
  let rows = await run(
    `UPDATE document_sequences
        SET "lastValue" = "lastValue" + 1, "updatedAt" = now()
      WHERE "companyId" = $1 AND "series" = $2
  RETURNING "lastValue"::text AS value`,
    [key, series],
  );

  if (!rows.length) {
    // First number in the series: continue after the highest one in use.
    // Only tails that are all digits count, so `JE-2026-OPENING` is ignored.
    const col = quoteIdent(t.column);
    const company = t.companyColumn
      ? `AND ${quoteIdent(t.companyColumn)}::text IS NOT DISTINCT FROM $5::text`
      : 'AND $5::text IS NULL';
    rows = await run(
      `INSERT INTO document_sequences ("companyId", "series", "lastValue", "updatedAt")
       SELECT $1, $2, COALESCE(MAX(CAST(SUBSTRING(${col} FROM $4::int) AS BIGINT)), 0) + 1, now()
         FROM ${quoteTable(t.table)}
        WHERE LEFT(${col}, $3::int) = $6
          AND SUBSTRING(${col} FROM $4::int) ~ '^[0-9]{1,18}$'
          ${company}
       ON CONFLICT ("companyId", "series")
       DO UPDATE SET "lastValue" = document_sequences."lastValue" + 1, "updatedAt" = now()
       RETURNING "lastValue"::text AS value`,
      [key, series, prefix.length, prefix.length + 1, t.companyColumn ? companyId : null, prefix],
    );
  }

  const value = String(rows[0]?.value ?? '');
  if (!/^\d+$/.test(value)) {
    throw new Error(`nextDocumentNumber: no value for ${series}`);
  }
  // Equal to format(value) (checked by seriesOf), and immune to a format
  // that reads the clock between calls.
  return `${prefix}${value.padStart(width, '0')}`;
}

/** TypeORM: `nextDocumentNumber(this.ncrRepository, 'ncrNumber', {...})`, or
 * pass a transaction's EntityManager with the entity. */
export function nextDocumentNumber<T extends ObjectLiteral>(
  repository: Repository<T>,
  column: keyof T & string,
  opts: DocumentNumberOptions,
): Promise<string>;
export function nextDocumentNumber<T extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  column: keyof T & string,
  opts: DocumentNumberOptions,
): Promise<string>;
export async function nextDocumentNumber(
  first: Repository<any> | EntityManager,
  a: any,
  b: any,
  c?: DocumentNumberOptions,
): Promise<string> {
  const isRepo =
    first instanceof Repository || (first as unknown as Repository<any>).metadata !== undefined;
  const manager = isRepo ? (first as Repository<any>).manager : (first as EntityManager);
  const meta = isRepo ? (first as Repository<any>).metadata : manager.connection.getMetadata(a);
  const column: string = isRepo ? a : b;
  const opts: DocumentNumberOptions = isRepo ? b : c!;
  const col = meta.findColumnWithPropertyName(column);
  if (!col) {
    throw new Error(`${meta.name} has no column ${column}`);
  }
  const companyCol = meta.findColumnWithPropertyName('companyId');
  return next(
    async (sql, params) => {
      const res = await manager.query(sql, params);
      // TypeORM's postgres driver answers UPDATE ... RETURNING with
      // [rows, affectedCount].
      return Array.isArray(res) && Array.isArray(res[0]) ? res[0] : res;
    },
    {
      table: meta.tablePath,
      column: col.databaseName,
      companyColumn: companyCol?.databaseName ?? null,
    },
    opts,
  );
}

/** The raw-query half of a Prisma client or interactive transaction. */
export interface PrismaRawRunner {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

const prismaTargets = new Map<string, Target>();

function prismaTarget(model: string, field: string): Target {
  const cacheKey = `${model}.${field}`;
  const hit = prismaTargets.get(cacheKey);
  if (hit) return hit;
  const m = Prisma.dmmf.datamodel.models.find((x) => x.name === model);
  const f = m?.fields.find((x) => x.name === field);
  if (!m || !f || f.kind !== 'scalar') {
    throw new Error(`nextDocumentNumberPrisma: unknown field ${cacheKey}`);
  }
  const company = m.fields.find(
    (x) => (x.name === 'companyId' || x.name === 'company_id') && x.kind === 'scalar',
  );
  const target: Target = {
    table: m.dbName ?? m.name,
    column: f.dbName ?? f.name,
    companyColumn: company ? (company.dbName ?? company.name) : null,
  };
  prismaTargets.set(cacheKey, target);
  return target;
}

/** Prisma: `nextDocumentNumberPrisma(this.prisma, 'Asset', 'assetCode', {...})`
 * with the model and field names as written in schema.prisma. */
export async function nextDocumentNumberPrisma(
  client: PrismaRawRunner,
  model: Prisma.ModelName | string,
  field: string,
  opts: DocumentNumberOptions,
): Promise<string> {
  return next(
    (sql, params) => client.$queryRawUnsafe<Array<Record<string, unknown>>>(sql, ...params),
    prismaTarget(model, field),
    opts,
  );
}
