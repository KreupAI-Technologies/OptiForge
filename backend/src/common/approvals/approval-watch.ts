import { TenantContext, TenantContextValue } from '../tenancy/tenant-context';

/** Ids of the changed rows, or 'all' when a bulk write did not say which. */
export type ChangedIds = Set<string> | 'all';

const changes = new WeakMap<TenantContextValue, Map<string, ChangedIds>>();

/**
 * Remembers that the current request wrote to a table. At the end of the
 * request, modules/approval-routing looks at those rows and opens or closes
 * their requests in the workflow inbox. Outside a request nothing is kept: the
 * scheduled sweep finds those rows.
 */
export function noteRecordChange(table: string, id?: string): void {
  const ctx = TenantContext.current();
  if (!ctx) {
    return;
  }
  const tables = changes.get(ctx) ?? new Map<string, ChangedIds>();
  changes.set(ctx, tables);
  const known = tables.get(table);
  if (!id || known === 'all') {
    tables.set(table, 'all');
  } else if (known) {
    known.add(id);
  } else {
    tables.set(table, new Set([id]));
  }
}

/** The tables written since the last call, and forgets them. */
export function takeRecordChanges(ctx: TenantContextValue): Map<string, ChangedIds> {
  const tables = changes.get(ctx) ?? new Map<string, ChangedIds>();
  changes.delete(ctx);
  return tables;
}
