import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  RemoveEvent,
  SoftRemoveEvent,
  RecoverEvent,
  UpdateEvent,
} from 'typeorm';
import {
  auditActor,
  entityIdOf,
  isAudited,
  safeValue,
  snapshot,
  writeAudit,
} from './audit-recorder';

/**
 * Records inserts, updates and removals made through entities
 * (save/insert/remove/softRemove/recover), in the same transaction as the
 * change. Bulk Repository.update/delete and query-builder writes have no
 * entity; installAuditQueryHooks records those.
 */
@EventSubscriber()
export class AuditSubscriber implements EntitySubscriberInterface<any> {
  async afterInsert(event: InsertEvent<any>): Promise<void> {
    if (!isAudited(event.metadata) || !auditActor()) {
      return;
    }
    await writeAudit(event.manager, event.metadata, [
      {
        action: 'insert',
        entityId: entityIdOf(event.metadata, event.entity),
        companyId: event.entity?.companyId,
        changes: snapshot(event.metadata, event.entity),
      },
    ]);
  }

  async afterUpdate(event: UpdateEvent<any>): Promise<void> {
    // A query-builder update arrives with only the SET values: handled by the hook.
    if (!event.databaseEntity && !(event.updatedColumns?.length > 0)) {
      return;
    }
    if (!isAudited(event.metadata) || !auditActor()) {
      return;
    }
    const changes: Record<string, unknown> = {};
    for (const column of event.updatedColumns ?? []) {
      const to = safeValue(column.propertyName, column.getEntityValue(event.entity as object));
      const from = event.databaseEntity
        ? safeValue(column.propertyName, column.getEntityValue(event.databaseEntity))
        : undefined;
      changes[column.propertyPath] = from === undefined ? { to } : { from, to };
    }
    if (Object.keys(changes).length === 0) {
      return;
    }
    await writeAudit(event.manager, event.metadata, [
      {
        action: 'update',
        entityId: entityIdOf(event.metadata, event.databaseEntity ?? (event.entity as object)),
        companyId: (event.databaseEntity ?? (event.entity as any))?.companyId,
        changes,
      },
    ]);
  }

  async afterRemove(event: RemoveEvent<any>): Promise<void> {
    if (!event.databaseEntity && !event.entity) {
      return;
    } // query-builder delete: the hook records it
    await this.removal('remove', event);
  }

  async afterSoftRemove(event: SoftRemoveEvent<any>): Promise<void> {
    if (!event.databaseEntity && !event.entity) {
      return;
    }
    await this.removal('soft-remove', event);
  }

  async afterRecover(event: RecoverEvent<any>): Promise<void> {
    if (!event.databaseEntity && !event.entity) {
      return;
    }
    await this.removal('recover', event);
  }

  private async removal(
    action: 'remove' | 'soft-remove' | 'recover',
    event: RemoveEvent<any> | SoftRemoveEvent<any> | RecoverEvent<any>,
  ): Promise<void> {
    if (!isAudited(event.metadata) || !auditActor()) {
      return;
    }
    const row = event.databaseEntity ?? event.entity;
    const entityId =
      (event as RemoveEvent<any>).entityId !== undefined &&
      (event as RemoveEvent<any>).entityId !== null
        ? String(
            typeof (event as RemoveEvent<any>).entityId === 'object'
              ? Object.values((event as RemoveEvent<any>).entityId).join(':')
              : (event as RemoveEvent<any>).entityId,
          )
        : entityIdOf(event.metadata, row);
    await writeAudit(event.manager, event.metadata, [
      {
        action,
        entityId,
        companyId: row?.companyId,
        changes: action === 'remove' ? snapshot(event.metadata, row) : null,
      },
    ]);
  }
}
