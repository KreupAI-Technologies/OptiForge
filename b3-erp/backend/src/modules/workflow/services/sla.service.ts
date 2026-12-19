import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { NotificationService } from './notification.service';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { ApprovalStep } from '../entities/approval-step.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { UserRole, UserRoleStatus } from '../../it-admin/entities/user-role.entity';
import { RoleStatus } from '../../it-admin/entities/role.entity';
import { UserStatus } from '../../it-admin/entities/user.entity';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

export interface SLADefinition {
    id: string;
    workflowType: string;
    stepNumber: number;
    targetHours: number;
    warningThresholdPercent: number; // e.g., 80 = start warning at 80% of SLA
    escalationRules?: EscalationRule[];
}

export interface EscalationRule {
    triggerPercent: number; // e.g., 100 = escalate when SLA is breached
    action: 'notify' | 'escalate' | 'auto-approve';
    notifyRoles?: string[];
    escalateToRole?: string;
}

export interface SLATracking {
    approvalId: string;
    stepNumber: number;
    slaHours: number;
    startTime: Date;
    dueTime: Date;
    remainingHours: number;
    status: 'on-track' | 'warning' | 'breached';
    breachedAt?: Date;
}

/** SLA hours for a step no definition covers. */
export const DEFAULT_SLA_HOURS = 24;
const DEFAULT_WARNING_PERCENT = 80;
const HOUR_MS = 60 * 60 * 1000;

/** Built-in SLA targets per approval type and step (configuration, not state). */
export const SLA_DEFINITIONS: readonly SLADefinition[] = [
    {
        id: 'pr-dept-head',
        workflowType: 'purchase-requisition',
        stepNumber: 1,
        targetHours: 24,
        warningThresholdPercent: 80,
        escalationRules: [{ triggerPercent: 100, action: 'escalate', escalateToRole: 'PROCUREMENT_HEAD' }],
    },
    {
        id: 'leave-manager',
        workflowType: 'leave-request',
        stepNumber: 1,
        targetHours: 24,
        warningThresholdPercent: 75,
    },
    {
        id: 'project-initial',
        workflowType: 'project-approval',
        stepNumber: 1,
        targetHours: 48,
        warningThresholdPercent: 80,
        escalationRules: [{ triggerPercent: 100, action: 'notify', notifyRoles: ['PROJECT_MANAGER', 'PMO_HEAD'] }],
    },
];

export function slaDefinitionFor(approvalType: string, stepNumber: number): SLADefinition | undefined {
    return SLA_DEFINITIONS.find(d => d.workflowType === approvalType && d.stepNumber === stepNumber);
}

/** SLA hours for a step: its own `metadata.slaHours`, else the definition, else the default. */
export function slaHoursFor(approvalType: string, stepNumber: number, steps: ApprovalStep[] = []): number {
    const own = steps
        .filter(s => s.stepNumber === stepNumber)
        .map(s => Number(s.metadata?.slaHours))
        .find(h => Number.isFinite(h) && h > 0);
    return own ?? slaDefinitionFor(approvalType, stepNumber)?.targetHours ?? DEFAULT_SLA_HOURS;
}

/**
 * When a step's clock started: step 1 when the approval was raised, a later
 * step when the last approver of the step before it decided. Null while the
 * step has not been reached.
 */
export function stepStartTime(approval: WorkflowApproval, stepNumber: number): Date | null {
    if (stepNumber <= 1) {
        return approval.createdAt;
    }
    const previous = (approval.steps ?? []).filter(s => s.stepNumber === stepNumber - 1);
    if (previous.length === 0) {
        return stepStartTime(approval, stepNumber - 1);
    }
    if (previous.some(s => s.status === 'pending' || !s.decidedAt)) {
        return null;
    }
    return new Date(Math.max(...previous.map(s => new Date(s.decidedAt).getTime())));
}

