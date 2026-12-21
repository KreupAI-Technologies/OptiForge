import { QueryBuilder } from 'typeorm';
import { TenantContext } from './tenant-context';

const COMPANY_PROPERTY = 'companyId';
const PARAM = '__tenantCompanyId';
const SCOPED_QUERY_TYPES = new Set(['select', 'update', 'delete', 'soft-delete', 'restore']);
const INSTALLED = Symbol.for('optiforge.tenantQueryFilter');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Adds "companyId = <current company> OR companyId IS NULL" to the WHERE clause
 * (updates and deletes by company users leave out the IS NULL part, so shared
 * rows are read-only to them)
 * of every TypeORM select, update and delete whose main entity has a companyId
 * column, while a request is scoped to a company.
 *
 * This is what keeps lists and bulk writes inside the caller's company:
 * Repository.find/findOne/count, query builders, and Repository.update/delete
 * by criteria all build their WHERE clause through createWhereExpression.
 * Rows with a null companyId are shared reference data and stay visible.
 *
 * Raw SQL (query()) and Prisma do not pass through here.
 *
 * TypeORM has no public hook for this, so the protected method is wrapped once
 * per process. The installer is idempotent.
 */
export function installTenantQueryFilter(): void {
  const proto = QueryBuilder.prototype as any;
  if (proto[INSTALLED]) {
    return;
  }
  const original = proto.createWhereExpression;
  if (typeof original !== 'function') {
    throw new Error(
      'TypeORM QueryBuilder.createWhereExpression not found; tenant filter cannot be installed',
    );
  }

  proto.createWhereExpression = function tenantScopedWhereExpression(this: any): string {
    const condition = tenantCondition(this);
    if (!condition) {
      return original.call(this);
    }
    const previous = this.expressionMap.extraAppendedAndWhereCondition;
    this.expressionMap.extraAppendedAndWhereCondition = previous
      ? `(${previous}) AND ${condition}`
      : condition;
    try {
      return original.call(this);
    } finally {
      this.expressionMap.extraAppendedAndWhereCondition = previous;
    }
  };
  proto[INSTALLED] = true;
}

function tenantCondition(qb: any): string | null {
  const companyId = TenantContext.companyId();
  if (!companyId) {
    return null;
  }
  const map = qb.expressionMap;
  if (!SCOPED_QUERY_TYPES.has(map.queryType) || !map.mainAlias?.hasMetadata) {
    return null;
  }
  const column = map.mainAlias.metadata.findColumnWithPropertyName?.(COMPANY_PROPERTY);
  if (!column) {
    return null;
  }
  const ref = map.aliasNamePrefixingEnabled
    ? `${qb.escape(map.mainAlias.name)}.${qb.escape(column.databaseName)}`
    : qb.escape(column.databaseName);
  // Shared rows (no company) are readable by everyone but writable only by a
  // system admin; otherwise one company could change another's reference data.
  const sharedVisible =
    map.queryType === 'select' || TenantContext.current()?.isSystemAdmin === true;
  // A company id is a UUID, so it can be written into the SQL as a literal.
  // A named parameter is lost when TypeORM wraps the query (find with relations
  // and take/skip runs it inside a "distinctAlias" subquery built from a clone,
  // without the clone's parameters), which broke login for company users.
  const shared = sharedVisible ? ` OR ${ref} IS NULL` : '';
  if (UUID_RE.test(companyId)) {
    return `(${ref} = '${companyId}'${shared})`;
  }
  qb.setParameter(PARAM, companyId);
  return `(${ref} = :${PARAM}${shared})`;
}
