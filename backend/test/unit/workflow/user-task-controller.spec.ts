import { ForbiddenException } from '@nestjs/common';
import { UserTaskController } from '../../../src/modules/workflow/controllers/user-task.controller';

describe('UserTaskController access', () => {
  const svc = {
    getUserInbox: jest.fn(async () => []),
    getTaskCounts: jest.fn(async () => ({})),
    updateTaskStatus: jest.fn(async () => ({ id: 't' })),
  };
  const ctl = new UserTaskController(svc as any);
  const me = { user: { id: 'u1', permissions: [] } };
  const admin = { user: { id: 'a1', permissions: ['ADMIN_VIEW'] } };

  beforeEach(() => jest.clearAllMocks());

  it('reads only the caller’s own inbox unless they may view others', async () => {
    await ctl.getUserInbox(me, 'u1');
    expect(svc.getUserInbox).toHaveBeenCalledWith('u1', expect.anything(), me.user);
    await expect(ctl.getUserInbox(me, 'u2')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(ctl.getTaskCounts(me, 'u2')).rejects.toBeInstanceOf(ForbiddenException);
    await ctl.getUserInbox(admin, 'u2');
    expect(svc.getUserInbox).toHaveBeenLastCalledWith('u2', expect.anything(), admin.user);
  });

  it('takes decisions as the signed-in user only', async () => {
    await ctl.performTaskAction(me, { taskId: 't', userId: 'u1', action: 'approve' });
    expect(svc.updateTaskStatus).toHaveBeenCalledWith('t', 'u1', 'approve', undefined, me.user);
    await expect(
      ctl.performTaskAction(me, { taskId: 't', userId: 'u2', action: 'approve' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
