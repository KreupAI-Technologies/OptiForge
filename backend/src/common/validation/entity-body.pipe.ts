import { BadRequestException, Injectable, PipeTransform, Type } from '@nestjs/common';
import { getMetadataArgsStorage } from 'typeorm';
import { EXTRA_FIELDS_COLUMN, extraFieldsOf } from './extra-fields';

/**
 * Validates a request body against a TypeORM entity's own column definitions,
 * for endpoints that used to take `any` or `Partial<Entity>`.
 *
 * - Only columns and relations of the entity are accepted; unknown keys are
 *   dropped. Child rows are validated against their own entity; links to other
 *   records are reduced to an id (see collectRelation).
 * - Fields named with @ExtraFields on the entity are kept in its `details` column.
 * - Server-owned columns are dropped: primary/generated keys, created/updated/
 *   deleted timestamps and version.
 * - Each value is checked against the column type: numbers, booleans, dates,
 *   enums, uuids, string length, JSON. Numeric strings are accepted for
 *   number columns (TypeORM returns decimals as strings), "true"/"false" for
 *   booleans and numbers for text, as Postgres would have accepted them.
 * - null for a NOT NULL column is refused. Missing required columns are left
 *   to the database, which knows the defaults.
 *
 * Usage: `@Body(new EntityBodyPipe(StandardCost)) body`, on create and update
 * alike (fields are never required here).
 */
export interface EntityBodyOptions {
  /** Extra properties that are not columns but the handler needs (e.g. lines). */
  allow?: string[];
  /** Columns the client may not set even though they are regular columns. */
  deny?: string[];
}

interface ColumnRule {
  property: string;
  kind:
    | 'number'
    | 'integer'
    | 'boolean'
    | 'date'
    | 'time'
    | 'string'
    | 'uuid'
    | 'enum'
    | 'json'
    | 'array'
    | 'any';
  nullable: boolean;
  length?: number;
  enumValues?: unknown[];
}

const SERVER_OWNED_MODES = new Set([
  'createDate',
  'updateDate',
  'deleteDate',
  'version',
  'treeChildrenCount',
  'treeLevel',
  'objectId',
  'virtual',
  'virtual-property',
]);
// companyId is not dropped: the tenant interceptor has already replaced it
// with the caller's company before pipes run.
const ALWAYS_DENIED = new Set(['__proto__', 'constructor', 'prototype']);
/**
 * Columns that record a decision (who approved, rejected or posted it and
 * when). Only the action endpoints set them; a create or edit body that sends
 * them has them dropped, so a plain edit can't make a record look approved.
 * A route that needs one names it in `allow`.
 */
export const DECISION_RECORD_FIELDS = new Set([
  'approvedBy',
  'approvedById',
  'approvedByName',
  'approvedAt',
  'approvalDate',
  'rejectedBy',
  'rejectedById',
  'rejectedByName',
  'rejectedAt',
  'postedBy',
  'postedAt',
  'decidedBy',
  'decidedAt',
]);
const INTEGER_TYPES = new Set([
  'int',
  'integer',
  'int2',
  'int4',
  'int8',
  'smallint',
  'bigint',
  'tinyint',
  'mediumint',
]);
const NUMBER_TYPES = new Set([
  'decimal',
  'numeric',
  'float',
  'float4',
  'float8',
  'double',
  'double precision',
  'real',
  'money',
  'dec',
]);
const DATE_TYPES = new Set([
  'date',
  'timestamp',
  'timestamptz',
  'timestamp without time zone',
  'timestamp with time zone',
  'datetime',
]);
// SQL time-of-day columns hold "08:00" or "08:00:30.5+05:30", not a date.
const TIME_TYPES = new Set(['time', 'timetz', 'time without time zone', 'time with time zone']);
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,6})?)?(Z|[+-]\d{2}(:?\d{2})?)?$/;
const STRING_TYPES = new Set([
  'varchar',
  'character varying',
  'char',
  'character',
  'text',
  'citext',
  'nvarchar',
  'string',
  'inet',
  'cidr',
]);
const JSON_TYPES = new Set(['json', 'jsonb', 'simple-json']);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ruleCache = new WeakMap<Function, Map<string, ColumnRule>>();

