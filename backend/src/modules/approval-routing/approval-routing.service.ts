import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleInit,
  Type,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Cron } from '@nestjs/schedule';
import { DataSource, EntityManager, In } from 'typeorm';
import { hasPermission } from '../../common/access';
import { ChangedIds, noteRecordChange } from '../../common/approvals/approval-watch';
import { selfApprovalAllowed } from '../../common/approvals/segregation-of-duties';
import { RunOncePerSchedule } from '../../common/jobs/run-once-per-schedule';
import { companyCurrency } from '../../common/tenancy/company-currency';
import { TenantContext, runAsCompany } from '../../common/tenancy/tenant-context';
import { AuthService } from '../auth/auth.service';
import { User, UserStatus } from '../it-admin/entities/user.entity';
import { ApprovalStep } from '../workflow/entities/approval-step.entity';
import { WorkflowApproval } from '../workflow/entities/workflow-approval.entity';
import { ApprovalEventPayload, WorkflowEventType } from '../workflow/events/event-types';
import {
  ApprovalCaller,
  USER_ID,
  callerIds,
  holdersOf,
} from '../workflow/services/approval-access';
import {
  ApprovalRecord,
  approvalTypeKey,
  approvalTypeLabel,
  canView,
} from '../workflow/services/approval-record';
import { ApprovalRecords, NextLevel } from '../workflow/services/approval-records';
import { ApprovalService } from '../workflow/services/approval.service';
import { EventBusService } from '../workflow/services/event-bus.service';
import {
  ApprovalRoute,
  assertCanBe,
  belongs,
  company,
  decisionFor,
  isPerson,
  outcomeOf,
  recordId,
  routeModule,
  routePermission,
  statusText,
} from './approval-route';
import { APPROVAL_ROUTES } from './approval-routes';

const OPEN = ['pending', 'in_review'];
/** Requests opened for one kind of record at a time; the next sweep takes the rest. */
const BATCH = 500;

interface WaitingRow {
  id: string;
  number: string | null;
  subject: string | null;
  amount: string | null;
  currency: string | null;
  priority: string | null;
  project: string | null;
  requester: string | null;
  requesterName: string | null;
  requesterId: string | null;
}

/**
 * Keeps the workflow inbox and the business records in step. A record that
 * reaches a waiting status (see routes/) gets a request there, addressed to
 * everyone who may decide on it; a decision in the inbox is carried out by the
 * record's own module; and a decision on the record's own screen closes the
 * request. Requests follow the records' state, not the code paths that change
 * it, so an import, a job or a new screen is covered too.
 */
@Injectable()
export class ApprovalRoutingService implements OnModuleInit, ApprovalRecords {
  private readonly logger = new Logger(ApprovalRoutingService.name);
  private readonly byTable = new Map<string, ApprovalRoute[]>();

  constructor(
    private readonly dataSource: DataSource,
    private readonly moduleRef: ModuleRef,
    private readonly approvals: ApprovalService,
    private readonly events: EventBusService,
    private readonly auth: AuthService,
  ) {
    for (const route of APPROVAL_ROUTES) {
      this.byTable.set(route.table, [...(this.byTable.get(route.table) ?? []), route]);
    }
  }

  onModuleInit(): void {
    this.approvals.connectRecords(this);
  }

  // --- From the records to the inbox -----------------------------------------

  /** The rows a request has written. A failure here never fails that request; the sweep repeats it. */
  async syncChanges(changes: Map<string, ChangedIds>): Promise<void> {
    const ctx = TenantContext.current();
    for (const [table, changed] of changes) {
      for (const route of this.byTable.get(table) ?? []) {
        try {
          const ids = changed === 'all' ? undefined : await this.recordIds(route, [...changed]);
          const companies = ctx?.companyId
            ? [ctx.companyId]
            : ids
              ? await this.companiesOf(route, ids)
              : [];
          for (const companyId of companies) {
            const opened = await TenantContext.run(
              { ...ctx, companyId, isSystemAdmin: false },
              () => this.sync(route, companyId, ids),
            );
            void this.notify(route, opened);
          }
        } catch (e) {
          this.logger.error(`Requests for ${route.type} not updated: ${(e as Error).message}`);
        }
      }
    }
  }

