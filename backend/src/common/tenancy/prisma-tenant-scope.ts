import { Prisma } from '@prisma/client';
import { companyCurrency } from './company-currency';
import { TenantContext } from './tenant-context';

/**
 * Company isolation for Prisma queries, the counterpart of TenantSubscriber and
 * installTenantQueryFilter on the TypeORM side.
 *
 * For every model with a companyId (or company_id) field, inside a request
 * scoped to a company:
 * - reads (findMany, findFirst, findUnique, count, aggregate, groupBy) only see
 *   that company's rows, plus shared rows (null company) where the field is
 *   optional;
 * - updates and deletes, single or bulk, only touch that company's rows; a row
 *   of another company behaves as if it did not exist;
 * - creates are stamped with that company, whatever the service or the client
 *   put there (several services fall back to a placeholder company id), and an
 *   empty currency gets the company's base currency.
 *
 * A company condition the service wrote itself is replaced, not combined, so a
 * service that defaults to a placeholder company reads the caller's data
 * instead of nothing.
 *
 * Not covered: $queryRaw/$executeRaw, and rows reached through `include` of a
 * relation (the parent row is already scoped). Outside a request, or for a
 * system admin who picked no company, nothing is enforced.
 */
export interface CompanyField {
  name: string;
  nullable: boolean;
  /** The relation field backed by it (`company`), if the model declares one. */
  relation?: string;
  /** Currency fields with a fixed default in the schema; filled from the company instead. */
  currencies: string[];
}

let companyFields: Map<string, CompanyField> | undefined;

export function companyFieldOf(model: string): CompanyField | undefined {
  if (!companyFields) {
    companyFields = new Map();
    for (const m of Prisma.dmmf.datamodel.models) {
      const f = m.fields.find(
        (x) => (x.name === 'companyId' || x.name === 'company_id') && x.kind === 'scalar',
      );
      if (f) {
        const rel = m.fields.find(
          (x) => x.kind === 'object' && (x.relationFromFields ?? []).includes(f.name),
        );
        companyFields.set(m.name, {
          name: f.name,
          nullable: !f.isRequired,
          relation: rel?.name,
          currencies: m.fields.filter((x) => x.default === 'INR').map((x) => x.name),
        });
      }
    }
  }
  return companyFields.get(model);
}

const READS = new Set([
  'findMany',
  'findFirst',
  'findFirstOrThrow',
  'findUnique',
  'findUniqueOrThrow',
  'count',
  'aggregate',
  'groupBy',
]);
const WRITES_BY_WHERE = new Set([
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
]);
const CREATES = new Set(['create', 'createMany', 'createManyAndReturn']);

/** Where clause limited to `companyId`; shared (null) rows too when `withShared`. */
export function scopeWhere(
  where: Record<string, any> | undefined,
  field: CompanyField,
  companyId: string,
  withShared: boolean,
): Record<string, any> {
  const scoped: Record<string, any> = { ...(where ?? {}) };
  delete scoped[field.name];
  if (withShared && field.nullable) {
    const clause = { OR: [{ [field.name]: companyId }, { [field.name]: null }] };
    const existing =
      scoped.AND === undefined ? [] : Array.isArray(scoped.AND) ? scoped.AND : [scoped.AND];
    scoped.AND = [...existing, clause];
  } else {
    scoped[field.name] = companyId;
  }
  return scoped;
}

function stamp(data: unknown, field: CompanyField, companyId: string): unknown {
  if (Array.isArray(data)) {
    return data.map((row) => stamp(row, field, companyId));
  }
  if (data && typeof data === 'object') {
    const row: Record<string, any> = { ...(data as Record<string, any>) };
    // A relation write to the company (`company: { connect }`) would bypass the
    // scalar field; the scalar wins.
    if (field.relation) {
      delete row[field.relation];
    }
    row[field.name] = companyId;
    for (const name of field.currencies) {
      row[name] ??= companyCurrency(companyId);
    }
    return row;
  }
  return data;
}

/** Rewrites the arguments of one Prisma operation for the current company. */
export function scopeArgs(model: string, operation: string, args: any): any {
  const companyId = TenantContext.companyId();
  const field = companyId ? companyFieldOf(model) : undefined;
  if (!companyId || !field) {
    return args;
  }
  const next = { ...(args ?? {}) };
  if (READS.has(operation)) {
    next.where = scopeWhere(next.where, field, companyId, true);
  } else if (WRITES_BY_WHERE.has(operation)) {
    next.where = scopeWhere(next.where, field, companyId, false);
    if ('data' in next && next.data && typeof next.data === 'object' && field.name in next.data) {
      // Moving a row to another company is never allowed.
      next.data = { ...next.data, [field.name]: companyId };
    }
  } else if (CREATES.has(operation)) {
    next.data = stamp(next.data, field, companyId);
  } else if (operation === 'upsert') {
    next.where = scopeWhere(next.where, field, companyId, false);
    next.create = stamp(next.create, field, companyId);
    if (next.update && typeof next.update === 'object' && field.name in next.update) {
      next.update = { ...next.update, [field.name]: companyId };
    }
  }
  return next;
}
