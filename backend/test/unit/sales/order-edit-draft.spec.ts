import { OrderService } from '../../../src/modules/sales/services/order.service';

describe('OrderService.editDraft', () => {
  const service = (status: string) => {
    const svc = Object.create(OrderService.prototype) as OrderService;
    jest.spyOn(svc, 'findOne').mockResolvedValue({ id: 'o', orderNumber: 'SO-1', status } as any);
    const update = jest.spyOn(svc, 'update').mockResolvedValue({ id: 'o' } as any);
    return { svc, update };
  };

  it('changes a draft and keeps its number', async () => {
    const { svc, update } = service('draft');
    await svc.editDraft('o', { orderNumber: 'SO-9', notes: 'n' } as any);
    expect(update).toHaveBeenCalledWith('o', { orderNumber: 'SO-1', notes: 'n' });
  });

  it('refuses an order that is confirmed', async () => {
    const { svc, update } = service('confirmed');
    await expect(svc.editDraft('o', {})).rejects.toThrow();
    expect(update).not.toHaveBeenCalled();
  });
});
