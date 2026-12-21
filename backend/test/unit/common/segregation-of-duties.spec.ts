import { ForbiddenException } from '@nestjs/common';
import {
  assertNotOwnRecord,
  isApprovalTransition,
  ownershipConflict,
} from '../../../src/common/approvals/segregation-of-duties';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { separationOfDutiesUpdateHook } from '../../../src/modules/prisma/prisma.service';

const ME = {
  companyId: 'c1',
  userId: 'u-1',
  username: 'asha',
  employeeId: 'e-1',
  isSystemAdmin: false,
};
const asMe = <T>(fn: () => T) => TenantContext.run(ME, fn);

describe('separation of duties', () => {
  afterEach(() => delete process.env.ALLOW_SELF_APPROVAL);

  it('spots a record raised by the user, by id, login name or employee', () => {
    expect(ownershipConflict({ createdBy: 'u-1' }, ME)).toBe('createdBy');
    expect(ownershipConflict({ requestedBy: 'asha' }, ME)).toBe('requestedBy');
    expect(ownershipConflict({ employeeId: 'e-1' }, ME)).toBe('employeeId');
    expect(ownershipConflict({ createdBy: 'u-2', employeeId: 'e-2' }, ME)).toBeNull();
    expect(ownershipConflict({ employeeId: 'e-1' }, { ...ME, employeeId: null })).toBeNull();
  });

  it('treats only a newly set approval field as an approval', () => {
    expect(isApprovalTransition({ approvedBy: null }, { approvedBy: 'u-1' })).toBe(true);
    expect(isApprovalTransition({}, { approvedAt: new Date() })).toBe(true);
    expect(isApprovalTransition({ approvedBy: 'u-9' }, { approvedBy: 'u-9', notes: 'x' })).toBe(
      false,
    );
    expect(isApprovalTransition({}, { status: 'draft' })).toBe(false);
  });

  it('refuses self-approval in a request and allows it outside one or when switched off', () => {
    expect(() => asMe(() => assertNotOwnRecord({ createdBy: 'u-1' }))).toThrow(ForbiddenException);
    expect(() => asMe(() => assertNotOwnRecord({ createdBy: 'u-2' }))).not.toThrow();
    expect(() => assertNotOwnRecord({ createdBy: 'u-1' })).not.toThrow();
    process.env.ALLOW_SELF_APPROVAL = 'true';
    expect(() => asMe(() => assertNotOwnRecord({ createdBy: 'u-1' }))).not.toThrow();
  });

  describe('Prisma update hook', () => {
    const stored: Record<string, any> = { id: 'inv-1', submittedBy: 'u-1', approvedBy: null };
    const base = { salesInvoice: { findUnique: jest.fn(async () => stored) } };
    const hook = separationOfDutiesUpdateHook(base);
    const query = jest.fn(async (a: any) => ({ ...stored, ...a.data }));

    beforeEach(() => jest.clearAllMocks());

    it('refuses approving your own invoice and never runs the update', async () => {
      await expect(
        asMe(() =>
          hook({
            model: 'SalesInvoice',
            args: { where: { id: 'inv-1' }, data: { approvedBy: 'u-1' } },
            query,
          }),
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(query).not.toHaveBeenCalled();
    });

    it('lets another user approve it', async () => {
      const other = { ...ME, userId: 'u-2', username: 'ravi', employeeId: 'e-2' };
      await TenantContext.run(other, () =>
        hook({
          model: 'SalesInvoice',
          args: { where: { id: 'inv-1' }, data: { approvedBy: 'u-2' } },
          query,
        }),
      );
      expect(query).toHaveBeenCalled();
    });

    it('does not read the row for updates that are not approvals', async () => {
      await asMe(() =>
        hook({
          model: 'SalesInvoice',
          args: { where: { id: 'inv-1' }, data: { notes: 'x' } },
          query,
        }),
      );
      expect(base.salesInvoice.findUnique).not.toHaveBeenCalled();
      expect(query).toHaveBeenCalled();
    });
  });
});
