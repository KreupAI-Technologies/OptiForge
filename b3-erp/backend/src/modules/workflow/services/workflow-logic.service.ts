import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, Raw } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { WorkflowDefinition, WorkflowStatus } from '../entities/workflow-definition.entity';
import {
  HistoryEventType,
  HistorySeverity,
  WorkflowHistory,
} from '../entities/workflow-history.entity';
import { InstanceStatus, WorkflowInstance } from '../entities/workflow-instance.entity';
import {
  Branch,
  BranchCondition,
  ChangelogEntry,
  DefinitionSnapshot,
  WorkflowBranchRule,
  WorkflowDefinitionVersion,
  WorkflowErrorPolicy,
  WorkflowTestScenario,
} from '../entities/workflow-logic.entity';
import {
  BranchRuleDto,
  ErrorPolicyDto,
  TestScenarioDto,
  UpdateBranchRuleDto,
  UpdateErrorPolicyDto,
  UpdateTestScenarioDto,
} from '../dto/workflow-logic.dto';

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';

export const OPERATORS = [
  'equals',
  'not_equals',
  'greater_than',
  'less_than',
  'contains',
  'not_contains',
  'starts_with',
  'ends_with',
  'is_empty',
  'is_not_empty',
] as const;
const UNARY = ['is_empty', 'is_not_empty'];

export interface ConditionTrace {
  branch: string;
  field: string;
  operator: string;
  expected: unknown;
  actual: unknown;
  result: boolean;
  missing: boolean;
}

export interface Evaluation {
  matchedBranch: string | null;
  outcome: string;
  actions: string[];
  trace: ConditionTrace[];
  missingFields: string[];
}

/** Reads a dotted path ("customer.tier") from the data. */
function read(data: unknown, path: string): { value: unknown; found: boolean } {
  let cur: any = data;
  for (const part of path.split('.')) {
    if (cur == null || typeof cur !== 'object' || !(part in cur))
      return { value: undefined, found: false };
    cur = cur[part];
  }
  return { value: cur, found: true };
}

function compare(c: BranchCondition, actual: unknown): boolean {
  const empty = actual == null || actual === '' || (Array.isArray(actual) && actual.length === 0);
  if (c.operator === 'is_empty') return empty;
  if (c.operator === 'is_not_empty') return !empty;
  if (actual === undefined) return false;
  if (c.fieldType === 'number' || ['greater_than', 'less_than'].includes(c.operator)) {
    const a = c.fieldType === 'date' ? Date.parse(String(actual)) : Number(actual);
    const e = c.fieldType === 'date' ? Date.parse(String(c.value)) : Number(c.value);
    if (Number.isNaN(a) || Number.isNaN(e)) return false;
    switch (c.operator) {
      case 'equals':
        return a === e;
      case 'not_equals':
        return a !== e;
      case 'greater_than':
        return a > e;
      case 'less_than':
        return a < e;
    }
  }
  if (c.fieldType === 'boolean') {
    const a = actual === true || actual === 'true';
    const e = c.value === true || c.value === 'true';
    if (c.operator === 'equals') return a === e;
    if (c.operator === 'not_equals') return a !== e;
  }
  const a = Array.isArray(actual) ? actual.map(String) : String(actual).toLowerCase();
  const e = String(c.value ?? '').toLowerCase();
  switch (c.operator) {
    case 'equals':
      return Array.isArray(a) ? false : a === e;
    case 'not_equals':
      return Array.isArray(a) ? true : a !== e;
    case 'contains':
      return Array.isArray(a) ? a.map((x) => x.toLowerCase()).includes(e) : a.includes(e);
    case 'not_contains':
      return Array.isArray(a) ? !a.map((x) => x.toLowerCase()).includes(e) : !a.includes(e);
    case 'starts_with':
      return !Array.isArray(a) && a.startsWith(e);
    case 'ends_with':
      return !Array.isArray(a) && a.endsWith(e);
    default:
      return false;
  }
}

