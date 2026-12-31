import { EntitySubscriberInterface, EventSubscriber, InsertEvent, UpdateEvent } from 'typeorm';

/**
 * Fields a form asks for that have no column of their own. They are named on
 * the entity and kept together in its nullable jsonb column `details`:
 *
 *   @ExtraFields('severity', 'estimatedCost')
 *   @Entity('production_downtime_records')
 *   export class DowntimeRecord { ... @Column({ type: 'jsonb', nullable: true }) details }
 *
 * EntityBodyPipe accepts the named fields, a loaded record carries them as
 * ordinary properties, and an edit that sends only some of them keeps the rest.
 * A field that is filtered or sorted on in SQL needs a real column instead.
 */
export const EXTRA_FIELDS_COLUMN = 'details';

type Row = Record<string, unknown>;

const declared = new WeakMap<Function, ReadonlySet<string>>();
const NONE: ReadonlySet<string> = new Set();

export function ExtraFields(...names: string[]): ClassDecorator {
  return (target) => {
    declared.set(target, new Set(names));
  };
}

/** The extra fields named on an entity class. */
export function extraFieldsOf(entity: unknown): ReadonlySet<string> {
  return (typeof entity === 'function' && declared.get(entity)) || NONE;
}

/**
 * For a body that did not go through EntityBodyPipe: puts the extra fields it
 * carries into `details`, where the save looks for them.
 */
export function foldExtraFields<T extends object>(entity: Function, body: T): T {
  const out: Row = { ...(body as Row) };
  const extra: Row = {};
  for (const name of extraFieldsOf(entity)) {
    if (out[name] !== undefined) extra[name] = out[name];
    delete out[name];
  }
  if (!Object.keys(extra).length) return body;
  out[EXTRA_FIELDS_COLUMN] = { ...(isRow(out.details) ? out.details : {}), ...extra };
  return out as T;
}

const isRow = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Shows the kept fields as properties of the record. */
function spread(fields: ReadonlySet<string>, row: Row): void {
  const kept = row[EXTRA_FIELDS_COLUMN];
  if (!isRow(kept)) return;
  for (const name of fields) if (kept[name] !== undefined) row[name] = kept[name];
}

/**
 * Collects the fields for saving: what is already on the record, then what the
 * edit put in `details`. A property set by a service counts as well.
 */
function gather(fields: ReadonlySet<string>, row: Row): void {
  const sent = isRow(row[EXTRA_FIELDS_COLUMN]) ? (row[EXTRA_FIELDS_COLUMN] as Row) : {};
  const all: Row = {};
  for (const name of fields) if (row[name] !== undefined) all[name] = row[name];
  Object.assign(all, sent);
  if (Object.keys(all).length) row[EXTRA_FIELDS_COLUMN] = all;
}

@EventSubscriber()
export class ExtraFieldsSubscriber implements EntitySubscriberInterface<any> {
  afterLoad(entity: any, event?: { metadata: { target: unknown } }): void {
    const fields = extraFieldsOf(event?.metadata.target);
    if (fields.size && entity) spread(fields, entity);
  }

  beforeInsert(event: InsertEvent<any>): void {
    this.gather(event);
  }

  beforeUpdate(event: UpdateEvent<any>): void {
    this.gather(event);
  }

  afterInsert(event: InsertEvent<any>): void {
    this.spread(event);
  }

  afterUpdate(event: UpdateEvent<any>): void {
    this.spread(event);
  }

  private gather(event: { entity?: any; metadata: { target: unknown } }): void {
    const fields = extraFieldsOf(event.metadata.target);
    if (fields.size && event.entity) gather(fields, event.entity);
  }

  private spread(event: { entity?: any; metadata: { target: unknown } }): void {
    const fields = extraFieldsOf(event.metadata.target);
    if (fields.size && event.entity) spread(fields, event.entity);
  }
}
