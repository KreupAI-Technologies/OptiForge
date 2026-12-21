import * as bcrypt from 'bcryptjs';
import { PasswordHistoryService } from '../../../../src/modules/it-admin/services/password-history.service';

/** passwordHash is select:false: the reuse check must ask for it explicitly. */
function serviceWith(rows: Array<{ passwordHash?: string }>) {
  const qb: any = {
    addSelect: jest.fn(() => qb),
    where: jest.fn(() => qb),
    orderBy: jest.fn(() => qb),
    take: jest.fn(() => qb),
    getMany: jest.fn(async () => rows),
  };
  const repo: any = { createQueryBuilder: jest.fn(() => qb) };
  return { service: new PasswordHistoryService(repo), qb };
}

describe('PasswordHistoryService.canUsePassword', () => {
  it('selects the hidden hash column and refuses a recent password', async () => {
    const hash = await bcrypt.hash('Old@Pass1', 4);
    const { service, qb } = serviceWith([{ passwordHash: hash }]);
    await expect(service.canUsePassword('u1', 'Old@Pass1', 5)).resolves.toBe(false);
    expect(qb.addSelect).toHaveBeenCalledWith('h.passwordHash');
    expect(qb.take).toHaveBeenCalledWith(5);
  });

  it('allows a new password and skips rows without a hash instead of throwing', async () => {
    const hash = await bcrypt.hash('Old@Pass1', 4);
    const { service } = serviceWith([{ passwordHash: undefined }, { passwordHash: hash }]);
    await expect(service.canUsePassword('u1', 'New@Pass2', 5)).resolves.toBe(true);
  });

  it('allows anything when history checking is off', async () => {
    const { service, qb } = serviceWith([]);
    await expect(service.canUsePassword('u1', 'x', 0)).resolves.toBe(true);
    expect(qb.getMany).not.toHaveBeenCalled();
  });
});
