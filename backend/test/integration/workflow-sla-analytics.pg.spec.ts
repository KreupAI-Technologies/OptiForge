import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { WorkflowApproval } from '../../src/modules/workflow/entities/workflow-approval.entity';
import { ApprovalStep } from '../../src/modules/workflow/entities/approval-step.entity';
import { ApprovalComment } from '../../src/modules/workflow/entities/approval-comment.entity';
import { WorkflowDocument } from '../../src/modules/workflow/entities/workflow-document.entity';
import { ApprovalService } from '../../src/modules/workflow/services/approval.service';
import { SLAService } from '../../src/modules/workflow/services/sla.service';
import { WorkflowAnalyticsService } from '../../src/modules/workflow/services/workflow-analytics.service';
import { UserTaskService } from '../../src/modules/workflow/services/user-task.service';

/**
 * Workflow SLA tracking and approval analytics are derived from the persisted
 * approvals: they survive a restart (new service instances see the same data),
 * each company sees only its own approvals, and an SLA escalation is sent once.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'workflow_sla_analytics_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const HOUR = 60 * 60 * 1000;
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);

describePg('Workflow SLA and analytics from approval_steps', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let approvals: ApprovalService;
  const notifications = { notifySLABreached: jest.fn() };
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };
  // A fresh set of services, as after a restart.
  const services = () => ({
    sla: new SLAService(
      ds.getRepository(WorkflowApproval),
      ds.getRepository(ApprovalStep),
      notifications as any,
    ),
    slaWithRoles: new SLAService(
      ds.getRepository(WorkflowApproval),
      ds.getRepository(ApprovalStep),
      notifications as any,
      ds,
    ),
    analytics: new WorkflowAnalyticsService(ds.getRepository(WorkflowApproval), ds),
    tasks: new UserTaskService(ds.getRepository(WorkflowApproval), approvals),
  });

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
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  /** Raises a two-step purchase requisition approval created `hoursAgo` hours ago. */
  const raise = async (companyId: string, ref: string, hoursAgo: number) => {
    const a = await as(companyId, 'requester', () =>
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
    await ds.query(`UPDATE workflow_approvals SET "createdAt" = $2 WHERE id = $1`, [
      a.id,
      new Date(Date.now() - hoursAgo * HOUR),
    ]);
    return a;
  };

  let breachedA: string;
  let freshA: string;
  let doneA: string;

  beforeAll(async () => {
    breachedA = (await raise(A, 'PR-A-OLD', 30)).id; // past the 24h SLA of step 1
    freshA = (await raise(A, 'PR-A-NEW', 1)).id;
    doneA = (await raise(A, 'PR-A-DONE', 10)).id;
    await raise(B, 'PR-B-1', 50);
    // PR-A-DONE: manager decides after 2h, finance after another 30h (step 2 SLA is 24h).
    await ds.query(
      `UPDATE approval_steps SET status = 'approved', "decidedAt" = $2 WHERE "approvalId" = $1 AND "stepNumber" = 1`,
      [doneA, new Date(Date.now() - 8 * HOUR)],
    );
    await ds.query(
      `UPDATE approval_steps SET status = 'approved', "decidedAt" = $2 WHERE "approvalId" = $1 AND "stepNumber" = 2`,
      [doneA, new Date(Date.now() + 22 * HOUR)],
    );
    await ds.query(
      `UPDATE workflow_approvals SET status = 'approved', "currentStep" = 2, "completedAt" = $2 WHERE id = $1`,
      [doneA, new Date(Date.now() + 22 * HOUR)],
    );
  });

  it('derives the running SLA of each open approval, per company', async () => {
    const { sla } = services();
    const activeA = await as(A, 'mgr', () => sla.getAllActiveSLAs());
    expect(activeA.map((t) => t.approvalId).sort()).toEqual([breachedA, freshA].sort());
    const old = activeA.find((t) => t.approvalId === breachedA)!;
    expect(old).toMatchObject({
      stepNumber: 1,
      slaHours: 24,
      status: 'breached',
      remainingHours: 0,
    });
    expect(activeA.find((t) => t.approvalId === freshA)).toMatchObject({ status: 'on-track' });
    expect((await as(A, 'mgr', () => sla.getBreachedSLAs())).map((t) => t.approvalId)).toEqual([
      breachedA,
    ]);

    const activeB = await as(B, 'mgr', () => sla.getAllActiveSLAs());
    expect(activeB).toHaveLength(1);
    expect(activeB[0].approvalId).not.toBe(breachedA);
    expect(await as(B, 'mgr', () => sla.getSLAStatus(breachedA, 1))).toBeNull();
  });

  it('gives inbox tasks their SLA due date and status', async () => {
    const inbox = await as(A, 'mgr', () => services().tasks.getUserInbox('mgr'));
    const old = inbox.find((t) => t.id === breachedA)!;
    expect(old.slaStatus).toBe('breached');
    expect(old.dueDate).toBeInstanceOf(Date);
    expect(inbox.find((t) => t.id === freshA)?.slaStatus).toBe('on-track');
  });

  it('computes approval metrics from the stored steps, per company', async () => {
    const { analytics } = services();
    const m = await as(A, 'mgr', () => analytics.getWorkflowMetrics());
    expect(m).toMatchObject({
      totalWorkflows: 3,
      completedWorkflows: 1,
      pendingWorkflows: 2,
      rejectedWorkflows: 0,
    });
    expect(m.averageCompletionTime).toBeCloseTo(32, 0);
    // PR-A-OLD (step 1 overdue) and PR-A-DONE (step 2 took 30h) breached their SLA.
    expect(m.slaComplianceRate).toBeCloseTo(100 / 3, 1);
    expect(m.approverPerformance.map((p) => p.approverId).sort()).toEqual(['fin', 'mgr']);

    const perf = await as(A, 'mgr', () => analytics.getWorkflowPerformance(doneA));
    expect(perf!.steps.map((s) => [s.stepNumber, s.slaStatus, Math.round(s.duration!)])).toEqual([
      [1, 'met', 2],
      [2, 'breached', 30],
    ]);
    expect(await as(B, 'mgr', () => analytics.getWorkflowPerformance(doneA))).toBeNull();

    const b = await as(B, 'mgr', () => analytics.getWorkflowMetrics());
    expect(b).toMatchObject({ totalWorkflows: 1, pendingWorkflows: 1 });
  });

  it('reports approvals and names their approvers, per company', async () => {
    for (const [company, firstName] of [
      [A, 'Asha'],
      [B, 'Bela'],
    ]) {
      await ds.query(
        `INSERT INTO hr_employees ("companyId", "employeeCode", "firstName", "lastName") VALUES ($1, 'mgr', $2, 'Rao')`,
        [company, firstName],
      );
    }
    const { analytics } = services();
    const a = await as(A, 'mgr', () => analytics.getApprovalReport(30));
    expect(a.summary).toMatchObject({ total: 3, onTime: 1, breached: 2 });
    expect(a.waiting).toEqual({ open: 2, approaching: 0, overdue: 1 });
    expect(a.approvers.map((p) => p.approverName)).toEqual(['Asha Rao', 'fin']);

    // Older than the period, but still waiting.
    const b = await as(B, 'mgr', () => analytics.getApprovalReport(1));
    expect(b.summary.total).toBe(0);
    expect(b.waiting).toEqual({ open: 1, approaching: 0, overdue: 1 });
    const b30 = await as(B, 'mgr', () => analytics.getApprovalReport(30));
    expect(b30.approvers.map((p) => p.approverName)).toEqual(['Bela Rao']);
  });

  it('sends each SLA escalation once and records it on the step', async () => {
    notifications.notifySLABreached.mockClear();
    // The hourly job runs outside any company.
    expect(await services().sla.checkAllSLAs()).toBe(2); // PR-A-OLD and PR-B-1
    const told = notifications.notifySLABreached.mock.calls.map((c) => `${c[0]}:${c[1]}`);
    expect(told).toEqual(expect.arrayContaining([`mgr:${breachedA}`, `requester:${breachedA}`]));
    expect(told.some((t) => t.endsWith(freshA))).toBe(false);

    const step = await ds
      .getRepository(ApprovalStep)
      .findOneOrFail({ where: { approvalId: breachedA, stepNumber: 1 } });
    expect(step.metadata?.slaEscalations).toEqual(['escalate@100']);
    expect(step.companyId).toBe(A);

    notifications.notifySLABreached.mockClear();
    expect(await services().sla.checkAllSLAs()).toBe(0);
    expect(notifications.notifySLABreached).not.toHaveBeenCalled();
  });

  it("escalates to the users holding the rule's role in that company, else falls back", async () => {
    const HEAD_A = '00000000-0000-4000-8000-00000000ead1';
    const HEAD_B = '00000000-0000-4000-8000-00000000ead2';
    const OLD_HEAD = '00000000-0000-4000-8000-00000000ead3';
    const ROLE = '00000000-0000-4000-8000-0000000000e1';
    await ds.query(
      `INSERT INTO it_roles (id, code, name, status) VALUES ($1, 'PROCUREMENT_HEAD', 'Procurement Head', 'Active')`,
      [ROLE],
    );
    const user = (id: string, name: string, company: string, status = 'Active') =>
      ds.query(
        `INSERT INTO it_users (id, username, email, "passwordHash", "firstName", "lastName", "fullName", "companyId", status)
         VALUES ($1, $2, $5, 'x', $2, 'H', $2, $3, $4)`,
        [id, name, company, status, `${name}@x.test`],
      );
    await user(HEAD_A, 'wf-sla-head-a', A);
    await user(HEAD_B, 'wf-sla-head-b', B);
    await user(OLD_HEAD, 'wf-sla-old-head', A, 'Inactive');
    for (const u of [HEAD_A, HEAD_B, OLD_HEAD]) {
      await ds.query(
        `INSERT INTO it_user_roles ("userId", "roleId", status) VALUES ($1, $2, 'Active')`,
        [u, ROLE],
      );
    }
    expect(await services().slaWithRoles.usersInRoles(['procurement_head'], A)).toEqual([HEAD_A]);

    const late = (await raise(A, 'PR-A-ROLE', 30)).id;
    notifications.notifySLABreached.mockClear();
    expect(await services().slaWithRoles.checkAllSLAs()).toBe(1);
    const told = notifications.notifySLABreached.mock.calls.map((c) => `${c[0]}:${c[1]}`).sort();
    // The company's procurement head and the overdue approver; not the requester, nobody from company B.
    expect(told).toEqual([`${HEAD_A}:${late}`, `mgr:${late}`].sort());

    // Nobody holds the role any more: back to the approver and the requester.
    await ds.query(`UPDATE it_user_roles SET "revokedAt" = now() WHERE "userId" = $1`, [HEAD_A]);
    const later = (await raise(A, 'PR-A-ROLE-2', 30)).id;
    notifications.notifySLABreached.mockClear();
    expect(await services().slaWithRoles.checkAllSLAs()).toBe(1);
    expect(notifications.notifySLABreached.mock.calls.map((c) => `${c[0]}:${c[1]}`).sort()).toEqual(
      [`mgr:${later}`, `requester:${later}`].sort(),
    );
  });
});