/** SLA position of one step of an approval at `now`, or null if the step has not started. */
export function trackStep(approval: WorkflowApproval, stepNumber: number, now = new Date()): SLATracking | null {
    const startTime = stepStartTime(approval, stepNumber);
    if (!startTime) {
        return null;
    }
    const slaHours = slaHoursFor(approval.approvalType, stepNumber, approval.steps);
    const dueTime = new Date(startTime.getTime() + slaHours * HOUR_MS);
    const steps = (approval.steps ?? []).filter(s => s.stepNumber === stepNumber);
    const decided = steps.length > 0 && steps.every(s => s.status !== 'pending' && s.decidedAt);
    const end = decided ? new Date(Math.max(...steps.map(s => new Date(s.decidedAt).getTime()))) : now;
    const percentElapsed = ((end.getTime() - startTime.getTime()) / (slaHours * HOUR_MS)) * 100;
    const warningAt =
        slaDefinitionFor(approval.approvalType, stepNumber)?.warningThresholdPercent ?? DEFAULT_WARNING_PERCENT;

    const tracking: SLATracking = {
        approvalId: approval.id,
        stepNumber,
        slaHours,
        startTime,
        dueTime,
        remainingHours: Math.max(0, (dueTime.getTime() - end.getTime()) / HOUR_MS),
        status: percentElapsed >= 100 ? 'breached' : percentElapsed >= warningAt ? 'warning' : 'on-track',
    };
    if (tracking.status === 'breached') {
        tracking.breachedAt = dueTime;
    }
    return tracking;
}

/**
 * SLA tracking for workflow approvals, derived from workflow_approvals and
 * approval_steps: a step's clock runs from when it was reached (see
 * stepStartTime) for its SLA hours. Nothing is held in memory, so it survives
 * restarts and reads are company-scoped by the tenant query filter.
 * Escalations already sent are recorded in the step's `metadata.slaEscalations`.
 */
@Injectable()
export class SLAService {
    private readonly logger = new Logger(SLAService.name);

    constructor(
        @InjectRepository(WorkflowApproval)
        private readonly approvalRepository: Repository<WorkflowApproval>,
        @InjectRepository(ApprovalStep)
        private readonly stepRepository: Repository<ApprovalStep>,
        private readonly notificationService: NotificationService,
        private readonly dataSource?: DataSource,
    ) { }

    /**
     * Active users of the company who hold one of these RBAC roles (it_roles
     * code or name, case-insensitive; active, unrevoked, in-date membership).
     */
    async usersInRoles(roles: string[], companyId: string | null, now = new Date()): Promise<string[]> {
        const wanted = [...new Set(roles.map(r => r.trim().toUpperCase()).filter(Boolean))];
        if (!wanted.length || !this.dataSource || !companyId) return [];
        const rows = await this.dataSource
            .getRepository(UserRole)
            .createQueryBuilder('ur')
            .innerJoin('ur.role', 'r')
            .innerJoin('ur.user', 'u')
            .select('DISTINCT ur.userId', 'userId')
            .where(`(UPPER(r.code) IN (:...wanted) OR UPPER(REPLACE(r.name, ' ', '_')) IN (:...wanted))`, { wanted })
            .andWhere('r.status = :active', { active: RoleStatus.ACTIVE })
            .andWhere('ur.status = :urActive', { urActive: UserRoleStatus.ACTIVE })
            .andWhere('ur.revokedAt IS NULL')
            .andWhere('(ur.effectiveFrom IS NULL OR ur.effectiveFrom <= :now)', { now })
            .andWhere('(ur.effectiveUntil IS NULL OR ur.effectiveUntil > :now)', { now })
            .andWhere('u.status = :uActive', { uActive: UserStatus.ACTIVE })
            .andWhere('u.companyId = :companyId', { companyId })
            .getRawMany<{ userId: string }>();
        return rows.map(r => r.userId);
    }

    getDefinitions(): readonly SLADefinition[] {
        return SLA_DEFINITIONS;
    }

    async getSLAStatus(approvalId: string, stepNumber: number): Promise<SLATracking | null> {
        const approval = await this.approvalRepository.findOne({ where: { id: approvalId }, relations: ['steps'] });
        return approval ? trackStep(approval, stepNumber) : null;
    }

    /** The running SLA of every open approval's current step. */
    async getAllActiveSLAs(): Promise<SLATracking[]> {
        return (await this.activeApprovals()).map(a => a.tracking);
    }

    async getBreachedSLAs(): Promise<SLATracking[]> {
        return (await this.getAllActiveSLAs()).filter(sla => sla.status === 'breached');
    }