/** First branch (by priority) whose condition groups hold; else the default action. */
export function evaluateBranches(
  rule: Pick<WorkflowBranchRule, 'branches' | 'defaultAction'>,
  data: unknown,
): Evaluation {
  const trace: ConditionTrace[] = [];
  const missing = new Set<string>();
  const branches = [...(rule.branches ?? [])].sort((a, b) => a.priority - b.priority);
  for (const b of branches) {
    const groups = b.conditionGroups.map((g) => {
      const results = g.conditions.map((c) => {
        const { value, found } = read(data, c.field);
        if (!found && !UNARY.includes(c.operator)) missing.add(c.field);
        const result = compare(c, value);
        trace.push({
          branch: b.name,
          field: c.field,
          operator: c.operator,
          expected: c.value,
          actual: value,
          result,
          missing: !found,
        });
        return result;
      });
      return g.logicOperator === 'OR' ? results.some(Boolean) : results.every(Boolean);
    });
    const hit = b.groupLogicOperator === 'OR' ? groups.some(Boolean) : groups.every(Boolean);
    if (hit) {
      return {
        matchedBranch: b.name,
        outcome: b.name,
        actions: b.thenActions ?? [],
        trace,
        missingFields: [...missing],
      };
    }
  }
  return {
    matchedBranch: null,
    outcome: 'default',
    actions: rule.defaultAction ? [rule.defaultAction] : [],
    trace,
    missingFields: [...missing],
  };
}

/** Rejects a branch set the engine could not evaluate. */
export function validateBranches(branches: Branch[]): Branch[] {
  if (!Array.isArray(branches) || branches.length === 0)
    throw new BadRequestException('A rule needs at least one branch');
  const names = new Set<string>();
  const priorities = new Set<number>();
  return branches.map((b, bi) => {
    const name = String(b?.name ?? '').trim();
    if (!name) throw new BadRequestException(`Branch ${bi + 1} needs a name`);
    if (name.toLowerCase() === 'default')
      throw new BadRequestException('"default" is reserved for the default action');
    if (names.has(name.toLowerCase()))
      throw new BadRequestException(`Two branches are called ${name}`);
    names.add(name.toLowerCase());
    const priority = Number(b.priority ?? bi + 1);
    if (!Number.isInteger(priority) || priority < 1)
      throw new BadRequestException(`${name}: priority must be a whole number from 1`);
    if (priorities.has(priority))
      throw new BadRequestException(`Two branches have priority ${priority}`);
    priorities.add(priority);
    if (!Array.isArray(b.conditionGroups) || b.conditionGroups.length === 0) {
      throw new BadRequestException(`${name}: add at least one condition`);
    }
    const conditionGroups = b.conditionGroups.map((g, gi) => {
      if (!Array.isArray(g?.conditions) || g.conditions.length === 0) {
        throw new BadRequestException(`${name}: condition group ${gi + 1} is empty`);
      }
      return {
        id: String(g.id ?? `g${gi + 1}`),
        logicOperator: g.logicOperator === 'OR' ? 'OR' : 'AND',
        conditions: g.conditions.map((c, ci) => {
          const field = String(c?.field ?? '').trim();
          if (!field) throw new BadRequestException(`${name}: condition ${ci + 1} needs a field`);
          if (!OPERATORS.includes(c.operator as any))
            throw new BadRequestException(`${name}: unknown operator ${c.operator}`);
          const fieldType = (
            ['string', 'number', 'boolean', 'date'].includes(c.fieldType) ? c.fieldType : 'string'
          ) as BranchCondition['fieldType'];
          if (!UNARY.includes(c.operator)) {
            if (c.value === undefined || c.value === null || c.value === '')
              throw new BadRequestException(`${name}: ${field} needs a value`);
            if (fieldType === 'number' && Number.isNaN(Number(c.value)))
              throw new BadRequestException(`${name}: ${field} compares with a number`);
            if (fieldType === 'date' && Number.isNaN(Date.parse(String(c.value))))
              throw new BadRequestException(`${name}: ${field} compares with a date`);
          }
          return {
            id: String(c.id ?? `c${ci + 1}`),
            field,
            fieldType,
            operator: c.operator,
            value:
              fieldType === 'number' && c.value !== undefined && c.value !== ''
                ? Number(c.value)
                : c.value,
            ...(c.description ? { description: String(c.description) } : {}),
          };
        }),
      };
    }) as Branch['conditionGroups'];
    const thenActions = (b.thenActions ?? []).map((a) => String(a).trim()).filter(Boolean);
    if (thenActions.length === 0)
      throw new BadRequestException(`${name}: add at least one THEN action`);
    return {
      id: String(b.id ?? `b${bi + 1}`),
      name,
      priority,
      groupLogicOperator: b.groupLogicOperator === 'OR' ? 'OR' : 'AND',
      conditionGroups,
      thenActions,
      elseActions: (b.elseActions ?? []).map((a) => String(a).trim()).filter(Boolean),
    };
  });
}

