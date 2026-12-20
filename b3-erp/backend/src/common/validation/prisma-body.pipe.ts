import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { DECISION_RECORD_FIELDS } from './entity-body.pipe';

/**
 * Validates a request body against a Prisma model, for endpoints that used to
 * take `any` and pass it straight to `prisma.<model>.create/update`.
 *
 * - Only scalar and enum fields of the model are kept; unknown keys and
 *   relation objects (`company: { connect: ... }`, nested `create`) are dropped,
 *   so a body can set a foreign key but never reach another record through a
 *   nested write.
 * - Server-owned fields are dropped: the id when it has a default,
 *   @updatedAt fields and createdAt/deletedAt.
 * - Values are checked against the field type. Numeric strings are accepted for
 *   Int/Float (and turned into numbers, which Prisma itself would have
 *   refused), date-only strings become dates, '' for a non-text field means
 *   "no value".
 * - Child rows the service writes itself (`items`, `lines`) can be validated
 *   against their own model with `children`.
 *
 * Usage: `@Body(new PrismaBodyPipe('Department')) data`, on create and update
 * alike (fields are never required here; the database knows the defaults).
 */
export interface PrismaBodyOptions {
  /** Extra non-field keys the handler reads, passed through unchanged. */
  allow?: string[];
  /** Fields the client may not set even though they are regular fields. */
  deny?: string[];
  /** Keys holding child rows, validated against the named model. */
  children?: Record<string, string>;
}

interface FieldRule {
  name: string;
  type: string;
  kind: 'scalar' | 'enum';
  isList: boolean;
  isRequired: boolean;
  enumValues?: string[];
  /** Database type from `@db.*`, e.g. 'Time' for a time-of-day column. */
  nativeType?: string;
}

const SERVER_OWNED_NAMES = new Set(['createdAt', 'deletedAt']);
const ALWAYS_DENIED = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_INT = 2 ** 31 - 1;
const ruleCache = new Map<string, Map<string, FieldRule>>();

function modelNameOf(name: string): string {
  const models = Prisma.dmmf.datamodel.models;
  const exact = models.find((m) => m.name === name);
  if (exact) {
    return exact.name;
  }
  // Accept the client accessor form too (`crmSla` for model `CrmSla`).
  const ci = models.find((m) => m.name.toLowerCase() === name.toLowerCase());
  if (!ci) {
    throw new Error(`PrismaBodyPipe: unknown Prisma model "${name}"`);
  }
  return ci.name;
}

export function prismaFieldRules(model: string): Map<string, FieldRule> {
  const name = modelNameOf(model);
  const cached = ruleCache.get(name);
  if (cached) {
    return cached;
  }
  const dmmf = Prisma.dmmf.datamodel;
  const m = dmmf.models.find((x) => x.name === name)!;
  const rules = new Map<string, FieldRule>();
  for (const f of m.fields) {
    if (f.kind === 'object' || f.kind === 'unsupported') {
      continue;
    }
    if ((f.isId && f.hasDefaultValue) || f.isUpdatedAt || SERVER_OWNED_NAMES.has(f.name)) {
      continue;
    }
    if (f.kind === 'enum') {
      const e = dmmf.enums.find((x) => x.name === f.type);
      rules.set(f.name, {
        name: f.name,
        type: f.type,
        kind: 'enum',
        isList: f.isList,
        isRequired: f.isRequired,
        enumValues: e?.values.map((v) => v.name) ?? [],
      });
    } else {
      rules.set(f.name, {
        name: f.name,
        type: f.type,
        kind: 'scalar',
        isList: f.isList,
        isRequired: f.isRequired,
        nativeType: (f.nativeType as [string, unknown] | null | undefined)?.[0],
      });
    }
  }
  ruleCache.set(name, rules);
  return rules;
}

const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(\.\d{1,6})?)?$/;

/** 'HH:MM[:SS]' as the Date Prisma expects for a `@db.Time` field (UTC, 1970-01-01). */
export function timeOfDay(value: string): Date | null {
  return TIME_OF_DAY.test(value.trim()) ? new Date(`1970-01-01T${value.trim()}Z`) : null;
}

/** A `@db.Time` value read through Prisma, back as 'HH:MM:SS'. */
export function formatTimeOfDay(value: Date | null | undefined): string | null {
  return value instanceof Date ? value.toISOString().slice(11, 19) : (value ?? null);
}

