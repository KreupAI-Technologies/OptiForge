import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

/**
 * Global backstop for request bodies that have no DTO class.
 *
 * Nest's ValidationPipe skips a body typed `any`, `Partial<T>`, `Record<...>`
 * or an inline `{ ... }` type: TypeScript erases those to `Object`, so there is
 * nothing to validate against. Handlers that pass such a body straight to the
 * ORM carry a model-specific pipe (EntityBodyPipe / PrismaBodyPipe); this pipe
 * covers every other untyped body, including ones added later:
 *
 * - the body must be a JSON object, or a list of objects;
 * - keys that reach the prototype (`__proto__`, `constructor`, `prototype`)
 *   are removed at every depth;
 * - nesting deeper than MAX_DEPTH and more than MAX_NODES values are refused,
 *   so one request cannot make the server walk an unbounded structure;
 * - nested ORM write operators (`connect`, `connectOrCreate`, `create`,
 *   `createMany`, `upsert`, `set`, `disconnect`, `delete`, `deleteMany`,
 *   `update`, `updateMany`) inside an object are refused: no client form sends
 *   them, and a handler that spreads the body into a Prisma call would
 *   otherwise let the client link or write records in another company.
 *
 * Bodies with a DTO class, and single fields read with `@Body('name')`, are
 * left to ValidationPipe.
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const NESTED_WRITE_KEYS = new Set([
  'connect',
  'connectOrCreate',
  'create',
  'createMany',
  'upsert',
  'set',
  'disconnect',
  'delete',
  'deleteMany',
  'update',
  'updateMany',
]);
export const MAX_DEPTH = 8;
export const MAX_NODES = 20000;

function isUntyped(metadata: ArgumentMetadata): boolean {
  return (
    metadata.type === 'body' &&
    !metadata.data &&
    (metadata.metatype === undefined || metadata.metatype === Object)
  );
}

export function sanitizeUntypedBody(value: unknown): unknown {
  if (value === undefined || value === null) {
    return value;
  }
  if (typeof value !== 'object') {
    throw new BadRequestException('Request body must be a JSON object');
  }
  let nodes = 0;
  const walk = (v: unknown, depth: number, path: string): unknown => {
    nodes += 1;
    if (nodes > MAX_NODES) {
      throw new BadRequestException('Request body is too large');
    }
    if (v === null || typeof v !== 'object' || v instanceof Date) {
      return v;
    }
    if (depth > MAX_DEPTH) {
      throw new BadRequestException(`Request body is nested too deeply at ${path || 'root'}`);
    }
    if (Array.isArray(v)) {
      return v.map((item, i) => walk(item, depth + 1, `${path}[${i}]`));
    }
    const out: Record<string, unknown> = {};
    const entries = Object.entries(v as Record<string, unknown>);
    // An object that holds only nested-write operators is a Prisma relation
    // write (`{ company: { connect: { id } } }`), not data.
    const ops = entries.filter(([k]) => NESTED_WRITE_KEYS.has(k));
    if (depth > 0 && ops.length && ops.length === entries.length) {
      const opValue = ops[0][1];
      if (opValue !== null && typeof opValue === 'object') {
        throw new BadRequestException(`${path} cannot write related records`);
      }
    }
    for (const [k, child] of entries) {
      if (DANGEROUS_KEYS.has(k)) {
        continue;
      }
      out[k] = walk(child, depth + 1, path ? `${path}.${k}` : k);
    }
    return out;
  };
  return walk(value, 0, '');
}

@Injectable()
export class UntypedBodyPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    return isUntyped(metadata) ? sanitizeUntypedBody(value) : value;
  }
}