  /** Records written outside a request (jobs, imports, other servers) and those from before this module. */
  @Cron('*/5 * * * *')
  @RunOncePerSchedule('approvals.routeWaitingRecords')
  async sweep(): Promise<number> {
    const companies: Array<{ id: string }> = await this.dataSource.query(
      `SELECT id FROM core_companies WHERE "isActive"`,
    );
    let opened = 0;
    for (const { id } of companies) {
      const tell = await this.tellsApprovers(id);
      for (const route of APPROVAL_ROUTES) {
        try {
          opened += await runAsCompany(id, 'approval-routing', async () => {
            const requests = await this.sync(route, id);
            if (tell) {
              await this.notify(route, requests);
            }
            return requests.length;
          });
        } catch (e) {
          this.logger.error(`Sweep of ${route.type} failed: ${(e as Error).message}`);
        }
      }
    }
    if (opened) {
      this.logger.log(`Opened ${opened} approval request(s)`);
    }
    return opened;
  }

  /** Opens and closes the requests of one kind of record in one company; returns the new ones. */
  async sync(route: ApprovalRoute, companyId: string, ids?: string[]): Promise<WorkflowApproval[]> {
    if (ids && !route.textId) {
      ids = ids.filter((id) => USER_ID.test(id));
    }
    if (ids && !ids.length) {
      return [];
    }
    return this.dataSource.transaction(async (tx) => {
      // Two servers must not open the same request twice.
      await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `approval-routing:${companyId}:${route.type}`,
      ]);
      await this.close(tx, route, companyId, ids);
      return this.open(tx, route, companyId, ids);
    });
  }

  private async open(
    tx: EntityManager,
    route: ApprovalRoute,
    companyId: string,
    ids?: string[],
  ): Promise<WorkflowApproval[]> {
    const rows = await this.waitingRows(tx, route, companyId, {
      sql: `${ids ? `${recordId(route)} = ANY($4${route.textId ? '::text[]' : '::uuid[]'}) AND` : ''}
        NOT EXISTS (
          SELECT 1 FROM workflow_approvals a
          WHERE a."companyId" = $1 AND a."recordType" = $3
            AND a."recordId" = ${recordId(route)}::text AND a.status IN ('pending', 'in_review'))`,
      params: [route.type, ...(ids ? [ids] : [])],
    });
    if (!rows.length) {
      return [];
    }
    const asked = await this.askedByHand(tx, route, companyId, rows);
    const repo = tx.getRepository(WorkflowApproval);
    const module = routeModule(route);
    const confidential = module === 'HR_CONFIDENTIAL';
    const currency = companyCurrency(companyId);
    const saved = await repo.save(
      rows
        .filter((r) => !asked.has(r.id))
        .map((r) =>
          repo.create({
            companyId,
            projectId: r.project ?? '',
            approvalType: route.type,
            referenceId: r.number || r.id,
            recordType: route.type,
            recordId: r.id,
            workflowType: 'sequential',
            status: 'pending',
            currentStep: 1,
            createdBy: r.requesterId ?? (isPerson(r.requester) ? r.requester! : undefined),
            description: r.subject || `${approvalTypeLabel(route.type)} ${r.number ?? ''}`.trim(),
            metadata: {
              module: module.toLowerCase().split('_')[0],
              ...(r.number ? { documentNumber: r.number } : {}),
              ...(r.requesterName ? { requestedByName: r.requesterName } : {}),
              ...(r.priority ? { priority: r.priority } : {}),
              // The list shows these to every administrator, pay only to who may see it.
              ...(Number(r.amount) && !confidential
                ? { amount: Number(r.amount), currency: r.currency ?? currency }
                : {}),
            },
          }),
        ),
    );
    const steps = tx.getRepository(ApprovalStep);
    await steps.save(
      saved.map((a) =>
        steps.create({
          companyId,
          approvalId: a.id,
          stepNumber: 1,
          status: 'pending',
          approverId: holdersOf(routePermission(route)),
        }),
      ),
    );
    return saved;
  }

  /** Records somebody already raised an approval for by hand: that approval now decides on them. */
  private async askedByHand(
    tx: EntityManager,
    route: ApprovalRoute,
    companyId: string,
    rows: WaitingRow[],
  ): Promise<Set<string>> {
    const byReference = new Map(
      rows.flatMap((r) => [r.id, r.number].filter(Boolean).map((ref) => [ref as string, r.id])),
    );
    const repo = tx.getRepository(WorkflowApproval);
    const open = await repo
      .createQueryBuilder('a')
      .where('a.companyId = :companyId', { companyId })
      .andWhere('a.recordId IS NULL')
      .andWhere('a.status IN (:...open)', { open: OPEN })
      .andWhere("REPLACE(LOWER(a.approvalType), '_', '-') IN (:...types)", {
        types: [route.type, ...(route.aliases ?? [])],
      })
      .andWhere('a.referenceId IN (:...refs)', { refs: [...byReference.keys()] })
      .getMany();
    for (const a of open) {
      a.recordType = route.type;
      a.recordId = byReference.get(a.referenceId)!;
    }
    await repo.save(open);
    return new Set(open.map((a) => a.recordId!));
  }

  /** Closes the requests whose record was decided, changed or removed elsewhere. */
  private async close(
    tx: EntityManager,
    route: ApprovalRoute,
    companyId: string,
    ids?: string[],
  ): Promise<void> {
    const repo = tx.getRepository(WorkflowApproval);
    const open = await repo.find({
      where: {
        companyId,
        recordType: route.type,
        recordId: ids ? In(ids) : undefined,
        status: In(OPEN),
      },
      relations: ['steps'],
    });
    if (!open.length) {
      return;
    }
    const states: Array<{ id: string; status: string; waits: boolean }> = await tx.query(
      `SELECT ${recordId(route)}::text AS id, ${statusText(route)} AS status,
              COALESCE(${belongs(route)} AND ${statusText(route)} = ANY($2), FALSE) AS waits
       FROM "${route.table}" r
       WHERE ${company(route)}::text = $1
         AND ${recordId(route)} = ANY($3${route.textId ? '::text[]' : '::uuid[]'})`,
      [companyId, route.waiting, [...new Set(open.map((a) => a.recordId))]],
    );
    const byId = new Map(states.map((s) => [s.id, s]));
    const ctx = TenantContext.current();
    const actor = ctx?.userId && USER_ID.test(ctx.userId) ? ctx.userId : undefined;
    const now = new Date();
    for (const approval of open) {
      const state = byId.get(approval.recordId!);
      if (state?.waits) {
        continue;
      }
      const outcome = outcomeOf(route, state?.status ?? null);
      approval.status = outcome;
      approval.completedAt = now;
      for (const step of approval.steps.filter((s) => s.status === 'pending')) {
        if (step.stepNumber === approval.currentStep && outcome !== 'cancelled' && actor) {
          step.metadata = { ...(step.metadata ?? {}), routedTo: step.approverId };
          step.approverId = actor;
          step.status = outcome;
          step.decidedAt = now;
          step.comments = 'Decided on the record itself';
        } else {
          step.status = 'skipped';
        }
      }
      await tx.getRepository(ApprovalStep).save(approval.steps);
      await repo.save(approval);
    }
  }

  /**
   * Writes are noted by primary key; a few kinds of records are known by another
   * column, and app_documents calls its key `pk`.
   */
  private async recordIds(route: ApprovalRoute, ids: string[]): Promise<string[]> {
    if (!route.id) {
      return ids;
    }
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `SELECT ${recordId(route)}::text AS id FROM "${route.table}" r
       WHERE COALESCE(to_jsonb(r)->>'id', to_jsonb(r)->>'pk') = ANY($1)
          OR ${recordId(route)}::text = ANY($1)`,
      [ids],
    );
    return rows.map((r) => r.id);
  }

  /**
   * Whether requests were kept for this company before. In the first hour the
   * sweep opens those of everything that was already waiting, and telling
   * people about each of them would bury them in messages.
   */
  private async tellsApprovers(companyId: string): Promise<boolean> {
    const [row] = await this.dataSource.query(
      `SELECT EXISTS (
         SELECT 1 FROM workflow_approvals
         WHERE "companyId" = $1 AND "recordType" IS NOT NULL
           AND "createdAt" < NOW() - INTERVAL '1 hour') AS tells`,
      [companyId],
    );
    return row.tells;
  }

  /** Whose records these are; a deleted one is known only by its request. */
  private async companiesOf(route: ApprovalRoute, ids: string[]): Promise<string[]> {
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `SELECT ${company(route)}::text AS id FROM "${route.table}" r
       WHERE ${recordId(route)}::text = ANY($1) AND ${company(route)} IS NOT NULL
       UNION
       SELECT a."companyId" FROM workflow_approvals a
       WHERE a."recordType" = $2 AND a."recordId" = ANY($1) AND a."companyId" IS NOT NULL`,
      [ids, route.type],
    );
    return rows.map((r) => r.id);
  }

  /** Waiting records of a company. The filter's parameters start at $3. */
  private waitingRows(
    db: EntityManager | DataSource,
    route: ApprovalRoute,
    companyId: string,
    filter: { sql: string; params: unknown[] },
  ): Promise<WaitingRow[]> {
    const text = (sql?: string) => (sql ? `NULLIF(TRIM((${sql})::text), '')` : 'NULL::text');
    return db.query(
      `SELECT w.*, u.id::text AS "requesterId",
              COALESCE(w."ownName", NULLIF(TRIM(u."fullName"), '')) AS "requesterName"
       FROM (
         SELECT ${recordId(route)}::text AS id, ${text(route.number)} AS number,
                ${text(route.subject)} AS subject, ${text(route.amount)} AS amount,
                ${text(route.currency)} AS currency, LOWER(${text(route.priority)}) AS priority,
                ${text(route.project)} AS project, ${text(route.requester)} AS requester,
                ${text(route.requesterName)} AS "ownName"
         FROM "${route.table}" r
         WHERE ${company(route)}::text = $1 AND ${statusText(route)} = ANY($2)
           AND ${belongs(route)} AND ${filter.sql}
         LIMIT ${BATCH}
       ) w
       LEFT JOIN LATERAL (
         SELECT i.id, i."fullName" FROM it_users i
         WHERE i."companyId" = $1 AND w.requester IN (i.id::text, i.username, i."employeeId")
         LIMIT 1
       ) u ON TRUE`,
      [companyId, route.waiting, ...filter.params],
    );
  }

  /**
   * The people who can decide, to tell them. Administrators may decide on
   * everything, so they count only when nobody else is there.
   */
  private async approversOf(
    route: ApprovalRoute,
    companyId: string,
    except: Array<string | null | undefined>,
  ): Promise<string[]> {
    const users = await this.dataSource.getRepository(User).find({
      select: ['id'],
      where: { companyId, status: UserStatus.ACTIVE },
    });
    const holders: string[] = [];
    const admins: string[] = [];
    for (const { id } of users.filter((u) => !except.includes(u.id))) {
      const identity = await this.auth.currentIdentity(id);
      if (identity?.isSystemAdmin) {
        admins.push(id);
      } else if (hasPermission(identity?.permissions, routePermission(route))) {
        holders.push(id);
      }
    }
    return holders.length ? holders : admins;
  }

  private async notify(route: ApprovalRoute, opened: WorkflowApproval[]): Promise<void> {
    try {
      for (const approval of opened) {
        await this.events.emit<ApprovalEventPayload>(WorkflowEventType.APPROVAL_REQUIRED, {
          approvalId: approval.id,
          entityType: approval.approvalType,
          entityId: approval.referenceId,
          entityNumber: approval.referenceId,
          requiredApprovers: await this.approversOf(route, approval.companyId!, [
            approval.createdBy,
          ]),
          currentLevel: 1,
          maxLevel: 1,
          userId: approval.createdBy,
        });
      }
    } catch (e) {
      this.logger.error(`Approvers of ${route.type} not notified: ${(e as Error).message}`);
    }
  }

  // --- From the inbox to the records -----------------------------------------

  async apply(
    approval: WorkflowApproval,
    outcome: 'approved' | 'rejected',
    caller: ApprovalCaller | undefined,
    comment?: string,
  ): Promise<NextLevel | null> {
    const found = await this.recordOf(approval);
    if (!found) {
      if (approval.recordId) {
        await this.syncLinked(approval);
        throw new ConflictException('This record was already decided or changed on its own screen');
      }
      return null; // about nothing the system holds, or about a record that waits for nobody
    }
    const { route, row, companyId } = found;
    const permission = routePermission(route);
    if (!caller?.isSystemAdmin && !hasPermission(caller?.permissions, permission)) {
      throw new ForbiddenException(
        `Your role may not decide on this ${approvalTypeLabel(route.type).toLowerCase()}`,
      );
    }
    if (
      !selfApprovalAllowed() &&
      [row.requesterId, row.requester].some((r) => r && callerIds(caller).includes(r))
    ) {
      throw new ForbiddenException('You cannot approve or reject your own request');
    }
    assertCanBe(route, outcome);

    const ctx = TenantContext.current();
    await TenantContext.run(
      {
        userId: caller?.id,
        username: caller?.username,
        isSystemAdmin: false,
        ...ctx,
        companyId,
      },
      async () => {
        const decision = decisionFor(
          this.dataSource,
          <T>(service: Type<T>) => this.moduleRef.get(service, { strict: false }),
          row.id,
          companyId,
          comment,
        );
        await (outcome === 'approved' ? route.approve! : route.reject!)(decision);
      },
    );
    approval.recordType = route.type;
    approval.recordId = row.id;
    noteRecordChange(route.table, row.id);
    if (outcome === 'approved' && (await this.recordOf(approval))) {
      return {
        approverId: holdersOf(permission),
        notify: await this.approversOf(route, companyId, [caller?.id, row.requesterId]),
      };
    }
    return null;
  }

  async assertMayDecide(approval: WorkflowApproval, userId: string): Promise<void> {
    const found = await this.recordOf(approval);
    if (!found) {
      return;
    }
    const identity = await this.auth.currentIdentity(userId);
    if (!hasPermission(identity?.permissions, routePermission(found.route))) {
      throw new ForbiddenException("That person's role may not decide on this record");
    }
    if (found.row.requesterId === userId && !selfApprovalAllowed()) {
      throw new ForbiddenException('The requester cannot approve their own request');
    }
  }

  async describe(
    approval: WorkflowApproval,
    caller: ApprovalCaller,
  ): Promise<{ record: ApprovalRecord | null; hidden: boolean } | null> {
    const companyId = approval.companyId ?? TenantContext.companyId();
    for (const route of companyId ? this.routesOf(approval) : []) {
      const facts = route.facts ?? [];
      const [row] = await this.dataSource.query(
        `SELECT ${recordId(route)}::text AS id, (${route.number})::text AS number,
                (${route.status ?? 'r.status'})::text AS status,
                (${route.amount ?? 'NULL'})::text AS amount,
                (${route.currency ?? 'NULL'})::text AS currency,
                (${route.project ?? 'NULL'})::text AS project
                ${facts.map(([, value], i) => `, (${value})::text AS f${i}`).join('')}
         FROM "${route.table}" r
         WHERE ${company(route)}::text = $1
           AND $2 IN (${recordId(route)}::text, (${route.number})::text)
         LIMIT 1`,
        [companyId, approval.recordId ?? approval.referenceId],
      );
      if (!row) {
        continue;
      }
      if (!canView(caller, routeModule(route))) {
        return { record: null, hidden: true };
      }
      return {
        hidden: false,
        record: {
          kind: approvalTypeLabel(route.type),
          number: row.number ?? '',
          status: row.status,
          url: route.url(row.id, row.project),
          amount: Number(row.amount) || null,
          currency: row.currency ?? companyCurrency(companyId),
          facts: facts.flatMap(([label, , kind], i) => {
            const value: string | null = row[`f${i}`];
            if (!value || (kind === 'money' && !Number(value))) {
              return [];
            }
            return [{ label, value: kind === 'money' ? Number(value) : value, kind }];
          }),
          lines: [],
        },
      };
    }
    return null;
  }

  private routesOf(approval: WorkflowApproval): ApprovalRoute[] {
    if (approval.recordType) {
      return APPROVAL_ROUTES.filter((r) => r.type === approval.recordType);
    }
    const key = approvalTypeKey(approval.approvalType);
    return APPROVAL_ROUTES.filter((r) => r.type === key || r.aliases?.includes(key));
  }

  /** The record this approval decides on, when it is waiting for that decision. */
  private async recordOf(
    approval: WorkflowApproval,
  ): Promise<{ route: ApprovalRoute; row: WaitingRow; companyId: string } | null> {
    const companyId = approval.companyId ?? TenantContext.companyId();
    const reference = approval.recordId ?? approval.referenceId;
    if (!companyId || !reference) {
      return null;
    }
    for (const route of this.routesOf(approval)) {
      const [row] = await this.waitingRows(this.dataSource, route, companyId, {
        sql: `$3 IN (${recordId(route)}::text, (${route.number})::text)`,
        params: [reference],
      });
      if (row) {
        return { route, row, companyId };
      }
    }
    return null;
  }

  private async syncLinked(approval: WorkflowApproval): Promise<void> {
    const route = APPROVAL_ROUTES.find((r) => r.type === approval.recordType);
    if (route && approval.companyId) {
      await this.sync(route, approval.companyId, [approval.recordId!]);
    }
  }
}
