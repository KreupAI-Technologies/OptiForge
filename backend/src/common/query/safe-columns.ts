import { BadRequestException } from '@nestjs/common';
import { ObjectLiteral, SelectQueryBuilder } from 'typeorm';

/**
 * Column names that reach a query builder from a request (sort keys, filter
 * keys) are SQL text, not parameters. These helpers only let through a name
 * that is a column of the query's main entity, so a request can't add SQL.
 */

function columnOf<T extends ObjectLiteral>(qb: SelectQueryBuilder<T>, name: string) {
  const metadata = qb.expressionMap.mainAlias?.metadata;
  if (!metadata || typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_.]*$/.test(name))
    return undefined;
  return metadata.findColumnWithPropertyPath(name);
}

/** ORDER BY a requested column of the main entity; 400 for anything else. */
export function orderByColumn<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  sortBy: string | undefined,
  sortOrder: string | undefined,
  fallback: string,
): SelectQueryBuilder<T> {
  const name = sortBy || fallback;
  const column = columnOf(qb, name);
  if (!column) throw new BadRequestException(`Cannot sort by "${name}"`);
  const direction = String(sortOrder ?? 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  return qb.orderBy(`${qb.alias}.${column.propertyPath}`, direction);
}

/**
 * AND an equality filter for every request key that is a column of the main
 * entity. Other keys (page, limit, typos) are ignored, as they were before.
 */
export function whereColumnsEqual<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  filters: Record<string, unknown> | undefined,
): SelectQueryBuilder<T> {
  let i = 0;
  for (const [key, value] of Object.entries(filters ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    const column = columnOf(qb, key);
    if (!column) continue;
    const param = `filter_${i++}`;
    qb.andWhere(`${qb.alias}.${column.propertyPath} = :${param}`, { [param]: value });
  }
  return qb;
}
