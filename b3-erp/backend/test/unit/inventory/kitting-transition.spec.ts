import { BadRequestException } from '@nestjs/common';
import { KittingService } from '../../../src/modules/inventory/services/kitting.service';

describe('KittingService.transitionOrder', () => {
  const order = (p: Record<string, unknown>) => ({
    id: 'o1',
    orderNumber: 'ASM-00001',
    orderType: 'assembly',
    kitNumber: 'KIT-00001',
    quantityOrdered: 10,
    status: 'pending',
    startDate: null,
    ...p,
  });
  const make = (row: Record<string, unknown>) => {
    const prisma = {
      kittingOrder: {
        findUnique: jest.fn().mockResolvedValue(row),
        update: jest.fn().mockImplementation(({ data }) => ({ ...row, ...data })),
      },
      inventoryKit: { updateMany: jest.fn() },
    };
    return { prisma, service: new KittingService(prisma as any) };
  };

  it('approves (starts) a pending order', async () => {
    const { service } = make(order({}));
    const r: any = await service.transitionOrder('o1', 'start');
    expect(r.status).toBe('in-progress');
    expect(r.startDate).toBeInstanceOf(Date);
  });

  it('completes an order in progress and counts the kit assembly', async () => {
    const { service, prisma } = make(order({ status: 'in-progress' }));
    const r: any = await service.transitionOrder('o1', 'complete', 8);
    expect(r).toMatchObject({ status: 'completed', quantityDone: 8 });
    expect(prisma.inventoryKit.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { kitNumber: 'KIT-00001' } }),
    );
  });

  it('refuses a transition the status does not allow, or too much done', async () => {
    await expect(make(order({})).service.transitionOrder('o1', 'complete')).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      make(order({ status: 'in-progress' })).service.transitionOrder('o1', 'complete', 11),
    ).rejects.toThrow(/between 0 and 10/);
    await expect(
      make(order({ status: 'completed' })).service.transitionOrder('o1', 'cancel'),
    ).rejects.toThrow(/cannot be cancelled/);
  });
});
