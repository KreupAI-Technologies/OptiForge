import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  LoadEvent,
  RemoveEvent,
  SoftRemoveEvent,
  UpdateEvent,
} from 'typeorm';
import { companyCurrency } from './company-currency';
import { TenantContext } from './tenant-context';

const COMPANY_PROPERTY = 'companyId';
/** What the currency columns are declared with (see stampCurrency). */
const DEFAULT_CURRENCY = 'INR';

function hasCompanyColumn(metadata: any): boolean {
  return !!metadata?.findColumnWithPropertyName?.(COMPANY_PROPERTY);
}

/**
 * Database-side backstop for tenant isolation, for every TypeORM entity that
 * has a companyId column:
 * - load: an entity belonging to another company is treated as not found, so a
 *   lookup by id can't read across companies;
 * - insert: a missing companyId is filled from the request's company; a
 *   different one is refused;
 * - insert: a money column left empty gets the company's base currency, not
 *   the column's own default;
 * - update: moving or editing a row of another company is refused.
 *
 * Rows with a null companyId are shared reference data and stay visible.
 * Outside a request, or for an unscoped system admin, nothing is enforced.
 *
 * Collection reads and bulk update/delete are scoped in SQL by
 * installTenantQueryFilter, so afterLoad only fires for a foreign row when
 * something bypassed that filter (a join, a raw query mapped to entities); it
 * stays as a defensive check.
 *
 * Known limits (tracked in the gap catalogue): raw SQL and Prisma queries
 * don't pass through here.
 *
 * @EventSubscriber() is required: TypeORM ignores classes listed in
 * `subscribers` that don't carry it.
 */
@EventSubscriber()
export class TenantSubscriber implements EntitySubscriberInterface<any> {
  afterLoad(entity: any, event?: LoadEvent<any>): void {
    const companyId = TenantContext.companyId();
    if (!companyId || !entity || (event?.metadata && !hasCompanyColumn(event.metadata))) {
      return;
    }
    const owner = entity[COMPANY_PROPERTY];
    if (owner && owner !== companyId) {
      throw new NotFoundException('Record not found');
    }
  }

  beforeInsert(event: InsertEvent<any>): void {
    if (!event.entity || !hasCompanyColumn(event.metadata)) {
      return;
    }
    this.stampCompany(event);
    stampCurrency(event);
  }

  private stampCompany(event: InsertEvent<any>): void {
    const companyId = TenantContext.companyId();
    if (!companyId) {
      return;
    }
    const owner = event.entity[COMPANY_PROPERTY];
    if (!owner) {
      event.entity[COMPANY_PROPERTY] = companyId;
    } else if (owner !== companyId) {
      throw new ForbiddenException('Cannot create a record for another company');
    }
  }

  beforeUpdate(event: UpdateEvent<any>): void {
    const companyId = TenantContext.companyId();
    if (!companyId || !hasCompanyColumn(event.metadata)) {
      return;
    }
    const current = event.databaseEntity?.[COMPANY_PROPERTY];
    const next = event.entity?.[COMPANY_PROPERTY];
    if ((current && current !== companyId) || (next && next !== companyId)) {
      throw new ForbiddenException('Cannot modify a record of another company');
    }
    if (event.databaseEntity && COMPANY_PROPERTY in event.databaseEntity && current == null) {
      assertMayChangeShared();
    }
  }

  beforeRemove(event: RemoveEvent<any>): void {
    this.checkRemove(event);
  }

  beforeSoftRemove(event: SoftRemoveEvent<any>): void {
    this.checkRemove(event);
  }

  private checkRemove(event: RemoveEvent<any> | SoftRemoveEvent<any>): void {
    const companyId = TenantContext.companyId();
    if (!companyId || !hasCompanyColumn(event.metadata)) {
      return;
    }
    const row = event.databaseEntity ?? event.entity;
    // A partial entity (remove({ id })) says nothing about its owner; the
    // query filter still limits the DELETE to the caller's own rows.
    if (!row || !(COMPANY_PROPERTY in row)) {
      return;
    }
    const owner = row[COMPANY_PROPERTY];
    if (owner && owner !== companyId) {
      throw new ForbiddenException('Cannot modify a record of another company');
    }
    if (owner == null) {
      assertMayChangeShared();
    }
  }
}

/**
 * Currency columns carry a database default that knows nothing about the
 * company, so an empty one is filled in here from the Company master.
 */
function stampCurrency(event: InsertEvent<any>): void {
  for (const column of event.metadata.columns) {
    if (column.default !== DEFAULT_CURRENCY || event.entity[column.propertyName] != null) {
      continue;
    }
    event.entity[column.propertyName] = companyCurrency(event.entity[COMPANY_PROPERTY]);
  }
}

/** Shared rows (no company) are platform defaults: only a system admin may change them. */
function assertMayChangeShared(): void {
  if (!TenantContext.current()?.isSystemAdmin) {
    throw new ForbiddenException('Shared records are read-only; create your own copy instead');
  }
}
