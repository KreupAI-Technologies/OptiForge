import { CommonMastersController } from '../../../src/modules/common-masters/common-masters.controller';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

/** CSV bulk import lands in the caller's company, whatever the body says. */
describe('common masters bulk import tenancy', () => {
  const bulkCreate = jest.fn().mockResolvedValue({ created: 1 });
  const controller = new CommonMastersController({ bulkCreate } as any);

  beforeEach(() => bulkCreate.mockClear());

  it('ignores a body companyId for a company user', async () => {
    await TenantContext.run({ companyId: 'co-a', isSystemAdmin: false }, () =>
      controller.bulkImport('customers', { rows: [{ customerCode: 'C1' }], companyId: 'co-b' }),
    );
    expect(bulkCreate).toHaveBeenCalledWith('customers', [{ customerCode: 'C1' }], 'co-a');
  });

  it('lets an unscoped system admin pick the company', async () => {
    await TenantContext.run({ companyId: null, isSystemAdmin: true }, () =>
      controller.bulkImport('vendors', [{ vendorCode: 'V1' }], 'co-b'),
    );
    expect(bulkCreate).toHaveBeenCalledWith('vendors', [{ vendorCode: 'V1' }], 'co-b');
  });
});
