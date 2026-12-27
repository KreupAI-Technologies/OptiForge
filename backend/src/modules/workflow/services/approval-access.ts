import { AUTHENTICATED, ROUTE_MODULES, hasPermission } from '../../../common/access';
import { selfApprovalAllowed } from '../../../common/approvals/segregation-of-duties';

/** The signed-in user as the JWT strategy puts it on the request. */
export interface ApprovalCaller {
  id?: string;
  username?: string;
  isSystemAdmin?: boolean;
  permissions?: string[];
}

/** Steps and creators name a user by id or, in older rows, by username. */
export function callerIds(caller: ApprovalCaller | undefined): string[] {
  return [caller?.id, caller?.username].filter((v): v is string => !!v);
}

const HOLDERS = 'permission:';
const ACTIONS = ['APPROVE', 'EDIT', 'CREATE'];
const MODULES = [...new Set(Object.values(ROUTE_MODULES))].filter((m) => m !== AUTHENTICATED);

/**
 * A step may name a permission instead of a person: whoever holds it can
 * decide. This is that step's approverId.
 */
export const holdersOf = (permission: string): string => HOLDERS + permission;

/** The permission a step waits for, or null when it names a person. */
export const permissionOf = (approverId?: string | null): string | null =>
  approverId?.startsWith(HOLDERS) ? approverId.slice(HOLDERS.length) : null;

/** `permission:PROCUREMENT_APPROVE` as the screens show it: "Procurement approvers". */
export function holdersName(approverId?: string | null): string | null {
  const permission = permissionOf(approverId);
  if (!permission) {
    return null;
  }
  const area = permission.replace(/_[A-Z]+$/, '').replace(/_CONFIDENTIAL$/, '');
  if (area === 'ADMIN') {
    return 'Administrators';
  }
  return `${area.length <= 2 ? area : area[0] + area.slice(1).toLowerCase()} approvers`;
}

/** Everything a step can name that means this user: their id, username and permissions. */
export function approverKeys(caller: ApprovalCaller | undefined): string[] {
  const granted = caller?.isSystemAdmin ? ['*'] : (caller?.permissions ?? []);
  const permissions = MODULES.flatMap((m) => ACTIONS.map((a) => `${m}_${a}`));
  return [
    ...callerIds(caller),
    ...permissions.filter((p) => hasPermission(granted, p)).map(holdersOf),
  ];
}

/**
 * The caller may decide this step: it names them, or a permission they hold
 * and the request is not their own.
 */
export function isApproverOf(
  step: { approverId?: string | null },
  approval: { createdBy?: string | null },
  caller: ApprovalCaller | undefined,
): boolean {
  if (!step.approverId || !approverKeys(caller).includes(step.approverId)) {
    return false;
  }
  return (
    !permissionOf(step.approverId) ||
    selfApprovalAllowed() ||
    !callerIds(caller).includes(approval.createdBy ?? '')
  );
}

/** Company administrators oversee every approval (ADMIN_VIEW reads, ADMIN_EDIT reassigns). */
export function isApprovalAdmin(
  caller: ApprovalCaller | undefined,
  permission = 'ADMIN_VIEW',
): boolean {
  return (
    !!caller && (!!caller.isSystemAdmin || hasPermission(caller.permissions ?? [], permission))
  );
}

/** Raised the approval or holds (or held) one of its steps. */
export function isParticipant(
  approval: {
    createdBy?: string | null;
    steps?: Array<{ approverId?: string | null; metadata?: any }>;
  },
  caller: ApprovalCaller | undefined,
): boolean {
  const ids = callerIds(caller);
  if (!ids.length) return false;
  if (approval.createdBy && ids.includes(approval.createdBy)) return true;
  const keys = approverKeys(caller);
  return (approval.steps ?? []).some(
    (s) =>
      (!!s.approverId && keys.includes(s.approverId)) ||
      // Decided by a colleague with the same permission.
      (!!s.metadata?.routedTo && keys.includes(s.metadata.routedTo)) ||
      (!!s.metadata?.delegatedFrom && ids.includes(s.metadata.delegatedFrom)),
  );
}

export function canSeeApproval(
  approval: Parameters<typeof isParticipant>[0],
  caller: ApprovalCaller | undefined,
): boolean {
  return isApprovalAdmin(caller) || isParticipant(approval, caller);
}

export const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
