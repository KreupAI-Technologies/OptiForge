import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { WorkflowApproval } from '../../src/modules/workflow/entities/workflow-approval.entity';
import { ApprovalStep } from '../../src/modules/workflow/entities/approval-step.entity';
import { ApprovalComment } from '../../src/modules/workflow/entities/approval-comment.entity';
import { WorkflowDocument } from '../../src/modules/workflow/entities/workflow-document.entity';
import { ApprovalService } from '../../src/modules/workflow/services/approval.service';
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
      { emit: jest.fn() } as any,
      ds,
      {} as any,
    );
    tasks = new UserTaskService(ds.getRepository(WorkflowApproval), approvals);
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
});
