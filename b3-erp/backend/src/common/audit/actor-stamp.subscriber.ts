import {
  EntityMetadata,
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  UpdateEvent,
} from 'typeorm';
import { TenantContext } from '../tenancy/tenant-context';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether `value` fits the entity's `property` column (uuid columns take only uuids). */
function fits(metadata: EntityMetadata | undefined, property: string, value: string): boolean {
  const col = metadata?.findColumnWithPropertyName(property);
  if (!col) return false;
  const type = String(col.type).toLowerCase();
  if (type === 'uuid') return UUID.test(value);
  return col.type === String || type.includes('char') || type === 'text';
}

/**
 * Fills "who" columns the request did not set, from the signed-in user:
 * `createdBy` on insert and `updatedBy` on update. Separation of duties
 * (segregation-of-duties.ts) recognises a user's own record by these
 * originator fields, so a create that omitted createdBy could otherwise be
 * approved by the same person. A value already set (by the service, or by
 * RequestIntegrityInterceptor from the session) is kept. Jobs, seeders and
 * migrations have no request user and are left alone.
 */
@EventSubscriber()
export class ActorStampSubscriber implements EntitySubscriberInterface<any> {
  beforeInsert(event: InsertEvent<any>): void {
    const userId = TenantContext.current()?.userId;
    const e = event.entity as Record<string, unknown> | undefined;
    if (!userId || !e) return;
    if (
      (e.createdBy === undefined || e.createdBy === null || e.createdBy === '') &&
      fits(event.metadata, 'createdBy', userId)
    ) {
      e.createdBy = userId;
    }
  }

  beforeUpdate(event: UpdateEvent<any>): void {
    const userId = TenantContext.current()?.userId;
    const e = event.entity as Record<string, unknown> | undefined;
    if (!userId || !e || !event.metadata) return;
    if (fits(event.metadata, 'updatedBy', userId)) {
      e.updatedBy = userId;
    }
  }
}
