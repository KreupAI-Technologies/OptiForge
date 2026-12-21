import { BadRequestException } from '@nestjs/common';
import { CostEstimateService } from '../../../src/modules/estimation/services/cost-estimate.service';
import { CostEstimateStatus } from '../../../src/modules/estimation/entities/cost-estimate.entity';
import { TenantContext, actorOr } from '../../../src/common/tenancy/tenant-context';

describe('estimate approval actor and status', () => {
  const as = <T>(username: string | undefined, fn: () => T) =>
    TenantContext.run({ companyId: 'c1', username, isSystemAdmin: false }, fn);

  function service(status: CostEstimateStatus) {
    const row: any = { id: 'e1', companyId: 'c1', status };
    const repo: any = {
      findOne: jest.fn().mockResolvedValue(row),
      save: jest.fn(async (r: any) => r),
    };
    return { svc: new CostEstimateService(repo, {} as any, {} as any), row };
  }

  it('records the signed-in user, not the name sent by the client', async () => {
    const { svc } = service(CostEstimateStatus.PENDING_APPROVAL);
    const saved = await as('meera', () => svc.approve('c1', 'e1', 'Current User'));
    expect(saved.approvedBy).toBe('meera');
    expect(saved.status).toBe(CostEstimateStatus.APPROVED);
  });

  it('approves or rejects only pending estimates', async () => {
    await expect(
      as('meera', () => service(CostEstimateStatus.DRAFT).svc.approve('c1', 'e1', 'x')),
    ).rejects.toThrow(BadRequestException);
    await expect(
      as('meera', () => service(CostEstimateStatus.APPROVED).svc.reject('c1', 'e1', 'x')),
    ).rejects.toThrow(BadRequestException);
    await expect(
      as('meera', () =>
        service(CostEstimateStatus.APPROVED).svc.submitForApproval('c1', 'e1', 'x'),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('falls back to the given name only without a signed-in user', () => {
    expect(as(undefined, () => actorOr('nightly job'))).toBe('nightly job');
    expect(actorOr(undefined)).toBe('system');
  });
});
