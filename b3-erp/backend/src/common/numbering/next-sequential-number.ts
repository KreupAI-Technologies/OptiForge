import { EntityManager, EntityTarget, ObjectLiteral } from 'typeorm';

export interface SequentialNumberOptions {
  /** Fixed text in front of the counter, such as `JE-2026-`. */
  prefix: string;
  /** Digits in the counter, zero-padded. */
  width: number;
}

/**
 * Allocates the next number in a series like `JE-2026-000042`, safely.
 *
 * The old pattern (`count(*) + 1`, outside the caller's transaction) gave two
 * concurrent requests the same number, and for journals it counted with `=`
 * against a `%` pattern so every entry came out as 000001.
 *
 * This takes a transaction-scoped advisory lock on the series, then reads the
 * highest existing counter through the caller's own transaction. The lock is
 * held until that transaction ends, so a second caller waits until the first
 * has committed (or rolled back) and then sees its number. Gaps from deleted
 * rows are not reused. Call it inside `dataSource.transaction(...)`.
 */
export async function nextSequentialNumber<T extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  column: keyof T & string,
  { prefix, width }: SequentialNumberOptions,
): Promise<string> {
  const meta = manager.connection.getMetadata(entity);
  const col = meta.findColumnWithPropertyName(column);
  if (!col) {
    throw new Error(`${meta.name} has no column ${column}`);
  }
  const table = meta.tablePath
    .split('.')
    .map((p) => `"${p}"`)
    .join('.');
  const name = `"${col.databaseName}"`;
  const series = `${meta.tableName}.${col.databaseName}:${prefix}`;

  await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [series]);

  // Only rows whose tail after the prefix is all digits count, so a manually
  // keyed `JE-2026-OPENING` can't break the series.
  const rows: Array<{ max: string | null }> = await manager.query(
    `SELECT MAX(CAST(SUBSTRING(${name} FROM $2::int) AS BIGINT)) AS max
       FROM ${table}
      WHERE LEFT(${name}, $1::int) = $3
        AND SUBSTRING(${name} FROM $2::int) ~ '^[0-9]+$'`,
    [prefix.length, prefix.length + 1, prefix],
  );
  const next = Number(rows[0]?.max ?? 0) + 1;
  return `${prefix}${String(next).padStart(width, '0')}`;
}

/** `CODE-YYYYMM-`, the monthly prefix most document series use. */
export function monthlyPrefix(code: string, at: Date = new Date()): string {
  return `${code}-${at.getFullYear()}${String(at.getMonth() + 1).padStart(2, '0')}-`;
}

/** Purchase requisitions share one series (PR-YYYYMM-NNNNN) wherever they are raised. */
export function nextPurchaseRequisitionNumber(manager: EntityManager): Promise<string> {
  // Resolved by entity name so callers outside procurement need not import it.
  return nextSequentialNumber<any>(manager, 'PurchaseRequisition', 'prNumber', {
    prefix: monthlyPrefix('PR'),
    width: 5,
  });
}
