import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, MoreThanOrEqual, Repository } from 'typeorm';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { ApprovalReport, approvalReport } from './approval-report';
import { peopleNames } from './people-names';
import { trackStep } from './sla.service';
import { WorkflowDayKpi, WorkflowTypeKpi, workflowDayKpi, workflowTypeKpis } from './workflow-kpis';

export interface WorkflowMetrics {
  totalWorkflows: number;
  completedWorkflows: number;
  pendingWorkflows: number;
  rejectedWorkflows: number;
  averageCompletionTime: number; // in hours
  slaComplianceRate: number; // percentage
  bottlenecks: BottleneckInfo[];
  approverPerformance: ApproverMetrics[];
  byType: WorkflowTypeKpi[];
  today: WorkflowDayKpi;
}

export interface BottleneckInfo {
  stepName: string;
  approverRole: string;
  averageWaitTime: number;
  backlogCount: number;
}

export interface ApproverMetrics {
  approverId: string;
  approverName: string;
  totalApprovals: number;
  averageResponseTime: number; // in hours
  approvalRate: number; // percentage approved vs rejected
  slaComplianceRate: number;
}

export interface WorkflowPerformance {
  workflowId: string;
  workflowType: string;
  startTime: Date;
  endTime?: Date;
  totalDuration?: number; // in hours
  steps: StepPerformance[];
  slaStatus: 'met' | 'breached';
}

export interface StepPerformance {
  stepNumber: number;
  startTime: Date;
  endTime?: Date;
  duration?: number;
  approverId: string;
  decision?: 'approved' | 'rejected';
  slaTarget: number;
  slaStatus: 'met' | 'breached';
}

const HOUR_MS = 60 * 60 * 1000;

/**
 * Approval workflow analytics, computed from workflow_approvals and
 * approval_steps (company-scoped by the tenant query filter) rather than from
 * process memory: an approval is a workflow, its steps are the stages, and SLA
 * targets come from SLAService.
 */
@Injectable()
export class WorkflowAnalyticsService {
  constructor(
    @InjectRepository(WorkflowApproval)
    private readonly approvalRepository: Repository<WorkflowApproval>,
    private readonly dataSource?: DataSource,
  ) {}

  /** What the admin workflow screens show: approvals of the last `days` days, and those open now. */
  async getApprovalReport(days: number, now = new Date()): Promise<ApprovalReport> {
    const approvals = await this.approvalRepository.find({
      where: [
        { createdAt: MoreThanOrEqual(new Date(now.getTime() - days * 24 * HOUR_MS)) },
        { status: In(['pending', 'in_review']) },
      ],
      relations: ['steps'],
    });
    const people = approvals.flatMap((a) => [
      a.createdBy,
      ...(a.steps ?? []).map((s) => s.approverId),
    ]);
    return approvalReport(approvals, days, await peopleNames(this.dataSource, people), now);
  }

