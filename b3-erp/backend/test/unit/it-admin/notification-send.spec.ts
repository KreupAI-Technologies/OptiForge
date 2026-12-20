import { BadRequestException, NotFoundException } from '@nestjs/common';
import { NotificationController } from '../../../src/modules/it-admin/controllers/notification.controller';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

function build(visibleUsers: number) {
  const service = { create: jest.fn(async (dto: any, by: any) => ({ dto, by })) };
  const users = { count: jest.fn(async () => visibleUsers) };
  return { ctl: new NotificationController(service as any, users as any), service, users };
}

describe('it-admin notification send', () => {
  const req = { user: { id: 'admin-1' } };

  it('sends to visible users with an in-app link, stamping the sender', async () => {
    const { ctl, service } = build(2);
    await ctl.create({ userIds: [A, B, A], title: 't', message: 'm', actionUrl: '/sales/orders/1' } as any, req);
    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({ userIds: [A, B], actionUrl: '/sales/orders/1' }),
      'admin-1',
    );
  });

  it('refuses recipients the caller cannot see (other companies)', async () => {
    const { ctl } = build(1);
    await expect(ctl.create({ userIds: [A, B], title: 't', message: 'm' } as any, req)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses outside links and malformed ids', async () => {
    const { ctl } = build(1);
    await expect(
      ctl.create({ userIds: [A], title: 't', message: 'm', actionUrl: 'https://evil.example' } as any, req),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(ctl.create({ userIds: ['x'], title: 't', message: 'm' } as any, req)).rejects.toBeInstanceOf(BadRequestException);
  });
});
