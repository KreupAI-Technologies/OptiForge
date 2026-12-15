import { ForbiddenException } from '@nestjs/common';
import { TenantContext, TenantContextValue } from '../tenancy/tenant-context';

/**
 * Separation of duties: nobody approves a record they raised themselves.
 *
 * A record is "theirs" when one of its originator fields names the logged-in
 * user (by user id or login name), or when its employeeId is the employee
 * linked to that user (their own leave, advance, expense claim, payroll line).
 *
 * The rule is enforced centrally rather than in each service:
 * - TypeORM: SegregationOfDutiesSubscriber, on every save() that sets an
 *   approval field;
 * - Prisma: the update hook in PrismaService.
 * Services can also call assertNotOwnRecord() directly.
 *
 * It only applies inside an authenticated request. Jobs, seeders and
 * migrations have no request user and are not checked.
 *
 * ALLOW_SELF_APPROVAL=true turns the rule off for a deployment, for a company
 * too small to have a second approver. It is off by default and logged at
 * startup when set.
 */
export const ORIGINATOR_FIELDS = [
  'createdBy',
  'createdById',
  'requestedBy',
  'requestedById',
  'submittedBy',
  'submittedById',
  'preparedBy',
  'preparedById',
  'raisedBy',
  'raisedById',
  'initiatedBy',
  'initiatedById',
  'appliedBy',
] as const;

/** Fields whose change from empty to set means "this record is being approved". */
export const APPROVAL_FIELDS = [
  'approvedBy',
  'approvedById',
  'approvedAt',
  'approvalDate',
] as const;

export function selfApprovalAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.ALLOW_SELF_APPROVAL === 'true';
}

function isSet(v: unknown): boolean {
  return v !== undefined && v !== null && v !== '';
}

/** True when `after` sets an approval field that `before` did not have. */
export function isApprovalTransition(
  before: Record<string, unknown> | undefined | null,
  after: Record<string, unknown> | undefined | null,
): boolean {
  if (!after) {
    return false;
  }
  return APPROVAL_FIELDS.some((f) => isSet(after[f]) && !isSet(before?.[f]));
}

/** The originator field that ties `record` to the current user, if any. */
export function ownershipConflict(
  record: Record<string, unknown> | undefined | null,
  actor: Pick<TenantContextValue, 'userId' | 'username' | 'employeeId'> | undefined,
): string | null {
  if (!record || !actor) {
    return null;
  }
  const mine = new Set([actor.userId, actor.username].filter(isSet).map(String));
  if (mine.size) {
    for (const f of ORIGINATOR_FIELDS) {
      const v = record[f];
      if (isSet(v) && mine.has(String(v))) {
        return f;
      }
    }
  }
  if (
    isSet(actor.employeeId) &&
    isSet(record.employeeId) &&
    String(record.employeeId) === String(actor.employeeId)
  ) {
    return 'employeeId';
  }
  return null;
}

export function assertNotOwnRecord(
  record: Record<string, unknown> | undefined | null,
  actor: TenantContextValue | undefined = TenantContext.current(),
): void {
  if (!actor || selfApprovalAllowed()) {
    return;
  }
  const field = ownershipConflict(record, actor);
  if (field) {
    throw new ForbiddenException(
      'You cannot approve a record that you raised. Another user must approve it.',
    );
  }
}