export function entityColumnRules(entity: Function): Map<string, ColumnRule> {
  const cached = ruleCache.get(entity);
  if (cached) {
    return cached;
  }

  const storage = getMetadataArgsStorage();
  const chain: Function[] = [];
  for (
    let t: any = entity;
    t && t !== Function.prototype && t !== Object;
    t = Object.getPrototypeOf(t)
  ) {
    chain.push(t);
  }
  const generated = new Set(
    storage.generations
      .filter((g) => chain.includes(g.target as Function))
      .map((g) => g.propertyName),
  );
  const rules = new Map<string, ColumnRule>();

  for (const col of storage.columns.filter((c) => chain.includes(c.target as Function))) {
    const opts: any = col.options || {};
    if (
      rules.has(col.propertyName) ||
      SERVER_OWNED_MODES.has(col.mode) ||
      opts.primary ||
      generated.has(col.propertyName)
    ) {
      continue;
    }
    if (opts.insert === false && opts.update === false) {
      continue;
    }
    rules.set(col.propertyName, toRule(entity, col.propertyName, opts, col.mode === 'array'));
  }
  // A property declared as both a column and something server-owned in a
  // parent class must stay out.
  for (const col of storage.columns.filter((c) => chain.includes(c.target as Function))) {
    if (
      SERVER_OWNED_MODES.has(col.mode) ||
      (col.options as any)?.primary ||
      generated.has(col.propertyName)
    ) {
      rules.delete(col.propertyName);
    }
  }
  ruleCache.set(entity, rules);
  return rules;
}

function toRule(entity: Function, property: string, opts: any, isArrayMode: boolean): ColumnRule {
  const nullable = !!opts.nullable;
  if (opts.array || isArrayMode) {
    return { property, kind: 'array', nullable };
  }
  if (opts.enum) {
    const values = Array.isArray(opts.enum) ? opts.enum : Object.values(opts.enum);
    return { property, kind: 'enum', nullable, enumValues: values };
  }
  let type: string | undefined =
    typeof opts.type === 'string' ? opts.type.toLowerCase() : undefined;
  if (!type && typeof opts.type === 'function') {
    type = (
      { Number: 'numeric', String: 'varchar', Boolean: 'boolean', Date: 'timestamp' } as Record<
        string,
        string
      >
    )[opts.type.name];
  }
  if (!type) {
    const design = Reflect.getMetadata?.('design:type', entity.prototype, property);
    type =
      design === Number
        ? 'numeric'
        : design === Boolean
          ? 'boolean'
          : design === Date
            ? 'timestamp'
            : design === String
              ? 'varchar'
              : design === Array
                ? 'simple-array'
                : undefined;
  }
  if (!type) {
    return { property, kind: 'any', nullable };
  }
  if (type === 'uuid') {
    return { property, kind: 'uuid', nullable };
  }
  if (type === 'boolean' || type === 'bool') {
    return { property, kind: 'boolean', nullable };
  }
  if (INTEGER_TYPES.has(type)) {
    return { property, kind: 'integer', nullable };
  }
  if (NUMBER_TYPES.has(type)) {
    return { property, kind: 'number', nullable };
  }
  if (TIME_TYPES.has(type)) {
    return { property, kind: 'time', nullable };
  }
  if (DATE_TYPES.has(type)) {
    return { property, kind: 'date', nullable };
  }
  if (JSON_TYPES.has(type)) {
    return { property, kind: 'json', nullable };
  }
  if (type === 'simple-array') {
    return { property, kind: 'array', nullable };
  }
  if (STRING_TYPES.has(type)) {
    const length = typeof opts.length === 'number' ? opts.length : Number(opts.length) || undefined;
    return { property, kind: 'string', nullable, length };
  }
  return { property, kind: 'any', nullable };
}

/** The lenient conversions Postgres would have applied anyway. */
function coerce(rule: ColumnRule, value: unknown): unknown {
  if (rule.kind === 'boolean' && (value === 'true' || value === 'false')) {
    return value === 'true';
  }
  if (rule.kind === 'string' && (typeof value === 'number' || typeof value === 'bigint')) {
    return String(value);
  }
  return value;
}

