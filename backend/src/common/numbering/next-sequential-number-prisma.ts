/** The raw-query half of a Prisma client or interactive transaction. */
export interface PrismaRawClient {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
}

import { TenantContext } from '../tenancy/tenant-context';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** table -> its company column (or null), looked up once per process. */
const companyColumns = new Map<string, string | null>();

async function companyColumnOf(tx: PrismaRawClient, table: string): Promise<string | null> {
  if (!companyColumns.has(table)) {
    const rows = await tx.$queryRawUnsafe<Array<{ column_name: string }>>(
      `SELECT column_name::text FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1
          AND column_name IN ('companyId', 'company_id')
        ORDER BY column_name = 'companyId' DESC`,
      table,
    );
    companyColumns.set(table, rows[0]?.column_name ?? null);
  }
  return companyColumns.get(table) ?? null;
}

/**
 * Prisma counterpart of nextSequentialNumber: the next number in a series
 * like `MR-2026-000042`, safe under concurrency.
 *
 * Takes a transaction-scoped advisory lock on the series, then reads the
 * highest counter already used. Call it with the `tx` of a
 * `prisma.$transaction(async (tx) => ...)` that also inserts the row, so the
 * lock is held until that row is committed and the next caller sees it.
 * `table` and `column` are database names (as in @@map / @map). Tables with a
 * company column number each company separately (see nextSequentialNumber).
 */
export async function nextSequentialNumberPrisma(
  tx: PrismaRawClient,
  table: string,
  column: string,
  { prefix, width }: { prefix: string; width: number },
): Promise<string> {
  if (!IDENT.test(table) || !IDENT.test(column)) {
    throw new Error(`nextSequentialNumberPrisma: bad identifier ${table}.${column}`);
  }
  const companyCol = await companyColumnOf(tx, table);
  const companyId = companyCol ? (TenantContext.companyId() ?? null) : null;
  await tx.$queryRawUnsafe(
    'SELECT pg_advisory_xact_lock(hashtext($1))::text',
    `${table}.${column}:${prefix}:${companyId ?? ''}`,
  );
  const rows = await tx.$queryRawUnsafe<Array<{ max: string | null }>>(
    `SELECT MAX(CAST(SUBSTRING("${column}" FROM $2::int) AS BIGINT))::text AS max
       FROM "${table}"
      WHERE LEFT("${column}", $1::int) = $3
        AND SUBSTRING("${column}" FROM $2::int) ~ '^[0-9]+$'${
          companyCol ? `\n        AND "${companyCol}"::text IS NOT DISTINCT FROM $4` : ''
        }`,
    ...(companyCol
      ? [prefix.length, prefix.length + 1, prefix, companyId]
      : [prefix.length, prefix.length + 1, prefix]),
  );
  const next = Number(rows[0]?.max ?? 0) + 1;
  return `${prefix}${String(next).padStart(width, '0')}`;
}
