import { EntitySubscriberInterface, EventSubscriber, UpdateEvent } from 'typeorm';
import { assertNotOwnRecord, isApprovalTransition } from './segregation-of-duties';

/**
 * Enforces separation of duties for TypeORM entities: a save() that sets an
 * approval field (approvedBy, approvedAt, ...) on a row the current user
 * raised is refused. See segregation-of-duties.ts.
 *
 * beforeUpdate only has the stored row (databaseEntity) for save(); a bare
 * repository.update() has none and is not checked here. Approval flows load
 * the record and save it, so they are covered.
 */
@EventSubscriber()
export class SegregationOfDutiesSubscriber implements EntitySubscriberInterface<any> {
  beforeUpdate(event: UpdateEvent<any>): void {
    if (!event.entity || !event.databaseEntity) {
      return;
    }
    if (isApprovalTransition(event.databaseEntity, event.entity as Record<string, unknown>)) {
      assertNotOwnRecord(event.databaseEntity);
    }
  }
}
