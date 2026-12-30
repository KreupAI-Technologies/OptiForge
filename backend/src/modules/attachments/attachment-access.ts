import { ForbiddenException } from '@nestjs/common';
import { hasPermission } from '../../common/access/access-policy';

/**
 * Who may see and change the files attached to a record: the same people who
 * may see and change the record. An attachment's entityType names the kind of
 * record it belongs to; this maps it to the permission module(s) that own it.
 *
 *  - modules: any one of them grants access (installation photos belong to
 *    projects and to site logistics);
 *  - self: the record is an employee and that employee may use their own files
 *    (self-service documents, leave proofs) without HR permissions;
 *  - open: the owning service checks access itself (workflow approval files go
 *    to the approver and requester).
 *
 * A type no rule names is private to whoever uploaded it (and system admins),
 * so a new feature can't publish files by accident.
 */
export interface AttachmentRule {
  modules?: string[];
  self?: boolean;
  open?: boolean;
}

const RULES: Array<[RegExp, AttachmentRule]> = [
  // An employee's own documents and leave proofs; HR officers for everyone's.
  [/^hr-employee-document$/, { modules: ['HR_CONFIDENTIAL'], self: true }],
  [/^hr-leave-document$/, { modules: ['HR'], self: true }],
  // Employee files kept by HR (ids, contracts, declarations, by category).
  [/^hr-employee-|^hr-document$|^talent-development$/, { modules: ['HR_CONFIDENTIAL'] }],
  [/^card-transaction$|^hr-/, { modules: ['HR'] }],
  // Projects, site and installation work.
  [
    /^(project|pm)([-_]|$)|^site[-_]|^installation|^trial-wall|^quality_inspection$|^(accessory-fix|cabinet-align|final-align|final-inspection|kitchen-cleaning)$/,
    { modules: ['PROJECT', 'LOGISTICS'] },
  ],
  [/^production[-_]/, { modules: ['PRODUCTION'] }],
  [/^logistics[-_]/, { modules: ['LOGISTICS'] }],
  [/^(purchase[-_]|goods_receipt$|vendor$|vendor_contract$)/, { modules: ['PROCUREMENT'] }],
  // The project team reads the handover pack when it accepts a sales handover.
  [/^sales-handover$/, { modules: ['SALES', 'PROJECT'] }],
  [/^(crm[-_]|sales-|cpq_)|^(quote|proposal|contract|discount)$/, { modules: ['SALES'] }],
  [/^(after-sales|support_)|^asc$/, { modules: ['SERVICE'] }],
  [/^ocr_document$/, { modules: ['ADMIN'] }],
  [/^workflow-(approval|document)$/, { open: true }],
];

export function attachmentRule(entityType: string | null | undefined): AttachmentRule | null {
  const t = String(entityType ?? '');
  return RULES.find(([re]) => re.test(t))?.[1] ?? null;
}

export interface AttachmentCaller {
  id?: string;
  username?: string;
  isSystemAdmin?: boolean;
  permissions?: string[];
}

export type AttachmentAction = 'view' | 'upload' | 'delete';

const SUFFIX: Record<AttachmentAction, string> = { view: 'VIEW', upload: 'CREATE', delete: 'EDIT' };

/**
 * Throws unless the caller may take `action` on files of this record.
 * `ownEmployeeId` is the caller's employee id (for self rules); `uploadedBy`
 * is the stored uploader of the file in question (view/delete of one file).
 */
export function assertAttachmentAccess(
  caller: AttachmentCaller | undefined,
  action: AttachmentAction,
  target: { entityType: string; entityId: string; uploadedBy?: string | null },
  ownEmployeeId?: string | null,
): void {
  if (!caller?.id) throw new ForbiddenException('Not authenticated');
  if (caller.isSystemAdmin) return;
  const rule = attachmentRule(target.entityType);
  if (rule?.open) return;
  if (rule?.self && ownEmployeeId && target.entityId === ownEmployeeId) return;
  // Your own upload stays yours to see and remove.
  const mine =
    !!target.uploadedBy &&
    (target.uploadedBy === caller.username || target.uploadedBy === caller.id);
  if (mine && action !== 'upload') return;
  if (rule?.modules?.some((m) => hasPermission(caller.permissions, `${m}_${SUFFIX[action]}`)))
    return;
  if (!rule && action === 'upload') {
    // Unknown record types may be uploaded to; the file is then private to the uploader.
    return;
  }
  throw new ForbiddenException('You do not have access to these files');
}