    async getWarningSLAs(): Promise<SLATracking[]> {
        return (await this.getAllActiveSLAs()).filter(sla => sla.status === 'warning');
    }

    /** Escalation rules of the step's SLA definition that its elapsed time has reached. */
    checkEscalation(approval: WorkflowApproval, tracking: SLATracking, now = new Date()): EscalationRule[] {
        const sla = slaDefinitionFor(approval.approvalType, tracking.stepNumber);
        if (!sla?.escalationRules) return [];
        const percentElapsed =
            ((now.getTime() - tracking.startTime.getTime()) / (tracking.slaHours * HOUR_MS)) * 100;
        return sla.escalationRules.filter(rule => percentElapsed >= rule.triggerPercent);
    }

    /**
     * Hourly: runs the escalation rules each open step has reached, once per
     * rule. Runs across companies, each approval inside its own company context.
     */
    @Cron(CronExpression.EVERY_HOUR)
    @RunOncePerSchedule('workflow.checkAllSLAs')
    async checkAllSLAs(now = new Date()): Promise<number> {
        let escalated = 0;
        for (const { approval, tracking } of await this.activeApprovals(now)) {
            const pending = approval.steps.filter(
                s => s.stepNumber === tracking.stepNumber && s.status === 'pending',
            );
            const done = new Set<string>(pending.flatMap(s => s.metadata?.slaEscalations ?? []));
            const due = this.checkEscalation(approval, tracking, now).filter(r => !done.has(ruleKey(r)));
            if (due.length === 0) continue;

            await TenantContext.run(
                { companyId: approval.companyId ?? null, isSystemAdmin: !approval.companyId },
                async () => {
                    for (const rule of due) {
                        await this.performEscalation(approval, pending, tracking, rule);
                        escalated++;
                    }
                    for (const step of pending) {
                        step.metadata = {
                            ...(step.metadata ?? {}),
                            slaEscalations: [...new Set([...(step.metadata?.slaEscalations ?? []), ...due.map(ruleKey)])],
                        };
                    }
                    await this.stepRepository.save(pending);
                },
            );
        }
        if (escalated > 0) {
            this.logger.log(`SLA check sent ${escalated} escalation(s)`);
        }
        return escalated;
    }

    private async activeApprovals(now = new Date()): Promise<Array<{ approval: WorkflowApproval; tracking: SLATracking }>> {
        const approvals = await this.approvalRepository.find({
            where: { status: In(['pending', 'in_review']) },
            relations: ['steps'],
            order: { createdAt: 'ASC' },
        });
        const active: Array<{ approval: WorkflowApproval; tracking: SLATracking }> = [];
        for (const approval of approvals) {
            if (!approval.steps?.some(s => s.stepNumber === approval.currentStep && s.status === 'pending')) {
                continue;
            }
            const tracking = trackStep(approval, approval.currentStep, now);
            if (tracking) active.push({ approval, tracking });
        }
        return active;
    }

    private async performEscalation(
        approval: WorkflowApproval,
        pending: ApprovalStep[],
        tracking: SLATracking,
        rule: EscalationRule,
    ): Promise<void> {
        const key = `${approval.id}-${tracking.stepNumber}`;
        const target = rule.escalateToRole ?? rule.notifyRoles?.join(', ') ?? 'none';
        this.logger.warn(`SLA escalation for ${key}: ${rule.action} (role ${target})`);

        if (rule.action === 'auto-approve') {
            this.logger.log(`Auto-approve rule reached for ${key}; left for an approver`);
            return;
        }
        // The rule's roles are resolved to the company's users holding them
        // (RBAC membership); they and the overdue approvers are told. When
        // nobody holds the role, the overdue approvers and the requester are.
        const roles = [rule.escalateToRole, ...(rule.notifyRoles ?? [])].filter((r): r is string => !!r);
        const holders = await this.usersInRoles(roles, approval.companyId ?? null);
        const approvers = pending.map(s => s.approverId);
        const recipients = new Set(
            (holders.length ? [...holders, ...approvers] : [...approvers, approval.createdBy]).filter(Boolean),
        );
        for (const userId of recipients) {
            await this.notificationService.notifySLABreached(userId, approval.id, approval.approvalType);
        }
    }
}

const ruleKey = (rule: EscalationRule) => `${rule.action}@${rule.triggerPercent}`;
