/**
 * The database cleanup catalogue. Every check is scoped to one company ($1)
 * and computed from live rows: "purge" checks delete rows that are safe to
 * drop (their content lives on elsewhere or they have expired), "review"
 * checks only list possible duplicates for a person to merge, because
 * merging master data changes documents that point at it.
 */
export interface PurgeCheck {
  kind: 'purge';
  name: string;
  description: string;
  category: 'logs' | 'temp';
  impact: 'low' | 'medium';
  table: string;
  /** Condition on alias `t`; $1 is the company id. */
  where: string;
}

export interface DuplicateMatch {
  label: string;
  /** Normalised value expression on alias `t`; rows sharing it are duplicates. */
  expr: string;
}

export interface ReviewCheck {
  kind: 'review';
  name: string;
  description: string;
  category: 'duplicates';
  impact: 'high';
  table: string;
  codeColumn: string;
  nameColumn: string;
  matches: DuplicateMatch[];
}

export type CleanupCheck = PurgeCheck | ReviewCheck;

const norm = (col: string) => `lower(regexp_replace(btrim(t."${col}"), '\\s+', ' ', 'g'))`;
const upperTrim = (col: string) => `upper(btrim(t."${col}"))`;

export const CLEANUP_CHECKS: CleanupCheck[] = [
  {
    kind: 'purge',
    name: 'Read notifications older than 90 days',
    description:
      'Deletes in-app notifications that were read more than 90 days ago. Unread ones are kept.',
    category: 'logs',
    impact: 'low',
    table: 'notifications',
    where:
      `t."userId" IN (SELECT u.id::text FROM it_users u WHERE u."companyId" = $1) AND ` +
      `t."isRead" = true AND t."createdAt" < now() - interval '90 days'`,
  },
  {
    kind: 'purge',
    name: 'Ended sessions older than 30 days',
    description:
      "Deletes sign-in sessions of this company's users that ended or expired more than 30 days ago.",
    category: 'temp',
    impact: 'low',
    table: 'it_user_sessions',
    where:
      `t."userId" IN (SELECT u.id FROM it_users u WHERE u."companyId" = $1) AND (` +
      `(t.status <> 'Active' AND t."updatedAt" < now() - interval '30 days') OR ` +
      `t."expiresAt" < now() - interval '30 days')`,
  },
  {
    kind: 'purge',
    name: 'Posted ledger hand-offs older than 30 days',
    description:
      'Deletes ledger outbox rows that were posted more than 30 days ago. The journal entries they created stay; failed or pending rows are kept.',
    category: 'logs',
    impact: 'low',
    table: 'ledger_posting_outbox',
    where: `t."companyId" = $1 AND t.status = 'POSTED' AND t."postedAt" < now() - interval '30 days'`,
  },
  {
    kind: 'purge',
    name: 'Posted stock hand-offs older than 30 days',
    description:
      'Deletes stock movement outbox rows that were posted more than 30 days ago. The stock entries they created stay; failed or pending rows are kept.',
    category: 'logs',
    impact: 'low',
    table: 'stock_movement_outbox',
    where: `t."companyId" = $1 AND t.status = 'POSTED' AND t."postedAt" < now() - interval '30 days'`,
  },
  {
    kind: 'review',
    name: 'Possible duplicate customers',
    description:
      'Customers sharing a name, GSTIN or email. Review and merge by hand; nothing is changed.',
    category: 'duplicates',
    impact: 'high',
    table: 'customers',
    codeColumn: 'customerCode',
    nameColumn: 'customerName',
    matches: [
      { label: 'name', expr: norm('customerName') },
      { label: 'GSTIN', expr: upperTrim('gstNumber') },
      { label: 'email', expr: norm('email') },
    ],
  },
  {
    kind: 'review',
    name: 'Possible duplicate vendors',
    description:
      'Vendors sharing a name, GSTIN or email. Review and merge by hand; nothing is changed.',
    category: 'duplicates',
    impact: 'high',
    table: 'vendors',
    codeColumn: 'vendorCode',
    nameColumn: 'vendorName',
    matches: [
      { label: 'name', expr: norm('vendorName') },
      { label: 'GSTIN', expr: upperTrim('gstNumber') },
      { label: 'email', expr: norm('email') },
    ],
  },
  {
    kind: 'review',
    name: 'Possible duplicate items',
    description:
      'Items sharing a name, barcode or SKU. Review and merge by hand; nothing is changed.',
    category: 'duplicates',
    impact: 'high',
    table: 'items',
    codeColumn: 'itemCode',
    nameColumn: 'itemName',
    matches: [
      { label: 'name', expr: norm('itemName') },
      { label: 'barcode', expr: upperTrim('barcode') },
      { label: 'SKU', expr: upperTrim('sku') },
    ],
  },
];

export function countSql(c: PurgeCheck): string {
  return `SELECT count(*)::int AS n, coalesce(sum(pg_column_size(t.*)), 0)::bigint AS bytes FROM ${c.table} t WHERE ${c.where}`;
}

export function deleteSql(c: PurgeCheck): string {
  return `DELETE FROM ${c.table} t WHERE ${c.where}`;
}

/** One row per group of duplicates: which field matched, the shared value and the records. */
export function duplicatesSql(c: ReviewCheck): string {
  return (
    c.matches
      .map(
        (m) =>
          `SELECT '${m.label}' AS "match", ${m.expr} AS "value", ` +
          `json_agg(json_build_object('id', t.id, 'code', t."${c.codeColumn}", 'name', t."${c.nameColumn}") ORDER BY t."${c.codeColumn}") AS "records" ` +
          `FROM ${c.table} t WHERE t."companyId" = $1 AND coalesce(${m.expr}, '') <> '' GROUP BY 2 HAVING count(*) > 1`,
      )
      .join(' UNION ALL ') + ' ORDER BY 1, 2'
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
}