function patternOf(p: WorkflowErrorPolicy): RegExp | null {
  try {
    return new RegExp(p.errorPattern, 'i');
  } catch {
    return null;
  }
}

/** Step-level difference between two snapshots. Removing a step breaks running instances. */
/** JSON with object keys sorted, so a snapshot read back from jsonb compares equal to itself. */
const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, (x as Record<string, unknown>)[k]]),
        )
      : x,
  ) ?? 'null';

export function diffSnapshots(
  prev: DefinitionSnapshot | null,
  next: DefinitionSnapshot,
): ChangelogEntry[] {
  const out: ChangelogEntry[] = [];
  const before = new Map((prev?.steps ?? []).map((s) => [String(s.id), s]));
  const after = new Map((next.steps ?? []).map((s) => [String(s.id), s]));
  for (const [id, s] of after) {
    const old = before.get(id);
    if (!old)
      out.push({
        type: 'added',
        component: `Step ${s.name}`,
        description: `Added step ${s.name}`,
        impact: 'non-breaking',
      });
    else if (stable(old) !== stable(s)) {
      out.push({
        type: 'modified',
        component: `Step ${s.name}`,
        description: `Changed step ${old.name === s.name ? s.name : `${old.name} → ${s.name}`}`,
        impact: 'non-breaking',
      });
    }
  }
  for (const [id, s] of before) {
    if (!after.has(id))
      out.push({
        type: 'removed',
        component: `Step ${s.name}`,
        description: `Removed step ${s.name}`,
        impact: 'breaking',
      });
  }
  if (stable(prev?.triggers ?? null) !== stable(next.triggers ?? null)) {
    out.push({
      type: 'modified',
      component: 'Triggers',
      description: 'Changed what starts the workflow',
      impact: 'breaking',
    });
  }
  if (prev && (prev.name !== next.name || prev.description !== next.description)) {
    out.push({
      type: 'modified',
      component: 'Details',
      description: 'Changed name or description',
      impact: 'non-breaking',
    });
  }
  if (prev && (prev.type ?? null) !== (next.type ?? null)) {
    out.push({
      type: 'modified',
      component: 'Type',
      description: `Changed type ${prev.type ?? '-'} → ${next.type ?? '-'}`,
      impact: 'non-breaking',
    });
  }
  if (prev && stable(prev.metadata ?? null) !== stable(next.metadata ?? null)) {
    out.push({
      type: 'modified',
      component: 'Settings',
      description: 'Changed workflow settings',
      impact: 'non-breaking',
    });
  }
  const order = (x: DefinitionSnapshot | null) =>
    (x?.steps ?? []).map((st) => String(st.id)).filter((id) => before.has(id) && after.has(id));
  if (prev && JSON.stringify(order(prev)) !== JSON.stringify(order(next))) {
    out.push({
      type: 'modified',
      component: 'Steps',
      description: 'Changed the order of the steps',
      impact: 'breaking',
    });
  }
  // Anything else saved in the snapshot that changed still counts as a change.
  if (prev && !out.length && stable(prev) !== stable(next)) {
    out.push({
      type: 'modified',
      component: 'Definition',
      description: 'Changed the workflow definition',
      impact: 'non-breaking',
    });
  }
  return out;
}

