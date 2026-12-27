import { ForbiddenException } from '@nestjs/common';
import {
  assertAttachmentAccess,
  attachmentRule,
} from '../../../src/modules/attachments/attachment-access';

const user = (permissions: string[], extra: object = {}) => ({
  id: 'u1',
  username: 'asha',
  permissions,
  ...extra,
});
const ok = (fn: () => void) => expect(fn).not.toThrow();
const no = (fn: () => void) => expect(fn).toThrow(ForbiddenException);

describe('attachment access', () => {
  it('maps record types to their modules', () => {
    expect(attachmentRule('purchase-order')?.modules).toEqual(['PROCUREMENT']);
    expect(attachmentRule('pm-grn')?.modules).toContain('PROJECT');
    expect(attachmentRule('installation_activity')?.modules).toContain('LOGISTICS');
    expect(attachmentRule('hr-employee-passport')?.modules).toEqual(['HR_CONFIDENTIAL']);
    expect(attachmentRule('crm_activity')?.modules).toEqual(['SALES']);
    expect(attachmentRule('crm-opportunity')?.modules).toEqual(['SALES']);
    expect(attachmentRule('support_ticket')?.modules).toEqual(['SERVICE']);
    expect(attachmentRule('something-new')).toBeNull();
  });

  it("lets an employee use their own documents but not a colleague's", () => {
    const t = { entityType: 'hr-employee-document', entityId: 'e1' };
    ok(() => assertAttachmentAccess(user([]), 'view', t, 'e1'));
    ok(() => assertAttachmentAccess(user([]), 'upload', t, 'e1'));
    no(() => assertAttachmentAccess(user(['HR_VIEW']), 'view', t, 'e2'));
    ok(() => assertAttachmentAccess(user(['HR_CONFIDENTIAL_VIEW']), 'view', t, 'e2'));
  });

  it("needs the owning module's permission for the action", () => {
    const po = { entityType: 'purchase-order', entityId: 'po1' };
    ok(() => assertAttachmentAccess(user(['PROCUREMENT_VIEW']), 'view', po));
    no(() => assertAttachmentAccess(user(['PROCUREMENT_VIEW']), 'upload', po));
    no(() => assertAttachmentAccess(user(['PROCUREMENT_VIEW']), 'delete', po));
    ok(() => assertAttachmentAccess(user(['PROCUREMENT_EDIT']), 'delete', po));
    no(() => assertAttachmentAccess(user(['SALES_VIEW']), 'view', po));
    ok(() => assertAttachmentAccess(user([], { isSystemAdmin: true }), 'delete', po));
  });

  it('keeps your own upload yours, and unknown types private to the uploader', () => {
    const t = { entityType: 'something-new', entityId: 'x', uploadedBy: 'asha' };
    ok(() => assertAttachmentAccess(user([]), 'upload', t));
    ok(() => assertAttachmentAccess(user([]), 'view', t));
    ok(() => assertAttachmentAccess(user([]), 'delete', t));
    no(() =>
      assertAttachmentAccess(
        { id: 'u2', username: 'ravi', permissions: ['ADMIN_VIEW'] },
        'view',
        t,
      ),
    );
  });

  it('leaves workflow files to the workflow service', () => {
    ok(() =>
      assertAttachmentAccess(user([]), 'view', { entityType: 'workflow-approval', entityId: 'a1' }),
    );
  });
});
