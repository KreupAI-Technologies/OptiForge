import { hasPermission } from '../../../common/access';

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

/** Company administrators oversee every approval (ADMIN_VIEW reads, ADMIN_EDIT reassigns). */
export function isApprovalAdmin(caller: ApprovalCaller | undefined, permission = 'ADMIN_VIEW'): boolean {
    return !!caller && (!!caller.isSystemAdmin || hasPermission(caller.permissions ?? [], permission));
}

/** Raised the approval or holds (or held) one of its steps. */
export function isParticipant(
    approval: { createdBy?: string | null; steps?: Array<{ approverId?: string | null; metadata?: any }> },
    caller: ApprovalCaller | undefined,
): boolean {
    const ids = callerIds(caller);
    if (!ids.length) return false;
    if (approval.createdBy && ids.includes(approval.createdBy)) return true;
    return (approval.steps ?? []).some(
        (s) =>
            (!!s.approverId && ids.includes(s.approverId)) ||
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