/** Metadata without the designer's held-back step edits (metadata.draftSteps). */
const withoutDraft = (metadata: Record<string, any> | null | undefined) => {
  if (!metadata) return metadata ?? null;
  const { draftSteps: _held, ...rest } = metadata;
  return rest;
};

/**
 * The definition as a version: an active workflow's designer edits are saved apart in
 * metadata.draftSteps, so those (when present) are the steps the new version publishes.
 */
const snapshotOf = (d: WorkflowDefinition): DefinitionSnapshot => ({
  name: d.name,
  description: d.description ?? null,
  type: d.type,
  triggers: (d.triggers as unknown[]) ?? null,
  steps: ((d.metadata?.draftSteps ?? d.steps) as unknown as DefinitionSnapshot['steps']) ?? null,
  metadata: withoutDraft(d.metadata),
});

/**
 * Workflow logic: IF/THEN/ELSE branch rules with sample-data test scenarios,
 * error-recovery policies applied to failed executions, and versions of
 * workflow definitions with deploy and rollback.
 */
@Injectable()
export class WorkflowLogicService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private get rules() {
    return this.ds.getRepository(WorkflowBranchRule);
  }
  private get scenarios() {
    return this.ds.getRepository(WorkflowTestScenario);
  }
  private get policies() {
    return this.ds.getRepository(WorkflowErrorPolicy);
  }
  private get versions() {
    return this.ds.getRepository(WorkflowDefinitionVersion);
  }

  // ------------------------------------------------------------ branch rules

  listRules() {
    return this.rules.find({ order: { updatedAt: 'DESC' } });
  }

  async getRule(id: string) {
    const r = await this.rules.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Branch rule not found');
    return r;
  }

  async createRule(dto: BranchRuleDto) {
    if (await this.rules.findOne({ where: { name: dto.name.trim() } })) {
      throw new BadRequestException(`A rule called ${dto.name.trim()} already exists`);
    }
    return this.rules.save(
      this.rules.create({
        name: dto.name.trim(),
        description: dto.description ?? null,
        branches: validateBranches(dto.branches as unknown as Branch[]),
        defaultAction: dto.defaultAction?.trim() || null,
        status: 'draft',
        createdBy: actor(),
        updatedBy: actor(),
      }),
    );
  }

  async updateRule(id: string, dto: UpdateBranchRuleDto) {
    const r = await this.getRule(id);
    if (dto.name !== undefined && dto.name.trim() !== r.name) {
      if (await this.rules.findOne({ where: { name: dto.name.trim() } })) {
        throw new BadRequestException(`A rule called ${dto.name.trim()} already exists`);
      }
      r.name = dto.name.trim();
    }
    if (dto.description !== undefined) r.description = dto.description;
    if (dto.defaultAction !== undefined) r.defaultAction = dto.defaultAction?.trim() || null;
    if (dto.branches !== undefined)
      r.branches = validateBranches(dto.branches as unknown as Branch[]);
    if (dto.status !== undefined && dto.status !== r.status) {
      if (dto.status === 'active') {
        // A rule goes live only when every scenario written for it passes.
        const own = await this.scenarios.find({ where: { ruleId: r.id } });
        const results = own.map((s) => this.judge(r, s));
        const bad = own.filter((_, i) => results[i].status === 'failed');
        if (bad.length) {
          throw new BadRequestException(
            `Fix the failing test scenario(s) first: ${bad.map((s) => s.name).join(', ')}`,
          );
        }
      }
      r.status = dto.status;
    }
    r.updatedBy = actor();
    return this.rules.save(r);
  }

  async deleteRule(id: string) {
    const r = await this.getRule(id);
    if (r.status === 'active')
      throw new BadRequestException('Deactivate the rule before deleting it');
    await this.rules.delete({ id: r.id });
    return { success: true };
  }

  /** Run sample data through a rule without saving anything. */
  async testRule(id: string, data: Record<string, unknown>) {
    return evaluateBranches(await this.getRule(id), data);
  }

  // ---------------------------------------------------------- test scenarios

  listScenarios(ruleId?: string) {
    return this.scenarios.find({ where: ruleId ? { ruleId } : {}, order: { createdAt: 'ASC' } });
  }

  private async scenario(id: string) {
    const s = await this.scenarios.findOne({ where: { id } });
    if (!s) throw new NotFoundException('Test scenario not found');
    return s;
  }

  private async checkExpected(ruleId: string, expected: string) {
    const rule = await this.getRule(ruleId);
    const names = ['default', ...rule.branches.map((b) => b.name.toLowerCase())];
    if (!names.includes(expected.trim().toLowerCase())) {
      throw new BadRequestException(
        `Expected outcome must be one of: ${['default', ...rule.branches.map((b) => b.name)].join(', ')}`,
      );
    }
    return rule;
  }

  async createScenario(dto: TestScenarioDto) {
    await this.checkExpected(dto.ruleId, dto.expectedBranch);
    return this.scenarios.save(
      this.scenarios.create({
        ruleId: dto.ruleId,
        name: dto.name.trim(),
        description: dto.description ?? null,
        mockData: dto.mockData ?? {},
        expectedBranch: dto.expectedBranch.trim(),
        lastStatus: 'idle',
      }),
    );
  }

  async updateScenario(id: string, dto: UpdateTestScenarioDto) {
    const s = await this.scenario(id);
    if (dto.expectedBranch !== undefined) {
      await this.checkExpected(s.ruleId, dto.expectedBranch);
      s.expectedBranch = dto.expectedBranch.trim();
    }
    if (dto.name !== undefined) s.name = dto.name.trim();
    if (dto.description !== undefined) s.description = dto.description;
    if (dto.mockData !== undefined) s.mockData = dto.mockData;
    s.lastStatus = 'idle';
    return this.scenarios.save(s);
  }

  async deleteScenario(id: string) {
    await this.scenarios.delete({ id: (await this.scenario(id)).id });
    return { success: true };
  }

  /** success: took the expected branch; warning: did, but read fields the data lacks; failed: other branch. */
  private judge(rule: WorkflowBranchRule, s: WorkflowTestScenario) {
    const started = Date.now();
    const ev = evaluateBranches(rule, s.mockData);
    const ok = ev.outcome.toLowerCase() === s.expectedBranch.toLowerCase();
    const status = !ok ? 'failed' : ev.missingFields.length ? 'warning' : 'success';
    return {
      status,
      result: {
        ...ev,
        expected: s.expectedBranch,
        durationMs: Date.now() - started,
        errors: ok ? [] : [`Expected ${s.expectedBranch}, took ${ev.outcome}`],
        warnings: ev.missingFields.map((f) => `Field ${f} is not in the sample data`),
      },
    };
  }

  async runScenario(id: string) {
    const s = await this.scenario(id);
    const { status, result } = this.judge(await this.getRule(s.ruleId), s);
    s.lastStatus = status;
    s.lastRunAt = new Date();
    s.lastResult = result;
    return this.scenarios.save(s);
  }

  async runAll(ruleId?: string) {
    const list = await this.listScenarios(ruleId);
    const rules = new Map(
      (await this.rules.find({ where: { id: In([...new Set(list.map((s) => s.ruleId))]) } })).map(
        (r) => [r.id, r],
      ),
    );
    const now = new Date();
    for (const s of list) {
      const rule = rules.get(s.ruleId);
      if (!rule) continue;
      const { status, result } = this.judge(rule, s);
      Object.assign(s, { lastStatus: status, lastRunAt: now, lastResult: result });
    }
    await this.scenarios.save(list);
    return {
      total: list.length,
      passed: list.filter((s) => s.lastStatus === 'success').length,
      warnings: list.filter((s) => s.lastStatus === 'warning').length,
      failed: list.filter((s) => s.lastStatus === 'failed').length,
      scenarios: list,
    };
  }

  // ----------------------------------------------------------- error policies

  listPolicies() {
    return this.policies.find({ order: { name: 'ASC' } });
  }

  private async policy(id: string) {
    const p = await this.policies.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Error policy not found');
    return p;
  }

  private checkPolicy(p: Partial<WorkflowErrorPolicy>) {
    if (p.errorPattern !== undefined) {
      try {
        new RegExp(p.errorPattern, 'i');
      } catch {
        throw new BadRequestException('Error pattern is not a valid regular expression');
      }
    }
    if (p.recoveryActions?.includes('fallback') && !p.fallbackWorkflow) {
      throw new BadRequestException('Name the fallback workflow for a fallback recovery');
    }
  }

  async createPolicy(dto: ErrorPolicyDto) {
    if (await this.policies.findOne({ where: { name: dto.name.trim() } })) {
      throw new BadRequestException(`A policy called ${dto.name.trim()} already exists`);
    }
    const p = this.policies.create({ ...dto, name: dto.name.trim() });
    this.checkPolicy(p);
    return this.policies.save(p);
  }

  async updatePolicy(id: string, dto: UpdateErrorPolicyDto) {
    const p = this.policies.merge(await this.policy(id), dto);
    this.checkPolicy(p);
    return this.policies.save(p);
  }

  async deletePolicy(id: string) {
    await this.policies.delete({ id: (await this.policy(id)).id });
    return { success: true };
  }

  /** First enabled policy whose pattern matches the error. */
  private match(policies: WorkflowErrorPolicy[], message: string | null) {
    return policies.find((p) => p.enabled && (patternOf(p)?.test(message ?? '') ?? false)) ?? null;
  }

  /** Failed executions with the policy that covers each, plus ones resolved by hand. */
  async failures() {
    const [rows, policies] = await Promise.all([
      this.ds.getRepository(WorkflowInstance).find({
        // Failed ones, plus others only once they carry retry/resolution history: healthy
        // running work must not fill the window before the limit applies.
        where: [
          { status: InstanceStatus.FAILED },
          {
            status: In([InstanceStatus.CANCELLED, InstanceStatus.PENDING, InstanceStatus.RUNNING]),
            errorDetails: Raw(
              (c) =>
                `(${c} ->> 'resolved' = 'true' OR COALESCE(NULLIF(${c} ->> 'retryCount', ''), '0') NOT IN ('0', 'false'))`,
            ),
          },
        ],
        relations: ['definition'],
        order: { updatedAt: 'DESC' },
        take: 200,
      }),
      this.listPolicies(),
    ]);
    return rows
      .filter(
        (i) =>
          i.status === InstanceStatus.FAILED ||
          i.errorDetails?.resolved ||
          i.errorDetails?.retryCount,
      )
      .map((i) => {
        const p = this.match(policies, i.errorMessage ?? i.errorDetails?.lastError ?? null);
        const retryCount = Number(i.errorDetails?.retryCount ?? 0);
        return {
          id: i.id,
          instanceNumber: i.instanceNumber,
          workflowName: i.definition?.name ?? i.sourceType ?? '',
          stepName: i.currentStepName ?? '',
          status: i.status,
          errorMessage: i.errorMessage ?? i.errorDetails?.lastError ?? '',
          failedAt: i.updatedAt,
          retryCount,
          resolved: Boolean(i.errorDetails?.resolved),
          resolution: i.errorDetails?.resolution ?? null,
          policyId: p?.id ?? null,
          policyName: p?.name ?? null,
          severity: p?.severity ?? 'medium',
          canRetry:
            i.status === InstanceStatus.FAILED &&
            !!p?.recoveryActions.includes('retry') &&
            retryCount < p.maxRetries,
        };
      });
  }

  private async failed(id: string) {
    const i = await this.ds.getRepository(WorkflowInstance).findOne({ where: { id } });
    if (!i) throw new NotFoundException('Workflow execution not found');
    if (i.status !== InstanceStatus.FAILED)
      throw new BadRequestException(`Execution ${i.instanceNumber} is ${i.status}, not failed`);
    return i;
  }

  private history(
    i: WorkflowInstance,
    eventType: HistoryEventType,
    message: string,
    severity = HistorySeverity.INFO,
  ) {
    return this.ds.getRepository(WorkflowHistory).save(
      this.ds.getRepository(WorkflowHistory).create({
        instanceId: i.id,
        eventType,
        severity,
        message,
        eventData: { by: actor(), retryCount: i.errorDetails?.retryCount ?? 0 },
      }),
    );
  }

  /**
   * Retry a failed execution, as its matching policy allows. Workflow
   * executions are driven step by step through the instance API (start /
   * complete / fail); nothing polls pending rows. So a retry resumes the
   * execution at the step that failed (running, not completed), where its
   * driver picks it up again, no earlier than the policy's retry delay
   * (errorDetails.retryAfter). A further failure keeps the retry count, so the
   * policy's limit holds.
   */
  async retry(id: string) {
    const policies = await this.listPolicies();
    return this.ds.transaction(async (m) => {
      const i = await m
        .getRepository(WorkflowInstance)
        .findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!i) throw new NotFoundException('Workflow execution not found');
      if (i.status !== InstanceStatus.FAILED)
        throw new BadRequestException(`Execution ${i.instanceNumber} is ${i.status}, not failed`);
      const p = this.match(policies, i.errorMessage);
      if (!p)
        throw new BadRequestException(
          'No enabled error policy covers this error; add one or resolve it by hand',
        );
      if (!p.recoveryActions.includes('retry'))
        throw new BadRequestException(`Policy ${p.name} does not allow retries`);
      const retryCount = Number(i.errorDetails?.retryCount ?? 0);
      if (retryCount >= p.maxRetries) {
        throw new BadRequestException(
          `Already retried ${retryCount} of ${p.maxRetries} times; resolve it by hand`,
        );
      }
      const attempt = retryCount + 1;
      const now = new Date();
      i.errorDetails = {
        ...(i.errorDetails ?? {}),
        retryCount: attempt,
        lastError: i.errorMessage,
        lastRetryAt: now.toISOString(),
        retryAfter: new Date(
          now.getTime() + Math.max(0, Number(p.retryDelayMs ?? 0)),
        ).toISOString(),
        retriedBy: actor(),
        policyId: p.id,
      };
      i.errorMessage = null as unknown as string;
      i.status = InstanceStatus.RUNNING;
      i.completedAt = null as unknown as Date;
      i.startedAt = i.startedAt ?? now;
      const saved = await m.getRepository(WorkflowInstance).save(i);
      await m.getRepository(WorkflowHistory).save(
        m.getRepository(WorkflowHistory).create({
          instanceId: i.id,
          eventType: HistoryEventType.STEP_RETRIED,
          severity: HistorySeverity.INFO,
          message: `Retry ${attempt} of ${p.maxRetries} under policy ${p.name}: resumed at ${i.currentStepName ?? 'the failed step'}`,
          eventData: { by: actor(), retryCount: attempt, retryAfter: i.errorDetails.retryAfter },
        }),
      );
      return saved;
    });
  }

  /** Close a failed execution by hand with what was done about it. */
  async resolve(id: string, resolution: string) {
    const i = await this.failed(id);
    i.errorDetails = {
      ...(i.errorDetails ?? {}),
      resolved: true,
      resolution,
      resolvedBy: actor(),
      resolvedAt: new Date().toISOString(),
    };
    i.status = InstanceStatus.CANCELLED;
    i.completedAt = new Date();
    const saved = await this.ds.getRepository(WorkflowInstance).save(i);
    await this.history(
      i,
      HistoryEventType.INSTANCE_CANCELLED,
      `Resolved by hand: ${resolution}`,
      HistorySeverity.WARNING,
    );
    return saved;
  }

  // ----------------------------------------------------------------- versions

  private async definition(id: string) {
    const d = await this.ds.getRepository(WorkflowDefinition).findOne({ where: { id } });
    if (!d) throw new NotFoundException('Workflow definition not found');
    return d;
  }

  async listVersions(definitionId?: string) {
    return this.versions.find({
      where: definitionId ? { definitionId } : {},
      relations: ['definition'],
      order: { definitionId: 'ASC', version: 'DESC' },
    });
  }

  /** Save the definition as it is now as the next draft version. */
  async createVersion(definitionId: string, changeDescription: string) {
    const d = await this.definition(definitionId);
    const all = await this.versions.find({ where: { definitionId }, order: { version: 'DESC' } });
    if (all.some((v) => v.status === 'draft')) {
      throw new BadRequestException(
        `v${all.find((v) => v.status === 'draft')!.version} is still a draft; deploy it first`,
      );
    }
    const snapshot = snapshotOf(d);
    const live = all.find((v) => v.status === 'deployed') ?? all[0] ?? null;
    const changelog = diffSnapshots(live?.snapshot ?? null, snapshot);
    if (live && changelog.length === 0)
      throw new BadRequestException(`Nothing changed since v${live.version}`);
    return this.versions.save(
      this.versions.create({
        definitionId,
        version: Math.max(d.version ?? 0, all[0]?.version ?? 0) + 1,
        status: 'draft',
        snapshot,
        changeDescription,
        changelog,
        createdBy: actor(),
      }),
    );
  }

  private async version(id: string) {
    const v = await this.versions.findOne({ where: { id } });
    if (!v) throw new NotFoundException('Workflow version not found');
    return v;
  }

  /** Put a version live: its snapshot becomes the definition. */
  private async putLive(
    v: WorkflowDefinitionVersion,
    previousBecomes: 'superseded' | 'rolled_back',
  ) {
    return this.ds.transaction(async (m) => {
      const repo = m.getRepository(WorkflowDefinitionVersion);
      const d = await m
        .getRepository(WorkflowDefinition)
        .findOne({ where: { id: v.definitionId }, lock: { mode: 'pessimistic_write' } });
      if (!d) throw new NotFoundException('Workflow definition not found');
      const live = await repo.findOne({
        where: { definitionId: v.definitionId, status: 'deployed' },
      });
      if (live && live.id !== v.id) {
        live.status = previousBecomes;
        await repo.save(live);
      }
      // Held-back designer edits are published by this version, so they are cleared; edits
      // that differ from what goes live (e.g. on a rollback) stay held back.
      const pending = d.metadata?.draftSteps;
      const keep = pending !== undefined && stable(pending) !== stable(v.snapshot.steps);
      const metadata = withoutDraft(v.snapshot.metadata);
      Object.assign(d, {
        name: v.snapshot.name,
        description: v.snapshot.description,
        triggers: v.snapshot.triggers,
        steps: v.snapshot.steps,
        metadata: keep ? { ...(metadata ?? {}), draftSteps: pending } : metadata,
        ...(v.snapshot.type ? { type: v.snapshot.type } : {}),
        version: v.version,
        status: WorkflowStatus.ACTIVE,
        updatedBy: actor(),
      });
      await m.getRepository(WorkflowDefinition).save(d);
      v.status = 'deployed';
      v.deployedAt = new Date();
      v.deployedBy = actor();
      return repo.save(v);
    });
  }

  async deploy(id: string) {
    const v = await this.version(id);
    if (v.status !== 'draft')
      throw new BadRequestException(`v${v.version} is ${v.status}; only a draft can be deployed`);
    return this.putLive(v, 'superseded');
  }

  /** Go back to an earlier version; the one live now is marked rolled back. */
  async rollback(id: string) {
    const v = await this.version(id);
    if (v.status !== 'superseded' && v.status !== 'rolled_back') {
      throw new BadRequestException(
        `v${v.version} is ${v.status}; roll back to a version that was deployed before`,
      );
    }
    const running = await this.ds.getRepository(WorkflowInstance).count({
      where: { definitionId: v.definitionId, status: InstanceStatus.RUNNING },
    });
    if (running)
      throw new BadRequestException(
        `${running} execution(s) of this workflow are running; wait for them to finish`,
      );
    return this.putLive(v, 'rolled_back');
  }
}