function convert(rule: FieldRule, value: unknown): { value?: unknown; error?: string } {
  if (rule.kind === 'enum') {
    return rule.enumValues!.includes(value as string)
      ? { value }
      : { error: `must be one of: ${rule.enumValues!.join(', ')}` };
  }
  switch (rule.type) {
    case 'String':
      if (typeof value === 'number' || typeof value === 'bigint') {
        return { value: String(value) };
      }
      return typeof value === 'string' ? { value } : { error: 'must be text' };
    case 'Int': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      return typeof n === 'number' && Number.isInteger(n) && Math.abs(n) <= MAX_INT
        ? { value: n }
        : { error: 'must be a whole number' };
    }
    case 'BigInt': {
      if (typeof value === 'bigint') {
        return { value };
      }
      const ok =
        (typeof value === 'number' && Number.isSafeInteger(value)) ||
        (typeof value === 'string' && /^-?\d{1,19}$/.test(value.trim()));
      return ok ? { value: BigInt(value as any) } : { error: 'must be a whole number' };
    }
    case 'Float': {
      const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
      return typeof n === 'number' && Number.isFinite(n)
        ? { value: n }
        : { error: 'must be a number' };
    }
    case 'Decimal': {
      // Kept as given (string or number); Prisma keeps full precision from a string.
      const ok =
        (typeof value === 'number' && Number.isFinite(value)) ||
        (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)));
      return ok ? { value } : { error: 'must be a number' };
    }
    case 'Boolean':
      if (value === 'true' || value === 'false') {
        return { value: value === 'true' };
      }
      return typeof value === 'boolean' ? { value } : { error: 'must be true or false' };
    case 'DateTime': {
      if (rule.nativeType === 'Time' && typeof value === 'string') {
        const t = timeOfDay(value);
        return t ? { value: t } : { error: 'must be a time of day (HH:MM or HH:MM:SS)' };
      }
      if (!(typeof value === 'string' || value instanceof Date)) {
        return { error: 'must be a date' };
      }
      const d = new Date(value as string);
      return Number.isNaN(d.getTime()) ? { error: 'must be a date' } : { value: d };
    }
    case 'Json':
      return typeof value === 'function' || typeof value === 'symbol'
        ? { error: 'must be JSON' }
        : { value };
    case 'Bytes':
      return { error: 'cannot be set here' };
    default:
      return { value };
  }
}

export function validatePrismaBody(
  model: string,
  body: unknown,
  options: PrismaBodyOptions = {},
): Record<string, unknown> {
  if (body === undefined || body === null) {
    body = {};
  }
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw new BadRequestException('Request body must be an object');
  }
  const errors: string[] = [];
  const out = collect(model, body as Record<string, unknown>, options, '', errors);
  if (errors.length) {
    throw new BadRequestException({ message: errors, error: 'Bad Request', statusCode: 400 });
  }
  return out;
}

function collect(
  model: string,
  body: Record<string, unknown>,
  options: PrismaBodyOptions,
  path: string,
  errors: string[],
): Record<string, unknown> {
  const rules = prismaFieldRules(model);
  const allow = new Set(options.allow ?? []);
  const deny = new Set(options.deny ?? []);
  const children = options.children ?? {};
  const out: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(body)) {
    let value = raw;
    if (ALWAYS_DENIED.has(key) || deny.has(key) || value === undefined) {
      continue;
    }
    // Who approved/rejected/posted and when: only action endpoints record it.
    if (DECISION_RECORD_FIELDS.has(key) && !allow.has(key)) {
      continue;
    }
    if (children[key]) {
      if (value === null) {
        continue;
      }
      if (!Array.isArray(value)) {
        errors.push(`${path}${key} must be a list`);
        continue;
      }
      out[key] = value.map((item, i) => {
        if (item === null || typeof item !== 'object' || Array.isArray(item)) {
          errors.push(`${path}${key}[${i}] must be an object`);
          return {};
        }
        return collect(
          children[key],
          item as Record<string, unknown>,
          {},
          `${path}${key}[${i}].`,
          errors,
        );
      });
      continue;
    }
    if (allow.has(key)) {
      out[key] = value;
      continue;
    }
    const rule = rules.get(key);
    if (!rule) {
      continue;
    }
    if (value === '' && !(rule.kind === 'scalar' && rule.type === 'String')) {
      value = null;
    }
    if (value === null) {
      if (!rule.isRequired && !rule.isList) {
        out[key] = null;
      } else {
        errors.push(`${path}${key} cannot be empty`);
      }
      continue;
    }
    if (rule.isList) {
      if (!Array.isArray(value)) {
        errors.push(`${path}${key} must be a list`);
        continue;
      }
      const list: unknown[] = [];
      for (const v of value) {
        const r = convert(rule, v);
        if (r.error) {
          errors.push(`${path}${key} items ${r.error}`);
          break;
        }
        list.push(r.value);
      }
      out[key] = list;
      continue;
    }
    const r = convert(rule, value);
    if (r.error) {
      errors.push(`${path}${key} ${r.error}`);
    } else {
      out[key] = r.value;
    }
  }
  return out;
}

@Injectable()
export class PrismaBodyPipe implements PipeTransform {
  constructor(
    private readonly model: string,
    private readonly options: PrismaBodyOptions = {},
  ) {
    // Fail at startup, not on the first request, when a model name is wrong.
    prismaFieldRules(model);
    for (const child of Object.values(options.children ?? {})) {
      prismaFieldRules(child);
    }
  }

  transform(value: unknown): Record<string, unknown> {
    return validatePrismaBody(this.model, value, this.options);
  }
}