function checkValue(rule: ColumnRule, value: unknown): string | null {
  switch (rule.kind) {
    case 'integer': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      return typeof n === 'number' && Number.isInteger(n) ? null : 'must be a whole number';
    }
    case 'number': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      return typeof n === 'number' && Number.isFinite(n) ? null : 'must be a number';
    }
    case 'boolean':
      return typeof value === 'boolean' ? null : 'must be true or false';
    case 'time':
      return typeof value === 'string' && TIME_RE.test(value.trim())
        ? null
        : 'must be a time (HH:MM)';
    case 'date':
      return (typeof value === 'string' || value instanceof Date) &&
        !Number.isNaN(new Date(value as any).getTime())
        ? null
        : 'must be a date';
    case 'uuid':
      return typeof value === 'string' && UUID_RE.test(value) ? null : 'must be a UUID';
    case 'enum':
      return rule.enumValues!.includes(value)
        ? null
        : `must be one of: ${rule.enumValues!.join(', ')}`;
    case 'string':
      if (typeof value !== 'string') {
        return 'must be text';
      }
      return rule.length && value.length > rule.length
        ? `must be at most ${rule.length} characters`
        : null;
    case 'array':
      return Array.isArray(value) ? null : 'must be a list';
    case 'json':
      return value !== null && typeof value === 'object' ? null : 'must be an object or list';
    default:
      return typeof value === 'function' ? 'is not allowed' : null;
  }
}

export function validateEntityBody(
  entity: Function,
  body: unknown,
  options: EntityBodyOptions = {},
): Record<string, unknown> {
  if (body === undefined || body === null) {
    body = {};
  }
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Request body must be an object');
  }
  const errors: string[] = [];
  const out = collect(entity, body as Record<string, unknown>, options, '', 0, errors);
  if (errors.length) {
    throw new BadRequestException({ message: errors, error: 'Bad Request', statusCode: 400 });
  }
  return out;
}

/** How deep child rows (order lines, their sub-lines) may nest in one body. */
const MAX_CHILD_DEPTH = 2;

function collect(
  entity: Function,
  body: Record<string, unknown>,
  options: EntityBodyOptions,
  path: string,
  depth: number,
  errors: string[],
): Record<string, unknown> {
  const rules = entityColumnRules(entity);
  const relations = entityRelationRules(entity);
  const extras = extraFieldsOf(entity);
  const extra: Record<string, unknown> = {};
  const allow = new Set(depth === 0 ? (options.allow ?? []) : []);
  const deny = new Set(depth === 0 ? (options.deny ?? []) : []);
  const out: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(body)) {
    let value = raw;
    if (ALWAYS_DENIED.has(key) || deny.has(key)) {
      continue;
    }
    if (DECISION_RECORD_FIELDS.has(key) && !allow.has(key)) {
      continue;
    }
    if (allow.has(key)) {
      out[key] = value;
      continue;
    }
    const relation = relations.get(key);
    if (relation && value !== undefined) {
      const kept = collectRelation(relation, value, options, `${path}${key}`, depth, errors);
      if (kept !== undefined) {
        out[key] = kept;
      }
      continue;
    }
    if (extras.has(key)) {
      if (value !== undefined) extra[key] = value;
      continue;
    }
    const rule = rules.get(key);
    if (!rule || value === undefined) {
      continue;
    }
    // Forms send '' for an untouched number/date field; treat it as "no value".
    if (value === '' && rule.kind !== 'string' && rule.kind !== 'any') {
      value = null;
    }
    if (value === null) {
      if (rule.nullable) {
        out[key] = null;
      } else {
        errors.push(`${path}${key} cannot be empty`);
      }
      continue;
    }
    value = coerce(rule, value);
    const problem = checkValue(rule, value);
    if (problem) {
      errors.push(`${path}${key} ${problem}`);
    } else {
      out[key] = value;
    }
  }
  if (Object.keys(extra).length) {
    out[EXTRA_FIELDS_COLUMN] = { ...(out[EXTRA_FIELDS_COLUMN] as object), ...extra };
  }
  return out;
}

