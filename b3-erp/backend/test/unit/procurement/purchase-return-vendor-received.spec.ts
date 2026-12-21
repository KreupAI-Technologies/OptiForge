import { BadRequestException } from '@nestjs/common';
import { PurchaseReturnService } from '../../../src/modules/procurement/services/purchase-return.service';
import { PurchaseReturnStatus } from '../../../src/modules/procurement/entities/purchase-return.entity';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

/** GAP-23: a dispatched purchase return can be marked Received by Vendor. */
describe('PurchaseReturnService.vendorReceived', () => {
  afterEach(() => jest.restoreAllMocks());

  const setup = (row: Record<string, unknown>) => {
    const repo = {
      findOne: jest.fn(async () => ({ ...row })),
      save: jest.fn(async (r: unknown) => r),
    };
    return { repo, service: new PurchaseReturnService(repo as any, {} as any) };
  };

  it('moves a dispatched return to Received by Vendor and stamps who and when', async () => {
    const { repo, service } = setup({
      id: 'r1',
      returnNumber: 'PRN-1',
      status: PurchaseReturnStatus.DISPATCHED,
      dispatchDate: '2026-12-10',
      totalAmount: '590',
    });
    jest.spyOn(TenantContext, 'current').mockReturnValue({ username: 'buyer1' } as any);
    const res = await service.vendorReceived('r1', {
      receivedDate: '2026-12-12',
      reference: ' VGRN-77 ',
      remarks: 'All boxes intact',
    });
    const saved = repo.save.mock.calls[0][0] as any;
    expect(saved.status).toBe(PurchaseReturnStatus.RECEIVED_BY_VENDOR);
    expect(saved.isAcknowledgedByVendor).toBe(true);
    expect(saved.vendorAcknowledgmentDate.toISOString().slice(0, 10)).toBe('2026-12-12');
    expect(saved.vendorAcknowledgmentReference).toBe('VGRN-77');
    expect(saved.vendorAcknowledgedBy).toBe('buyer1');
    expect(saved.vendorAcknowledgedAt).toBeInstanceOf(Date);
    expect(res).toMatchObject({
      status: PurchaseReturnStatus.RECEIVED_BY_VENDOR,
      vendorAcknowledgmentReference: 'VGRN-77',
      vendorAcknowledgmentRemarks: 'All boxes intact',
      vendorAcknowledgedBy: 'buyer1',
    });
  });

  it.each([
    PurchaseReturnStatus.DRAFT,
    PurchaseReturnStatus.APPROVED,
    PurchaseReturnStatus.RECEIVED_BY_VENDOR,
    PurchaseReturnStatus.COMPLETED,
    PurchaseReturnStatus.CANCELLED,
  ])('refuses a return that is %s', async (status) => {
    const { repo, service } = setup({ id: 'r1', returnNumber: 'PRN-1', status });
    await expect(service.vendorReceived('r1', {})).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('refuses a received date before the dispatch date', async () => {
    const { repo, service } = setup({
      id: 'r1',
      returnNumber: 'PRN-1',
      status: PurchaseReturnStatus.DISPATCHED,
      dispatchDate: '2026-12-10',
    });
    await expect(service.vendorReceived('r1', { receivedDate: '2026-12-09' })).rejects.toThrow(
      /before they were dispatched/,
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('a return received by the vendor can still be completed with the credit note', async () => {
    const { repo, service } = setup({
      id: 'r1',
      returnNumber: 'PRN-1',
      status: PurchaseReturnStatus.RECEIVED_BY_VENDOR,
      totalAmount: '590',
      vendorAcknowledgmentDate: new Date('2026-12-12'),
    });
    await service.complete('r1', { creditNoteNumber: 'CN-1', creditNoteAmount: 590 });
    expect((repo.save.mock.calls[0][0] as any).status).toBe(PurchaseReturnStatus.COMPLETED);
  });
});
