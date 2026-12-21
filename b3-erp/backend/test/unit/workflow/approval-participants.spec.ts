import { ForbiddenException, NotFoundException, BadRequestException } from '@nestjs/common';
import { ApprovalService } from '../../../src/modules/workflow/services/approval.service';

/** Workflow approvals are visible to and changeable by their participants only. */
describe('workflow approvals: participants only', () => {
  const BOSS = '11111111-1111-4111-8111-111111111111';
  const OTHER = '22222222-2222-4222-8222-222222222222';
  const NEW = '33333333-3333-4333-8333-333333333333';
  const REQ = '44444444-4444-4444-8444-444444444444';
  const row = () => ({
    id: 'a1',
    status: 'pending',
    currentStep: 1,
    createdBy: REQ,
    referenceId: 'doc-1',
    steps: [{ id: 's1', stepNumber: 1, status: 'pending', approverId: BOSS, metadata: null }],
  });
  const make = (users = 1) => {
    const r = row();
    const approvals = {
      find: jest.fn(async () => [r]),
      findOne: jest.fn(async () => r),
      save: jest.fn(async (x) => x),
    };
    const steps = { save: jest.fn(async (x) => x) };
    const comments = {
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => x),
      find: jest.fn(async () => []),
    };
    const dataSource = { getRepository: () => ({ count: jest.fn(async () => users) }) };
    const service = new ApprovalService(
      approvals as any,
      steps as any,
      comments as any,
      {} as any,
      { emit: jest.fn() } as any,
      dataSource as any,
      {} as any,
    );
    return { service, r, steps, comments };
  };
  const user = (id: string, permissions: string[] = []) => ({ id, permissions });

  it('hides an approval from people outside it', async () => {
    const { service } = make();
    await expect(service.getApprovalFor('a1', user(BOSS))).resolves.toBeTruthy();
    await expect(service.getApprovalFor('a1', user(REQ))).resolves.toBeTruthy();
    await expect(service.getApprovalFor('a1', user(OTHER, ['ADMIN_VIEW']))).resolves.toBeTruthy();
    await expect(service.getApprovalFor('a1', user(OTHER))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await service.listApprovals([OTHER], { scope: 'all' }, user(OTHER))).toEqual([]);
    expect(await service.getApprovalHistory('doc-1', 'document_approval', user(OTHER))).toEqual([]);
    await expect(service.getComments('a1', user(OTHER))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addComment('a1', 'hi', OTHER, 'x', user(OTHER))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lets only the assigned approver delegate, and not to the requester', async () => {
    const outsider = make();
    await expect(outsider.service.delegate('a1', user(OTHER), NEW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    const requester = make();
    await expect(requester.service.delegate('a1', user(REQ), REQ)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const boss = make();
    await expect(boss.service.delegate('a1', user(BOSS), REQ)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await boss.service.delegate('a1', user(BOSS), NEW, 'leave');
    expect(boss.r.steps[0].approverId).toBe(NEW);
    expect(boss.r.steps[0].metadata).toMatchObject({ delegatedFrom: BOSS, delegatedBy: BOSS });
  });

  it('lets an administrator reassign and refuses unknown users', async () => {
    const admin = make();
    await admin.service.delegate('a1', user(OTHER, ['ADMIN_EDIT', 'ADMIN_VIEW']), NEW);
    expect(admin.r.steps[0].approverId).toBe(NEW);
    const unknown = make(0);
    await expect(unknown.service.delegate('a1', user(BOSS), NEW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
