import 'reflect-metadata';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { WorkflowApproval } from '../../src/modules/workflow/entities/workflow-approval.entity';
import { ApprovalStep } from '../../src/modules/workflow/entities/approval-step.entity';
import { ApprovalComment } from '../../src/modules/workflow/entities/approval-comment.entity';
import { WorkflowDocument } from '../../src/modules/workflow/entities/workflow-document.entity';
import { ApprovalService } from '../../src/modules/workflow/services/approval.service';
import { InboxService } from '../../src/modules/workflow/services/inbox.service';
import { InboxMark } from '../../src/modules/workflow/entities/inbox-mark.entity';
import { PendingApprovalItem } from '../../src/modules/workflow/entities/pending-approval-item.entity';
import { PendingApprovalItemService } from '../../src/modules/workflow/services/pending-approval-item.service';
import { PurchaseRequisition } from '../../src/modules/procurement/entities/purchase-requisition.entity';
import { UserTaskService } from '../../src/modules/workflow/services/user-task.service';

/**
 * The workflow task inbox has no store of its own: tasks are the pending
 * approval steps in approval_steps, acting on one persists the decision through
 * ApprovalService, and another company sees none of it.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'workflow_task_inbox_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);

describePg('Workflow task inbox on approval_steps', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let approvals: ApprovalService;
  let tasks: UserTaskService;
  let inbox: InboxService;
  const emit = jest.fn();
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'A', $2), ($3, 'B', $4)`,
      [A, A, B, B],
    );
    approvals = new ApprovalService(
      ds.getRepository(WorkflowApproval),
      ds.getRepository(ApprovalStep),
      ds.getRepository(ApprovalComment),
      ds.getRepository(WorkflowDocument),
      { emit } as any,
      ds,
      {} as any,
    );
    tasks = new UserTaskService(ds.getRepository(WorkflowApproval), approvals);
    inbox = new InboxService(
      ds.getRepository(WorkflowApproval),
      ds.getRepository(ApprovalComment),
      ds.getRepository(WorkflowDocument),
      ds.getRepository(PendingApprovalItem),
      ds.getRepository(InboxMark),
      approvals,
      new PendingApprovalItemService(ds.getRepository(PendingApprovalItem)),
      ds,
      {} as any,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const raise = (companyId: string, ref: string) =>
    as(companyId, 'requester', () =>
      approvals.createApproval(
        'proj-1',
        'purchase-requisition',
        ref,
        'sequential',
        [
          { approverId: 'mgr', stepNumber: 1 },
          { approverId: 'fin', stepNumber: 2 },
        ],
        'requester',
      ),
    );

  it('lists the pending steps of the caller company only', async () => {
    const a = await raise(A, 'PR-A-1');
    await raise(B, 'PR-B-1');

    const inboxA = await as(A, 'mgr', () => tasks.getUserInbox('mgr'));
    expect(inboxA.map((t) => t.referenceId)).toEqual(['PR-A-1']);
    expect(inboxA[0]).toMatchObject({
      id: a.id,
      module: 'procurement',
      status: 'pending',
      assignedTo: 'mgr',
    });

    expect(await as(A, 'fin', () => tasks.getUserInbox('fin'))).toEqual([]);

    const inboxB = await as(B, 'mgr', () => tasks.getUserInbox('mgr'));
    expect(inboxB.map((t) => t.referenceId)).toEqual(['PR-B-1']);

    expect(await as(B, 'mgr', () => tasks.getTaskById(a.id))).toBeNull();
    expect(await as(A, 'mgr', () => tasks.getTaskCounts('mgr'))).toMatchObject({
      total: 1,
      pending: 1,
    });
  });

  it('persists an approval and moves the task to the next approver', async () => {
    const a = await raise(A, 'PR-A-2');
    const done = await as(A, 'mgr', () => tasks.updateTaskStatus(a.id, 'mgr', 'approve'));
    expect(done.status).toBe('completed');

    const steps = await ds
      .getRepository(ApprovalStep)
      .find({ where: { approvalId: a.id }, order: { stepNumber: 'ASC' } });
    expect(steps.map((s) => s.status)).toEqual(['approved', 'pending']);
    expect(steps[0].decidedAt).toBeInstanceOf(Date);

    expect(
      (await as(A, 'mgr', () => tasks.getUserInbox('mgr'))).map((t) => t.referenceId),
    ).not.toContain('PR-A-2');
    expect(
      (await as(A, 'fin', () => tasks.getUserInbox('fin'))).map((t) => t.referenceId),
    ).toContain('PR-A-2');
  });

  it('records a send-back as a rejection with its comment', async () => {
    const a = await raise(A, 'PR-A-3');
    await expect(
      as(A, 'mgr', () => tasks.updateTaskStatus(a.id, 'mgr', 'send-back')),
    ).rejects.toBeInstanceOf(BadRequestException);
    await as(A, 'mgr', () => tasks.updateTaskStatus(a.id, 'mgr', 'send-back', 'Missing quotes'));
    const row = await ds.getRepository(WorkflowApproval).findOneOrFail({ where: { id: a.id } });
    expect(row.status).toBe('rejected');
    expect(row.steps.find((s) => s.stepNumber === 1)?.comments).toBe('Sent back: Missing quotes');
  });

  it('refuses unknown actions, other approvers and other companies', async () => {
    const a = await raise(A, 'PR-A-4');
    await expect(
      as(A, 'mgr', () => tasks.updateTaskStatus(a.id, 'mgr', 'escalate')),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      as(A, 'fin', () => tasks.updateTaskStatus(a.id, 'fin', 'approve')),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      as(B, 'mgr', () => tasks.updateTaskStatus(a.id, 'mgr', 'approve')),
    ).rejects.toBeInstanceOf(NotFoundException);
    const steps = await ds.getRepository(ApprovalStep).find({ where: { approvalId: a.id } });
    expect(steps.every((s) => s.status === 'pending')).toBe(true);
  });

  it('drops a closed approval from the inbox of the approvers who had not decided yet', async () => {
    const a = await as(A, 'requester', () =>
      approvals.createApproval(
        'proj-1',
        'design',
        'DRW-A-1',
        'parallel',
        [
          { approverId: 'left', stepNumber: 1 },
          { approverId: 'right', stepNumber: 1 },
        ],
        'requester',
      ),
    );
    await as(A, 'left', () => tasks.updateTaskStatus(a.id, 'left', 'reject', 'Wrong scale'));
    expect(await as(A, 'right', () => tasks.getUserInbox('right'))).toEqual([]);
    await expect(
      as(A, 'right', () => tasks.updateTaskStatus(a.id, 'right', 'approve')),
    ).rejects.toThrow('already rejected');
    const told = emit.mock.calls.filter(([, p]) => p.approvalId === a.id && p.decision);
    expect(told.map(([, p]) => p.requesterId)).toEqual(['requester']);
  });

  describe('InboxService', () => {
    const user = (username: string, permissions: string[] = []) => ({
      id: username,
      username,
      permissions,
    });
    const boss = user('boss', ['ADMIN_VIEW', 'ADMIN_EDIT']);
    const list = (company: string, who: string, query = {}) =>
      as(company, who, () => inbox.list(user(who), query));
    const refs = (page: { items: { reference: string }[] }) => page.items.map((i) => i.reference);

    const ask = (ref: string, type = 'purchase-requisition', company = A) =>
      as(company, 'asker', () =>
        approvals.createApproval(
          'proj-1',
          type,
          ref,
          'sequential',
          [
            { approverId: 'ann', stepNumber: 1 },
            { approverId: 'ben', stepNumber: 2 },
          ],
          'asker',
          `Request ${ref}`,
        ),
      );

    it('puts each approval in the folders of the people it concerns', async () => {
      const one = await ask('PR-I-1');
      const two = await ask('QT-I-2', 'quotation');
      await ask('PR-I-B', 'purchase-requisition', B);

      const ann = await list(A, 'ann');
      expect(refs(ann).sort()).toEqual(['PR-I-1', 'QT-I-2']);
      expect(ann.counts).toMatchObject({ inbox: 2, unread: 2, done: 0, all: null, queue: null });
      expect(ann.items[0]).toMatchObject({ canDecide: true, unread: true, requester: 'asker' });
      expect(refs(await list(A, 'ann', { type: 'quotation' }))).toEqual(['QT-I-2']);
      expect(refs(await list(A, 'ann', { search: 'request pr-i' }))).toEqual(['PR-I-1']);
      expect(refs(await list(A, 'ben'))).toEqual([]);
      expect(refs(await list(A, 'asker', { folder: 'sent' })).sort()).toEqual(['PR-I-1', 'QT-I-2']);

      const result = await as(A, 'ann', () =>
        inbox.act(user('ann'), {
          keys: [one.id, two.id, '00000000-0000-4000-8000-00000000dead'],
          action: 'approve',
        }),
      );
      expect(result.done.sort()).toEqual([one.id, two.id].sort());
      expect(result.failed).toHaveLength(1);
      expect(refs(await list(A, 'ann'))).toEqual([]);
      expect(refs(await list(A, 'ann', { folder: 'done' })).sort()).toEqual(['PR-I-1', 'QT-I-2']);
      expect(refs(await list(A, 'ben')).sort()).toEqual(['PR-I-1', 'QT-I-2']);
      expect(emit).toHaveBeenCalledWith(
        'approval.level_approved',
        expect.objectContaining({ approvalId: one.id, requiredApprovers: ['ben'] }),
      );
    });

    it('needs a reason to reject or send back', async () => {
      const a = await ask('PR-I-3');
      for (const action of ['reject', 'send-back'] as const) {
        await expect(
          as(A, 'ann', () => inbox.act(user('ann'), { keys: [a.id], action, comment: '  ' })),
        ).rejects.toBeInstanceOf(BadRequestException);
      }
    });

    it('keeps marks per user, and none for an item the user may not see', async () => {
      const a = await ask('PR-I-4');
      const keys = [a.id];
      const mark = (who: string, marks: object) =>
        as(A, who, () => inbox.mark(user(who), { keys, ...marks }));
      expect(await mark('stranger', { flagged: true })).toEqual({ updated: 0 });
      await mark('ann', { read: true, flagged: true });
      await mark('ann', { flagged: true });
      const item = (await list(A, 'ann')).items.find((i) => i.key === a.id);
      expect(item).toMatchObject({ unread: false, flagged: true });

      await mark('ann', { snoozedUntil: new Date(Date.now() + 60_000).toISOString() });
      expect(refs(await list(A, 'ann'))).not.toContain('PR-I-4');
      expect(refs(await list(A, 'ann', { folder: 'snoozed' }))).toEqual(['PR-I-4']);
      await mark('ann', { snoozedUntil: new Date(Date.now() - 1000).toISOString() });
      expect(refs(await list(A, 'ann'))).toContain('PR-I-4');
      const own = await as(A, 'asker', () => inbox.detail(user('asker'), a.id));
      expect(own.flagged).toBe(false);
    });

    it('opens an approval by the number of its record and shows that record', async () => {
      await as(A, 'asker', () =>
        ds.getRepository(PurchaseRequisition).save({
          prNumber: 'PR-I-5',
          prDate: new Date('2026-12-01'),
          requiredByDate: new Date('2026-12-20'),
          requesterId: 'asker',
          requesterName: 'Asha',
          department: 'Stores',
          totalAmount: 1200,
          purpose: 'Refill',
          items: [
            {
              itemName: 'Sheet',
              quantity: 4,
              uom: 'PCS',
              estimatedUnitPrice: 300,
              estimatedTotal: 1200,
            },
          ],
        } as any),
      );
      const a = await ask('PR-I-5');
      // Taking part in an approval does not open a record the role may not see.
      const blind = await as(A, 'ann', () => inbox.detail(user('ann'), 'PR-I-5'));
      expect(blind).toMatchObject({ key: a.id, record: null, recordHidden: true, amount: null });

      const buyer = { ...user('ann'), permissions: ['PROCUREMENT_VIEW'] };
      const seen = await as(A, 'ann', () => inbox.detail(buyer, 'PR-I-5'));
      expect(seen.recordHidden).toBe(false);
      expect(seen).toMatchObject({ key: a.id, canDecide: true, canDelegate: true, amount: 1200 });
      expect(seen.record).toMatchObject({ kind: 'Purchase requisition', number: 'PR-I-5' });
      expect(seen.record!.url).toMatch(/^\/procurement\/requisitions\/view\/[0-9a-f-]{36}$/);
      expect(seen.record!.lines).toEqual([
        { item: 'Sheet', quantity: 4, unit: 'PCS', price: 300, total: 1200 },
      ]);
      expect(seen.steps.map((s) => s.approver)).toEqual(['ann', 'ben']);

      for (const [company, who] of [
        [A, 'stranger'],
        [B, 'ann'],
      ]) {
        await expect(
          as(company, who, () => inbox.detail(user(who), 'PR-I-5')),
        ).rejects.toBeInstanceOf(NotFoundException);
      }
    });

    it('keeps the company queue and all approvals to administrators', async () => {
      const queued = await as(A, 'asker', () =>
        new PendingApprovalItemService(ds.getRepository(PendingApprovalItem)).create(A, {
          title: 'Queue item',
          referenceNo: 'Q-1',
          moduleUrl: '/sales/orders',
        }),
      );
      const key = `queue-${queued.id}`;
      await expect(list(A, 'ann', { folder: 'queue' })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(list(A, 'ann', { folder: 'all' })).rejects.toBeInstanceOf(ForbiddenException);
      const refused = await as(A, 'ann', () =>
        inbox.act(user('ann'), { keys: [key], action: 'approve' }),
      );
      expect(refused.done).toEqual([]);

      const page = await as(A, 'boss', () => inbox.list(boss, { folder: 'queue' }));
      expect(refs(page)).toEqual(['Q-1']);
      expect((await as(B, 'boss', () => inbox.list(boss, { folder: 'queue' }))).items).toEqual([]);
      const done = await as(A, 'boss', () => inbox.act(boss, { keys: [key], action: 'approve' }));
      expect(done).toEqual({ done: [key], failed: [] });
      expect(await as(A, 'boss', () => inbox.detail(boss, key))).toMatchObject({
        status: 'approved',
        link: '/sales/orders',
      });
    });
  });
});
