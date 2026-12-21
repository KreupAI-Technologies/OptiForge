import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  WorkflowDefinition,
  WorkflowStatus,
} from '../../src/modules/workflow/entities/workflow-definition.entity';
import { WorkflowHistory } from '../../src/modules/workflow/entities/workflow-history.entity';
import {
  InstanceStatus,
  WorkflowInstance,
} from '../../src/modules/workflow/entities/workflow-instance.entity';
import { WorkflowLogicService } from '../../src/modules/workflow/services/workflow-logic.service';

/**
 * GAP-23 workflow logic on real migrations: branch rules evaluated against
 * sample data, scenarios gating activation, error policies driving retry /
 * manual resolution of failed executions, and definition versions with
 * deploy and rollback. Company isolation throughout.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'misc2_workflow_logic_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>, user = 'designer') =>
  TenantContext.run({ companyId, userId: user, username: user, isSystemAdmin: false }, fn);
const inA = <T>(fn: () => Promise<T>, user?: string) => as(A, fn, user);

const PO_BRANCHES = [
  {
    name: 'CFO approval',
    priority: 1,
    groupLogicOperator: 'AND',
    conditionGroups: [
      {
        logicOperator: 'AND',
        conditions: [
          { field: 'amount', fieldType: 'number', operator: 'greater_than', value: 100000 },
          { field: 'department', fieldType: 'string', operator: 'equals', value: 'Finance' },
        ],
      },
    ],
    thenActions: ['send_to_cfo'],
  },
  {
    name: 'Manager approval',
    priority: 2,
    groupLogicOperator: 'OR',
    conditionGroups: [
      {
        logicOperator: 'AND',
        conditions: [
          { field: 'amount', fieldType: 'number', operator: 'greater_than', value: 50000 },
        ],
      },
      {
        logicOperator: 'AND',
        conditions: [
          { field: 'vendor.tier', fieldType: 'string', operator: 'equals', value: 'new' },
        ],
      },
    ],
    thenActions: ['send_to_manager'],
  },
];

describePg('Workflow logic', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: WorkflowLogicService;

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
    for (const id of [A, B]) {
      await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, $2, $3)`, [
        id,
        `Company ${id.slice(-2)}`,
        id,
      ]);
    }
    svc = new WorkflowLogicService(ds);
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('evaluates branches by priority and validates rules', async () => {
    await expect(inA(() => svc.createRule({ name: 'Empty', branches: [] }))).rejects.toThrow(
      /at least one branch/,
    );
    await expect(
      inA(() =>
        svc.createRule({
          name: 'Bad',
          branches: [
            {
              ...PO_BRANCHES[0],
              conditionGroups: [
                {
                  logicOperator: 'AND',
                  conditions: [
                    {
                      field: 'amount',
                      fieldType: 'number',
                      operator: 'greater_than',
                      value: 'lots',
                    },
                  ],
                },
              ],
            },
          ] as any,
        }),
      ),
    ).rejects.toThrow(/compares with a number/);
    const rule = await inA(() =>
      svc.createRule({
        name: 'PO approval',
        branches: PO_BRANCHES as any,
        defaultAction: 'auto_approve',
      }),
    );
    expect(rule.status).toBe('draft');
    await expect(
      inA(() => svc.createRule({ name: 'PO approval', branches: PO_BRANCHES as any })),
    ).rejects.toThrow(/already exists/);

    const cfo = await inA(() => svc.testRule(rule.id, { amount: 150000, department: 'Finance' }));
    expect(cfo).toMatchObject({ matchedBranch: 'CFO approval', actions: ['send_to_cfo'] });
    const mgr = await inA(() =>
      svc.testRule(rule.id, { amount: 20000, department: 'Ops', vendor: { tier: 'NEW' } }),
    );
    expect(mgr).toMatchObject({ matchedBranch: 'Manager approval', actions: ['send_to_manager'] });
    const low = await inA(() => svc.testRule(rule.id, { amount: 1000 }));
    expect(low).toMatchObject({
      matchedBranch: null,
      outcome: 'default',
      actions: ['auto_approve'],
    });
    expect(low.missingFields).toEqual(expect.arrayContaining(['department', 'vendor.tier']));
    // Another company cannot see or run it.
    expect(await as(B, () => svc.listRules())).toEqual([]);
    await expect(as(B, () => svc.testRule(rule.id, {}))).rejects.toThrow(/not found/);
  });

  it('runs scenarios and only activates a rule whose scenarios pass', async () => {
    const [rule] = await inA(() => svc.listRules());
    await expect(
      inA(() =>
        svc.createScenario({ ruleId: rule.id, name: 'x', mockData: {}, expectedBranch: 'Nowhere' }),
      ),
    ).rejects.toThrow(/must be one of: default, CFO approval, Manager approval/);
    const high = await inA(() =>
      svc.createScenario({
        ruleId: rule.id,
        name: 'High value',
        mockData: { amount: 200000, department: 'Finance' },
        expectedBranch: 'CFO approval',
      }),
    );
    const wrong = await inA(() =>
      svc.createScenario({
        ruleId: rule.id,
        name: 'Mislabelled',
        mockData: { amount: 60000, department: 'Ops', vendor: { tier: 'old' } },
        expectedBranch: 'default',
      }),
    );
    const partial = await inA(() =>
      svc.createScenario({
        ruleId: rule.id,
        name: 'Low value',
        mockData: { amount: 10 },
        expectedBranch: 'default',
      }),
    );
    const run = await inA(() => svc.runAll());
    expect(run).toMatchObject({ total: 3, passed: 1, warnings: 1, failed: 1 });
    expect(run.scenarios.find((s) => s.id === wrong.id)!.lastResult).toMatchObject({
      errors: ['Expected default, took Manager approval'],
    });
    expect(run.scenarios.find((s) => s.id === partial.id)!.lastStatus).toBe('warning');

    await expect(inA(() => svc.updateRule(rule.id, { status: 'active' }))).rejects.toThrow(
      /failing test scenario\(s\) first: Mislabelled/,
    );
    await inA(() => svc.updateScenario(wrong.id, { expectedBranch: 'Manager approval' }));
    expect((await inA(() => svc.runScenario(wrong.id))).lastStatus).toBe('success');
    expect((await inA(() => svc.updateRule(rule.id, { status: 'active' }))).status).toBe('active');
    await expect(inA(() => svc.deleteRule(rule.id))).rejects.toThrow(/Deactivate/);
    expect((await inA(() => svc.runScenario(high.id))).lastStatus).toBe('success');
  });

  it('retries a failed execution within its policy and resolves one by hand', async () => {
    await expect(
      inA(() =>
        svc.createPolicy({
          name: 'Bad',
          errorPattern: '([',
          severity: 'high',
          maxRetries: 1,
          retryDelayMs: 0,
          recoveryActions: ['retry'],
        }),
      ),
    ).rejects.toThrow(/not a valid regular expression/);
    await inA(() =>
      svc.createPolicy({
        name: 'SMTP',
        errorPattern: 'smtp.*(timeout|refused)',
        severity: 'high',
        maxRetries: 2,
        retryDelayMs: 5000,
        recoveryActions: ['retry', 'notify'],
      }),
    );
    await inA(() =>
      svc.createPolicy({
        name: 'Validation',
        errorPattern: 'invalid',
        severity: 'low',
        maxRetries: 0,
        retryDelayMs: 0,
        recoveryActions: ['manual'],
      }),
    );
    const def = await inA(() =>
      ds.getRepository(WorkflowDefinition).save({ name: 'PO flow', status: WorkflowStatus.ACTIVE }),
    );
    const failed = (n: string, msg: string) =>
      inA(() =>
        ds.getRepository(WorkflowInstance).save({
          instanceNumber: n,
          definitionId: def.id,
          status: InstanceStatus.FAILED,
          currentStepName: 'Send mail',
          errorMessage: msg,
        }),
      );
    const mail = await failed('WF-1', 'SMTP connection timeout after 30s');
    const bad = await failed('WF-2', 'Invalid PO number');

    const list = await inA(() => svc.failures());
    expect(list.find((f) => f.id === mail.id)).toMatchObject({
      policyName: 'SMTP',
      canRetry: true,
      workflowName: 'PO flow',
    });
    expect(list.find((f) => f.id === bad.id)).toMatchObject({
      policyName: 'Validation',
      canRetry: false,
    });

    await expect(inA(() => svc.retry(bad.id))).rejects.toThrow(/does not allow retries/);
    for (let n = 1; n <= 2; n++) {
      const r = await inA(() => svc.retry(mail.id), 'ops');
      expect(r).toMatchObject({
        status: InstanceStatus.RUNNING,
        errorDetails: expect.objectContaining({ retryCount: n, retriedBy: 'ops' }),
      });
      expect(
        new Date(r.errorDetails.retryAfter).getTime() -
          new Date(r.errorDetails.lastRetryAt).getTime(),
      ).toBe(5000);
      // A retried execution stays on the failures list (no longer retryable while it runs).
      expect((await inA(() => svc.failures())).find((f) => f.id === mail.id)).toMatchObject({
        status: InstanceStatus.RUNNING,
        canRetry: false,
      });
      await inA(() =>
        ds
          .getRepository(WorkflowInstance)
          .update({ id: mail.id }, { status: InstanceStatus.FAILED, errorMessage: 'SMTP refused' }),
      );
    }
    await expect(inA(() => svc.retry(mail.id))).rejects.toThrow(/Already retried 2 of 2/);
    const closed = await inA(() => svc.resolve(mail.id, 'Sent by hand'), 'ops');
    expect(closed).toMatchObject({
      status: InstanceStatus.CANCELLED,
      errorDetails: expect.objectContaining({ resolved: true, resolution: 'Sent by hand' }),
    });
    await expect(inA(() => svc.resolve(mail.id, 'again'))).rejects.toThrow(
      /is cancelled, not failed/,
    );
    const history = await inA(() =>
      ds.getRepository(WorkflowHistory).find({ where: { instanceId: mail.id } }),
    );
    expect(history.map((h) => h.eventType).sort()).toEqual([
      'instance_cancelled',
      'step_retried',
      'step_retried',
    ]);
    await expect(as(B, () => svc.retry(bad.id))).rejects.toThrow(/not found/);
  });

  it('versions a definition, deploys drafts and rolls back', async () => {
    const def = await inA(() =>
      ds.getRepository(WorkflowDefinition).save({
        name: 'GRN flow',
        status: WorkflowStatus.DRAFT,
        steps: [{ id: 's1', name: 'Inspect', actions: [] }] as any,
      }),
    );
    const v1 = await inA(() => svc.createVersion(def.id, 'First cut'));
    expect(v1).toMatchObject({ version: 2, status: 'draft' });
    expect(v1.changelog).toEqual([
      expect.objectContaining({ type: 'added', component: 'Step Inspect' }),
    ]);
    await expect(inA(() => svc.createVersion(def.id, 'again'))).rejects.toThrow(/still a draft/);
    await inA(() => svc.deploy(v1.id), 'lead');
    expect(
      await inA(() => ds.getRepository(WorkflowDefinition).findOneByOrFail({ id: def.id })),
    ).toMatchObject({ version: 2, status: 'active' });
    await expect(inA(() => svc.createVersion(def.id, 'no change'))).rejects.toThrow(
      /Nothing changed since v2/,
    );

    await inA(() =>
      ds
        .getRepository(WorkflowDefinition)
        .update({ id: def.id }, { steps: [{ id: 's2', name: 'Put away', actions: [] }] as any }),
    );
    const v2 = await inA(() => svc.createVersion(def.id, 'Skip inspection'));
    expect(v2.changelog.map((c) => `${c.type}:${c.impact}`).sort()).toEqual([
      'added:non-breaking',
      'removed:breaking',
    ]);
    await inA(() => svc.deploy(v2.id));
    const all = await inA(() => svc.listVersions(def.id));
    expect(all.map((v) => `${v.version}:${v.status}`)).toEqual(['3:deployed', '2:superseded']);
    await expect(inA(() => svc.deploy(v1.id))).rejects.toThrow(/only a draft can be deployed/);

    const running = await inA(() =>
      ds
        .getRepository(WorkflowInstance)
        .save({ instanceNumber: 'WF-R', definitionId: def.id, status: InstanceStatus.RUNNING }),
    );
    await expect(inA(() => svc.rollback(v1.id))).rejects.toThrow(
      /1 execution\(s\) of this workflow are running/,
    );
    await inA(() =>
      ds
        .getRepository(WorkflowInstance)
        .update({ id: running.id }, { status: InstanceStatus.COMPLETED }),
    );
    await inA(() => svc.rollback(v1.id));
    const back = await inA(() =>
      ds.getRepository(WorkflowDefinition).findOneByOrFail({ id: def.id }),
    );
    expect(back.version).toBe(2);
    expect((back.steps as any[]).map((s) => s.name)).toEqual(['Inspect']);
    expect(
      (await inA(() => svc.listVersions(def.id))).map((v) => `${v.version}:${v.status}`),
    ).toEqual(['3:rolled_back', '2:deployed']);
    await expect(inA(() => svc.rollback(v1.id))).rejects.toThrow(/v2 is deployed/);
    expect(await as(B, () => svc.listVersions(def.id))).toEqual([]);

    // A settings-only change is a change too.
    await inA(() =>
      ds
        .getRepository(WorkflowDefinition)
        .update({ id: def.id }, { metadata: { slaHours: 4 } as any }),
    );
    const v3 = await inA(() => svc.createVersion(def.id, 'Tighter SLA'));
    expect(v3.changelog).toEqual([expect.objectContaining({ component: 'Settings' })]);
    await inA(() => svc.deploy(v3.id));

    // The designer holds an active workflow's edits in metadata.draftSteps: the next version
    // publishes those steps, and deploying it clears the held-back copy.
    await inA(() =>
      ds.getRepository(WorkflowDefinition).update(
        { id: def.id },
        {
          metadata: {
            slaHours: 4,
            draftSteps: [
              { id: 's1', name: 'Inspect', actions: [] },
              { id: 's3', name: 'Label', actions: [] },
            ],
          } as any,
        },
      ),
    );
    const v4 = await inA(() => svc.createVersion(def.id, 'Add labelling'));
    expect((v4.snapshot.steps ?? []).map((s: any) => s.name)).toEqual(['Inspect', 'Label']);
    expect(v4.snapshot.metadata).toEqual({ slaHours: 4 });
    expect(v4.changelog).toEqual([
      expect.objectContaining({ type: 'added', component: 'Step Label' }),
    ]);
    await inA(() => svc.deploy(v4.id));
    const live = await inA(() =>
      ds.getRepository(WorkflowDefinition).findOneByOrFail({ id: def.id }),
    );
    expect((live.steps as any[]).map((s) => s.name)).toEqual(['Inspect', 'Label']);
    expect(live.metadata).toEqual({ slaHours: 4 });
  });

  it('lists failures even when many healthy executions ran more recently', async () => {
    const def = await inA(() =>
      ds
        .getRepository(WorkflowDefinition)
        .save({ name: 'Busy flow', status: WorkflowStatus.ACTIVE }),
    );
    const failed = await inA(() =>
      ds.getRepository(WorkflowInstance).save({
        instanceNumber: 'WF-BUSY-F',
        definitionId: def.id,
        status: InstanceStatus.FAILED,
        errorMessage: 'boom',
      }),
    );
    await inA(() =>
      ds.getRepository(WorkflowInstance).save(
        Array.from({ length: 210 }, (_, n) => ({
          instanceNumber: `WF-BUSY-${n}`,
          definitionId: def.id,
          status: InstanceStatus.RUNNING,
        })),
      ),
    );
    const list = await inA(() => svc.failures());
    expect(list.map((f) => f.id)).toContain(failed.id);
    expect(list.every((f) => f.status !== InstanceStatus.RUNNING || f.retryCount > 0)).toBe(true);
  });
});