/**
 * Relations:
 * - to-many child rows (order lines) are validated against the child entity,
 *   up to MAX_CHILD_DEPTH levels, so cascades keep working;
 * - a to-one link or a many-to-many entry is reduced to its id, so a body can
 *   point at another record but never rewrite it through a cascade.
 */
function collectRelation(
  relation: RelationRule,
  value: unknown,
  options: EntityBodyOptions,
  path: string,
  depth: number,
  errors: string[],
): unknown {
  if (value === null) {
    return relation.kind === 'to-one' ? null : undefined;
  }
  if (relation.kind === 'to-one') {
    return idReference(value);
  }
  if (!Array.isArray(value)) {
    errors.push(`${path} must be a list`);
    return undefined;
  }
  if (relation.kind === 'many-to-many') {
    return value.map(idReference).filter((v) => v !== undefined);
  }
  const target = relation.target();
  if (!target || depth >= MAX_CHILD_DEPTH) {
    return undefined;
  }
  return value.map((item, i) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      errors.push(`${path}[${i}] must be an object`);
      return {};
    }
    const row = collect(
      target,
      item as Record<string, unknown>,
      options,
      `${path}[${i}].`,
      depth + 1,
      errors,
    );
    // An existing child keeps its id. Without it TypeORM sees the saved list
    // as all-new rows and unlinks (or, with orphan delete, deletes) every
    // child that is already there.
    const id = idReference(item)?.id;
    if (id !== undefined) {
      row.id = id;
    }
    return row;
  });
}

function idReference(value: unknown): { id: unknown } | undefined {
  if (value !== null && typeof value === 'object' && 'id' in (value as object)) {
    const id = (value as { id: unknown }).id;
    if (typeof id === 'string' || typeof id === 'number') {
      return { id };
    }
  }
  return undefined;
}

interface RelationRule {
  kind: 'to-one' | 'one-to-many' | 'many-to-many';
  target: () => Function | undefined;
}

const relationCache = new WeakMap<Function, Map<string, RelationRule>>();

export function entityRelationRules(entity: Function): Map<string, RelationRule> {
  const cached = relationCache.get(entity);
  if (cached) {
    return cached;
  }
  const storage = getMetadataArgsStorage();
  const chain = inheritanceChain(entity);
  const rules = new Map<string, RelationRule>();
  for (const rel of storage.relations.filter((r) => chain.includes(r.target as Function))) {
    if (rules.has(rel.propertyName)) {
      continue;
    }
    const kind =
      rel.relationType === 'one-to-many'
        ? 'one-to-many'
        : rel.relationType === 'many-to-many'
          ? 'many-to-many'
          : 'to-one';
    rules.set(rel.propertyName, { kind, target: () => resolveRelationTarget(rel.type) });
  }
  relationCache.set(entity, rules);
  return rules;
}

function resolveRelationTarget(type: unknown): Function | undefined {
  // TypeORM stores relation targets as `() => Child` thunks or entity names.
  const resolved = typeof type === 'function' ? (type as () => unknown)() : type;
  if (typeof resolved === 'string') {
    const table = getMetadataArgsStorage().tables.find(
      (t) => typeof t.target === 'function' && (t.target.name === resolved || t.name === resolved),
    );
    return table?.target as Function | undefined;
  }
  return typeof resolved === 'function' ? (resolved as Function) : undefined;
}

function inheritanceChain(entity: Function): Function[] {
  const chain: Function[] = [];
  for (
    let t: any = entity;
    t && t !== Function.prototype && t !== Object;
    t = Object.getPrototypeOf(t)
  ) {
    chain.push(t);
  }
  return chain;
}

@Injectable()
export class EntityBodyPipe implements PipeTransform {
  constructor(
    private readonly entity: Type<unknown> | Function,
    private readonly options: EntityBodyOptions = {},
  ) {}

  transform(value: unknown): Record<string, unknown> {
    return validateEntityBody(this.entity, value, this.options);
  }
}