  async getWorkflowMetrics(
    workflowType?: string,
    startDate?: Date,
    endDate?: Date,
  ): Promise<WorkflowMetrics> {
    const qb = this.approvalRepository
      .createQueryBuilder('approval')
      .leftJoinAndSelect('approval.steps', 'steps');
    if (workflowType) qb.andWhere('approval.approvalType = :workflowType', { workflowType });
    if (startDate) qb.andWhere('approval.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('approval.createdAt <= :endDate', { endDate });
    const now = new Date();
    const workflows = (await qb.getMany()).map((a) => this.toPerformance(a, now));

    const completed = workflows.filter((wf) => wf.endTime);
    const pending = workflows.filter((wf) => !wf.endTime);
    const rejected = workflows.filter((wf) => wf.steps.some((s) => s.decision === 'rejected'));

    const avgCompletionTime =
      completed.length > 0
        ? completed.reduce((sum, wf) => sum + (wf.totalDuration || 0), 0) / completed.length
        : 0;

    const slaCompliant = workflows.filter((wf) => wf.slaStatus === 'met').length;
    const slaComplianceRate = workflows.length > 0 ? (slaCompliant / workflows.length) * 100 : 0;

    return {
      totalWorkflows: workflows.length,
      completedWorkflows: completed.length,
      pendingWorkflows: pending.length,
      rejectedWorkflows: rejected.length,
      averageCompletionTime: avgCompletionTime,
      slaComplianceRate,
      bottlenecks: this.identifyBottlenecks(workflows),
      approverPerformance: this.calculateApproverMetrics(
        workflows,
        await peopleNames(
          this.dataSource,
          workflows.flatMap((wf) => wf.steps.map((s) => s.approverId)),
        ),
      ),
      ...this.kpis(workflows, now),
    };
  }

  async getWorkflowPerformance(workflowId: string): Promise<WorkflowPerformance | null> {
    const approval = await this.approvalRepository.findOne({
      where: { id: workflowId },
      relations: ['steps'],
    });
    return approval ? this.toPerformance(approval, new Date()) : null;
  }

  /** One approval as a workflow run: each step timed from when it was reached. */
  private toPerformance(approval: WorkflowApproval, now: Date): WorkflowPerformance {
    const steps: StepPerformance[] = (approval.steps ?? [])
      .slice()
      .sort((a, b) => a.stepNumber - b.stepNumber)
      .flatMap((step) => {
        const sla = trackStep(approval, step.stepNumber, now);
        if (!sla) return []; // not reached yet
        const endTime =
          step.status !== 'pending' && step.decidedAt ? new Date(step.decidedAt) : undefined;
        const finishedAt = endTime ?? now;
        const breached = finishedAt.getTime() - sla.startTime.getTime() > sla.slaHours * HOUR_MS;
        return [
          {
            stepNumber: step.stepNumber,
            startTime: sla.startTime,
            endTime,
            duration: endTime ? (endTime.getTime() - sla.startTime.getTime()) / HOUR_MS : undefined,
            approverId: step.approverId,
            decision:
              step.status === 'approved' || step.status === 'rejected' ? step.status : undefined,
            slaTarget: sla.slaHours,
            slaStatus: breached ? 'breached' : 'met',
          } as StepPerformance,
        ];
      });
    const endTime = approval.completedAt ? new Date(approval.completedAt) : undefined;
    return {
      workflowId: approval.id,
      workflowType: approval.approvalType,
      startTime: approval.createdAt,
      endTime,
      totalDuration: endTime
        ? (endTime.getTime() - approval.createdAt.getTime()) / HOUR_MS
        : undefined,
      steps,
      slaStatus: steps.some((s) => s.slaStatus === 'breached') ? 'breached' : 'met',
    };
  }

  private kpis(workflows: WorkflowPerformance[], now: Date) {
    const runs = workflows.map((wf) => ({
      workflowType: wf.workflowType,
      startTime: new Date(wf.startTime),
      endTime: wf.endTime,
      totalDuration: wf.totalDuration,
      rejected: wf.steps.some((s) => s.decision === 'rejected'),
      slaStatus: wf.slaStatus,
    }));
    return { byType: workflowTypeKpis(runs, now), today: workflowDayKpi(runs, now) };
  }

  private identifyBottlenecks(workflows: WorkflowPerformance[]): BottleneckInfo[] {
    const stepStats = new Map<string, { totalTime: number; count: number; backlog: number }>();

    workflows.forEach((wf) => {
      wf.steps.forEach((step) => {
        const key = `${step.stepNumber}|${step.approverId}`;
        const current = stepStats.get(key) || { totalTime: 0, count: 0, backlog: 0 };

        if (step.duration) {
          current.totalTime += step.duration;
          current.count++;
        }

        if (!step.endTime) {
          current.backlog++;
        }

        stepStats.set(key, current);
      });
    });

    const bottlenecks: BottleneckInfo[] = [];
    stepStats.forEach((stats, key) => {
      const avgTime = stats.count > 0 ? stats.totalTime / stats.count : 0;

      // Consider it a bottleneck if avg time > 24 hours or backlog > 5
      if (avgTime > 24 || stats.backlog > 5) {
        bottlenecks.push({
          stepName: `Step ${key.slice(0, key.indexOf('|'))}`,
          approverRole: key.slice(key.indexOf('|') + 1),
          averageWaitTime: avgTime,
          backlogCount: stats.backlog,
        });
      }
    });

    return bottlenecks.sort((a, b) => b.backlogCount - a.backlogCount);
  }

  private calculateApproverMetrics(
    workflows: WorkflowPerformance[],
    names: ReadonlyMap<string, string>,
  ): ApproverMetrics[] {
    const approverStats = new Map<
      string,
      {
        total: number;
        totalTime: number;
        approved: number;
        rejected: number;
        slasMet: number;
      }
    >();

    workflows.forEach((wf) => {
      wf.steps.forEach((step) => {
        if (!step.decision) return;

        const current = approverStats.get(step.approverId) || {
          total: 0,
          totalTime: 0,
          approved: 0,
          rejected: 0,
          slasMet: 0,
        };

        current.total++;
        if (step.duration) current.totalTime += step.duration;
        if (step.decision === 'approved') current.approved++;
        if (step.decision === 'rejected') current.rejected++;
        if (step.slaStatus === 'met') current.slasMet++;

        approverStats.set(step.approverId, current);
      });
    });

    const metrics: ApproverMetrics[] = [];
    approverStats.forEach((stats, approverId) => {
      metrics.push({
        approverId,
        approverName: names.get(approverId) ?? approverId,
        totalApprovals: stats.total,
        averageResponseTime: stats.total > 0 ? stats.totalTime / stats.total : 0,
        approvalRate: stats.total > 0 ? (stats.approved / stats.total) * 100 : 0,
        slaComplianceRate: stats.total > 0 ? (stats.slasMet / stats.total) * 100 : 0,
      });
    });

    return metrics.sort((a, b) => b.totalApprovals - a.totalApprovals);
  }
}
