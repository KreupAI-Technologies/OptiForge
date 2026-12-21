import { NotFoundException } from '@nestjs/common';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import {
  CollaborationService,
  canUseChannel,
} from '../../../src/modules/collaboration/services/collaboration.service';

const channels = [
  { id: 'c1', channelType: 'channel', meta: {} },
  { id: 'd1', channelType: 'direct', meta: { memberIds: ['u1', 'u2'] } },
  { id: 'g1', channelType: 'group', meta: { memberIds: ['u2', 'u3'] } },
];
const messages = [
  { id: 'm1', channelId: 'c1', content: 'hello all' },
  { id: 'm2', channelId: 'd1', content: 'private to u1/u2' },
  { id: 'm3', channelId: 'g1', content: 'private to u2/u3' },
];

function service() {
  const ds: any = {
    query: jest.fn(async (sql: string, params: any[]) => {
      if (sql.includes('FROM collab_channels')) return channels;
      if (sql.includes('FROM collab_messages') && sql.includes('"channelId" = $2'))
        return messages.filter((m) => m.channelId === params[1]);
      if (sql.includes('FROM collab_messages')) return messages;
      return [];
    }),
  };
  return new CollaborationService(ds);
}
const as = <T>(userId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: 'co', userId, username: userId, isSystemAdmin: false }, fn);

describe('collaboration privacy', () => {
  it('shows company channels to all and conversations only to members', () => {
    expect(canUseChannel(channels[0], 'u9')).toBe(true);
    expect(canUseChannel(channels[1], 'u1')).toBe(true);
    expect(canUseChannel(channels[1], 'u3')).toBe(false);
    expect(canUseChannel({ channelType: 'direct', meta: null }, 'u1')).toBe(false);
  });

  it('lists only visible channels and messages', async () => {
    expect((await as('u1', () => service().findChannels())).map((c) => c.id)).toEqual(['c1', 'd1']);
    expect((await as('u1', () => service().findMessages())).map((m) => m.id)).toEqual(['m1', 'm2']);
    expect((await as('u3', () => service().findMessages())).map((m) => m.id)).toEqual(['m1', 'm3']);
  });

  it('refuses reading a conversation you are not in', async () => {
    await expect(as('u3', () => service().findMessages(undefined, 'd1'))).rejects.toThrow(
      NotFoundException,
    );
    expect(await as('u2', () => service().findMessages(undefined, 'd1'))).toHaveLength(1);
  });
});
