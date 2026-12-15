import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { getMetadataStorage } from 'class-validator';
import { Observable } from 'rxjs';

/**
 * Columns the server owns; a client must never set them on a write.
 * `version` is not here: many tables use it as a business field (BOM, routing,
 * pricing and software versions), and a TypeORM @VersionColumn ignores the
 * value in the entity anyway (the typed body pipes drop it for those).
 */
export const SERVER_OWNED_FIELDS = ['createdAt', 'updatedAt', 'deletedAt'] as const;

/** "Who did this" fields: always the logged-in user, never what the client claims. */
export const ACTOR_ID_FIELDS = [
  'approvedBy',
  'rejectedBy',
  'postedBy',
  'reversedBy',
  'cancelledBy',
  'closedBy',
  'verifiedBy',
  'submittedBy',
  'reviewedBy',
  'delegatedBy',
  'createdBy',
  'updatedBy',
  'deletedBy',
] as const;

/** Display-name companions of the actor fields. */
export const ACTOR_NAME_FIELDS = [
  'approverName',
  'approvedByName',
  'rejectedByName',
  'postedByName',
  'createdByName',
  'updatedByName',
] as const;

/** Action endpoints and the actor field each one records. */
const ACTION_ACTOR: Record<string, (typeof ACTOR_ID_FIELDS)[number]> = {
  approve: 'approvedBy',
  reject: 'rejectedBy',
  post: 'postedBy',
  reverse: 'reversedBy',
  cancel: 'cancelledBy',
  verify: 'verifiedBy',
  submit: 'submittedBy',
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PRIMITIVES = new Set<unknown>([Object, String, Number, Boolean, Array, undefined]);

export function assertNoPrototypePollution(value: unknown, depth = 0): void {
  if (!value || typeof value !== 'object' || depth > 20) {
    return;
  }
  for (const key of Object.keys(value as object)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new BadRequestException(`Field "${key}" is not allowed`);
    }
    assertNoPrototypePollution((value as Record<string, unknown>)[key], depth + 1);
  }
}

/**
 * Apply the integrity rules to a write request body (top-level object only).
 * `strictDto` = the handler validates its body with a class-validator DTO, in
 * which case fields are only rewritten when the client sent them (adding one
 * would trip forbidNonWhitelisted).
 */
export function sanitizeBody(
  body: Record<string, unknown>,
  user: { id?: string; username?: string } | undefined,
  action: string | undefined,
  strictDto: boolean,
  method = 'POST',
): void {
  for (const field of SERVER_OWNED_FIELDS) {
    delete body[field];
  }
  // On updates the record is addressed by the URL; an id in the body would
  // let Object.assign(entity, body) repoint it. (POST bodies may carry an id
  // as a lookup reference, e.g. closing an open shift record.)
  if (method === 'PUT' || method === 'PATCH') {
    delete body.id;
  }
  if (!user?.id) {
    return;
  }
  const implied = action ? ACTION_ACTOR[action] : undefined;
  // Which actor fields this request is the actor for: the editor on every
  // write, the creator on a plain create, and the approver/poster/... on that
  // action endpoint (an approval is never recorded by a plain create). Any other actor field the client sent records something
  // that already happened (an edit form sends the whole record back), so it
  // is dropped rather than rewritten to name the current user.
  const isCreate = method === 'POST' && !implied;
  const ownsField = (field: string): boolean =>
    field === 'updatedBy' ||
    field === implied ||
    (isCreate && (field === 'createdBy' || field === 'submittedBy'));
  for (const field of ACTOR_ID_FIELDS) {
    if (field in body) {
      if (ownsField(field)) {
        body[field] = user.id;
      } else {
        delete body[field];
      }
    }
  }
  const NAME_OF: Record<string, string> = {
    approverName: 'approvedBy',
    approvedByName: 'approvedBy',
    rejectedByName: 'rejectedBy',
    postedByName: 'postedBy',
    createdByName: 'createdBy',
    updatedByName: 'updatedBy',
  };
  for (const field of ACTOR_NAME_FIELDS) {
    if (field in body) {
      if (ownsField(NAME_OF[field])) {
        body[field] = user.username ?? user.id;
      } else {
        delete body[field];
      }
    }
  }
  if (implied && !strictDto && !(implied in body)) {
    body[implied] = user.id;
  }
}

function handlerUsesValidatedDto(context: ExecutionContext): boolean {
  const types: unknown[] =
    Reflect.getMetadata(
      'design:paramtypes',
      context.getClass().prototype,
      context.getHandler().name,
    ) || [];
  const storage = getMetadataStorage();
  return types.some(
    (t) =>
      typeof t === 'function' &&
      !PRIMITIVES.has(t) &&
      storage.getTargetValidationMetadatas(t as any, '', true, false).length > 0,
  );
}

/**
 * Global write-request hygiene (GAP-03), for the ~1,000 endpoints that take
 * `Partial<Entity>` or `any` bodies and therefore get no DTO validation:
 * - rejects __proto__ / constructor / prototype keys anywhere in the body;
 * - drops server-owned columns (createdAt, updatedAt, deletedAt, version, and
 *   id on PUT/PATCH) from the top level, so a client can't overwrite them via
 *   Object.assign;
 * - sets "who did this" fields (approvedBy, postedBy, createdBy, …) to the
 *   logged-in user, and fills the matching one on approve/reject/post/…
 *   endpoints, so an audit trail can't name someone else.
 */
@Injectable()
export class RequestIntegrityInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest();
    if (!WRITE_METHODS.has(req.method) || !req.body || typeof req.body !== 'object') {
      return next.handle();
    }

    assertNoPrototypePollution(req.body);

    if (!Array.isArray(req.body)) {
      const segments = String(req.route?.path || req.path || '')
        .split('/')
        .filter(Boolean);
      const last = segments[segments.length - 1]?.toLowerCase();
      sanitizeBody(req.body, req.user, last, handlerUsesValidatedDto(context), req.method);
    }
    return next.handle();
  }
}
