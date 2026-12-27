import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  RemoveEvent,
  UpdateEvent,
} from 'typeorm';
import { noteRecordChange } from './approval-watch';

/** Notes every TypeORM write for the approval routing (see approval-watch.ts); Prisma's is in PrismaService. */
@EventSubscriber()
export class ApprovalWatchSubscriber implements EntitySubscriberInterface<any> {
  afterInsert(event: InsertEvent<any>): void {
    note(event);
  }

  afterUpdate(event: UpdateEvent<any>): void {
    note(event);
  }

  afterRemove(event: RemoveEvent<any>): void {
    note(event);
  }
}

function note(event: {
  metadata: { tableName: string };
  entity?: any;
  databaseEntity?: any;
  entityId?: any;
}): void {
  const id = event.databaseEntity?.id ?? event.entity?.id ?? event.entityId;
  noteRecordChange(event.metadata.tableName, typeof id === 'string' ? id : undefined);
}
