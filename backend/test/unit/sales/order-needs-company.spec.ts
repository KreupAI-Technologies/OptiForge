import { BadRequestException } from '@nestjs/common';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { OrderService } from '../../../src/modules/sales/services/order.service';

describe('OrderService.create without a chosen company', () => {
  it('is refused instead of saved under the demo company', async () => {
    const svc = Object.create(OrderService.prototype) as OrderService;
    await expect(
      TenantContext.run({ companyId: null, isSystemAdmin: true, username: 'owner' }, () =>
        svc.create({}),
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
