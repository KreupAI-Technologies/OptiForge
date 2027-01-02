import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { noteRecordChange, takeRecordChanges } from '../../src/common/approvals/approval-watch';
import { ApprovalWatchSubscriber } from '../../src/common/approvals/approval-watch.subscriber';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { APPROVAL_ROUTES } from '../../src/modules/approval-routing/approval-routes';
import { ApprovalRoutingService } from '../../src/modules/approval-routing/approval-routing.service';
import { ShiftSwap } from '../../src/modules/hr/entities/shift-swap.entity';
import { ShiftSwapService } from '../../src/modules/hr/services/shift-swap.service';
import { ApprovalComment } from '../../src/modules/workflow/entities/approval-comment.entity';
import { ApprovalStep } from '../../src/modules/workflow/entities/approval-step.entity';
import { WorkflowApproval } from '../../src/modules/workflow/entities/workflow-approval.entity';
import { WorkflowDocument } from '../../src/modules/workflow/entities/workflow-document.entity';
import { ApprovalCaller } from '../../src/modules/workflow/services/approval-access';
import { ApprovalService } from '../../src/modules/workflow/services/approval.service';

/**
 * Records that wait for a decision and their requests in the workflow inbox, on
 * the real migrations: the request opens and closes with the record, only
 * holders of the permission decide, and the decision changes the record.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'approval_routing_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';

const user = (n: number, permissions: string[]): ApprovalCaller => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  username: `user${n}`,
  permissions,
});
const requester = user(1, ['HR_EDIT']);
const approver = user(2, ['HR_EDIT']);
const viewer = user(3, ['HR_VIEW']);

describePg('Approval routing', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let routing: ApprovalRoutingService;
  let approvals: ApprovalService;
  const events: Array<{ type: string; payload: any }> = [];

  /** One request of `who`, as the interceptor runs it. */
  const as = <T>(who: ApprovalCaller, fn: () => Promise<T>, companyId = A): Promise<T> =>
    TenantContext.run(
      { companyId, userId: who.id, username: who.username, isSystemAdmin: false },
      async () => {
        const result = await fn();
        await routing.syncChanges(takeRecordChanges(TenantContext.current()!));
        return result;
      },
    );
  const swaps = () => new ShiftSwapService(ds.getRepository(ShiftSwap));
  const raise = (companyId = A) =>
    as(
      requester,
      () =>
        ds.getRepository(ShiftSwap).save({
          requesterId: requester.id,
          requesterName: 'Ravi',
          targetName: 'Kiran',
          status: 'Pending',
        } as Partial<ShiftSwap>),
      companyId,
    );
  const requestOf = (id: string) =>
    ds.getRepository(WorkflowApproval).find({ where: { recordId: id }, relations: ['steps'] });
  const decide = (who: ApprovalCaller, id: string, action: 'approve' | 'reject', why?: string) =>
    as(who, () => approvals.processAction(id, who.id!, action, why, who));

  beforeAll(async () => {
    admin = await new DataSource({ type: 'postgres', url: baseUrl }).initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    const url = new URL(baseUrl!);
    url.pathname = `/${DB}`;
    ds = await new DataSource({
      type: 'postgres',
      url: url.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber, ApprovalWatchSubscriber],
      extra: { max: 8 },
    }).initialize();
    await ds.runMigrations({ transaction: 'each' });
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $2)`, [
        id,
        id,
      ]);
    }
    const bus = {
      emit: async (type: string, payload: any) => {
        events.push({ type, payload });
      },
    };
    approvals = new ApprovalService(
      ds.getRepository(WorkflowApproval),
      ds.getRepository(ApprovalStep),
      ds.getRepository(ApprovalComment),
      ds.getRepository(WorkflowDocument),
      bus as any,
      ds,
      {} as any,
    );
    const grants = new Map([requester, approver, viewer].map((u) => [u.id, u]));
    routing = new ApprovalRoutingService(
      ds,
      { get: (type: unknown) => (type === ShiftSwapService ? swaps() : undefined) } as any,
      approvals,
      bus as any,
      { currentIdentity: async (id: string) => grants.get(id) ?? null } as any,
    );
    routing.onModuleInit();
  });

  afterAll(async () => {
    await ds?.destroy();
    await admin?.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin?.destroy();
  });

  it.each(APPROVAL_ROUTES.map((r) => [r.type, r] as const))(
    'the columns of %s exist',
    async (_type, route) => {
      await expect(routing.sync(route, A)).resolves.toEqual([]);
      await expect(
        routing.describe(
          { companyId: A, recordType: route.type, recordId: A } as WorkflowApproval,
          approver,
        ),
      ).resolves.toBeNull();
    },
  );

  it('opens a request for a waiting record and applies the approval to it', async () => {
    const swap = await raise();
    const [request] = await requestOf(swap.id);
    expect(request).toMatchObject({
      companyId: A,
      status: 'pending',
      approvalType: 'shift-swap',
      description: 'Ravi with Kiran',
      steps: [{ approverId: 'permission:HR_EDIT', status: 'pending' }],
    });

    await decide(approver, request.id, 'approve');
    expect(await ds.getRepository(ShiftSwap).findOneBy({ id: swap.id })).toMatchObject({
      status: 'Approved',
      approvedBy: 'user2',
    });
    const [closed] = await requestOf(swap.id);
    expect(closed).toMatchObject({
      status: 'approved',
      steps: [{ approverId: approver.id, status: 'approved' }],
    });
    expect(await requestOf(swap.id)).toHaveLength(1);
  });

  it('applies a rejection too', async () => {
    const swap = await raise();
    const [request] = await requestOf(swap.id);
    await decide(approver, request.id, 'reject', 'No cover that day');
    expect((await ds.getRepository(ShiftSwap).findOneBy({ id: swap.id }))!.status).toBe('Rejected');
  });

  it('is refused to the requester and to a role without the permission', async () => {
    const swap = await raise();
    const [request] = await requestOf(swap.id);
    // The step names a permission; without a matching user the requester is known by text only.
    await ds.getRepository(WorkflowApproval).update(request.id, { createdBy: requester.id });
    await expect(decide(requester, request.id, 'approve')).rejects.toThrow();
    await expect(decide(viewer, request.id, 'approve')).rejects.toThrow();

    // Nor does an approval raised by hand let someone decide who may not.
    const own = await as(requester, () =>
      approvals.createApproval(
        '',
        'shift-swap',
        swap.id,
        'sequential',
        [{ approverId: viewer.id!, stepNumber: 1 }],
        requester.id!,
      ),
    );
    await expect(decide(viewer, own.id, 'approve')).rejects.toThrow('Your role may not decide');
    expect((await ds.getRepository(ShiftSwap).findOneBy({ id: swap.id }))!.status).toBe('Pending');
  });

  it('closes the request when the record is decided or removed on its own screen', async () => {
    const decided = await raise();
    await as(approver, () => swaps().update(decided.id, { status: 'Rejected' }));
    expect(await requestOf(decided.id)).toMatchObject([
      { status: 'rejected', steps: [{ approverId: approver.id, status: 'rejected' }] },
    ]);

    const removed = await raise();
    await as(approver, () => swaps().remove(removed.id));
    expect(await requestOf(removed.id)).toMatchObject([
      { status: 'cancelled', steps: [{ status: 'skipped' }] },
    ]);
  });

  it('refuses a decision on a record that changed unseen, and closes the request', async () => {
    const swap = await raise();
    const [request] = await requestOf(swap.id);
    await ds.query(`UPDATE hr_shift_swaps SET status = 'Approved' WHERE id = $1`, [swap.id]);
    await expect(decide(approver, request.id, 'reject', 'Late')).rejects.toThrow('already decided');
    expect(await requestOf(swap.id)).toMatchObject([{ status: 'approved' }]);
  });

  it('uses an approval raised by hand instead of opening a second one', async () => {
    const id = '00000000-0000-4000-8000-00000000c0de';
    const asked = await as(requester, () =>
      approvals.createApproval(
        '',
        'shift_swap',
        id,
        'sequential',
        [{ approverId: approver.id!, stepNumber: 1 }],
        requester.id!,
      ),
    );
    await ds.query(
      `INSERT INTO hr_shift_swaps (id, "companyId", "requesterName", status) VALUES ($1, $2, 'Ravi', 'Pending')`,
      [id, A],
    );
    await routing.sweep();
    expect((await requestOf(id)).map((r) => r.id)).toEqual([asked.id]);
    await decide(approver, asked.id, 'approve');
    expect((await ds.getRepository(ShiftSwap).findOneBy({ id }))!.status).toBe('Approved');
  });

  it('sweeps up records written outside a request, each into its own company, once', async () => {
    await ds.query(
      `INSERT INTO hr_shift_swaps ("companyId", "requesterName", status) VALUES ($1, 'Asha', 'Pending')`,
      [B],
    );
    await routing.sweep();
    await routing.sweep();
    const rows = await ds.getRepository(WorkflowApproval).find({ where: { companyId: B } });
    expect(rows).toMatchObject([{ companyId: B, description: 'Asha', status: 'pending' }]);
  });

  it('tells approvers about swept records, except the backlog of the first hour', async () => {
    const add = (name: string) =>
      ds.query(
        `INSERT INTO hr_shift_swaps ("companyId", "requesterName", status) VALUES ($1, $2, 'Pending')`,
        [B, name],
      );
    events.length = 0;
    await add('Backlog');
    await routing.sweep();
    expect(events).toEqual([]);
    await ds.query(
      `UPDATE workflow_approvals SET "createdAt" = NOW() - INTERVAL '2 hours' WHERE "companyId" = $1`,
      [B],
    );
    await add('From a job');
    await routing.sweep();
    await routing.sweep();
    expect(events).toMatchObject([{ payload: { entityType: 'shift-swap' } }]);
  });

  it('finds a record noted by its primary key when the module knows it by another one', async () => {
    await ds.query(
      `INSERT INTO hr_resignation_requests (id, "resignationNumber", "employeeId", "employeeName",
         "employeeCode", "resignationDate", "requestedLastDay", "resignationReason", status,
         "companyId", "updatedAt")
       VALUES ('resignation-1', 'RES-1', 'e1', 'Meera', 'E1', NOW(), NOW(), 'Moving', 'approved',
         $1, NOW())`,
      [A],
    );
    await ds.query(
      `INSERT INTO hr_full_final_settlements (id, "settlementNumber", "resignationId", "employeeId",
         "employeeName", "employeeCode", "lastWorkingDay", status, "companyId", "updatedAt")
       VALUES ('settlement-1', 'FNF-1', 'resignation-1', 'e1', 'Meera', 'E1', NOW(),
         'pending_approval', $1, NOW())`,
      [A],
    );
    await as(requester, async () => noteRecordChange('hr_full_final_settlements', 'settlement-1'));
    expect(await requestOf('resignation-1')).toMatchObject([
      { recordType: 'final-settlement', status: 'pending' },
    ]);
  });

  it('opens and closes the request of a record kept as a document', async () => {
    const [{ pk }] = await ds.query(
      `INSERT INTO app_documents (collection, "docId", "companyId", data)
       VALUES ('sales.rfps', 'rfp-1', $1, '{"status":"submitted","rfpNumber":"RFP-1"}') RETURNING pk`,
      [A],
    );
    await as(requester, async () => noteRecordChange('app_documents', pk));
    expect(await requestOf('rfp-1')).toMatchObject([{ recordType: 'rfp', status: 'pending' }]);

    await ds.query(
      `UPDATE app_documents SET data = data || '{"status":"approved"}' WHERE pk = $1`,
      [pk],
    );
    await as(requester, async () => noteRecordChange('app_documents', pk));
    expect((await requestOf('rfp-1'))[0].status).not.toBe('pending');
  });
});
