import { ApprovalCaller, canSeeApproval } from './approval-access';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { WorkflowApproval } from '../entities/workflow-approval.entity';
import { ApprovalService } from './approval.service';
import { trackStep } from './sla.service';

export interface UserTask {
    id: string;
    taskType: 'approval' | 'action' | 'review';
    title: string;
    description: string;
    module: string; // e.g., 'sales', 'project', 'procurement'
    moduleUrl: string; // Direct link to the item requiring action
    referenceId: string; // ID of the item (order, project, PR, etc.)
    referenceNumber: string; // Human-readable number
    priority: 'low' | 'medium' | 'high' | 'critical';
    status: 'pending' | 'in-progress' | 'completed';
    assignedTo: string; // User ID
    assignedBy: string; // User ID
    dueDate?: Date;
    slaDueDate?: Date;
    slaStatus?: 'on-track' | 'warning' | 'breached';
    createdAt: Date;
    actions: TaskAction[];
    relatedDocuments?: Document[];
    comments?: TaskComment[];
}

export interface TaskAction {
    id: string;
    label: string;
    action: 'approve' | 'reject' | 'send-back' | 'escalate' | 'custom';
    requiresComment: boolean;
    buttonClass?: string; // 'primary', 'danger', 'warning'
}

export interface TaskComment {
    id: string;
    userId: string;
    userName: string;
    comment: string;
    createdAt: Date;
}

export interface Document {
    id: string;
    name: string;
    type: string;
    url: string;
}

/**
 * The task inbox. A task is a pending approval step assigned to the user, read
 * from workflow_approvals / approval_steps (company-scoped by the tenant query
 * filter); acting on one goes through ApprovalService so the decision is
 * persisted, audited and emits the usual approval events. There is no separate
 * task store.
 */
@Injectable()
export class UserTaskService {
    private readonly logger = new Logger(UserTaskService.name);

    constructor(
        @InjectRepository(WorkflowApproval)
        private approvalRepository: Repository<WorkflowApproval>,
        private readonly approvalService: ApprovalService,
    ) { }

    async getUserInbox(userId: string, filters?: {
        status?: string;
        priority?: string;
        module?: string;
        taskType?: string;
    }): Promise<UserTask[]> {
        const matches = await this.approvalRepository.createQueryBuilder('approval')
            .innerJoin('approval.steps', 'steps')
            .select('approval.id', 'id')
            .where('steps.approverId = :userId', { userId })
            .andWhere('steps.status = :status', { status: 'pending' })
            // A later step of a sequential approval is not the approver's turn yet.
            .andWhere('steps.stepNumber = approval.currentStep')
            .distinct(true)
            .getRawMany<{ id: string }>();
        // Load every step: the SLA clock of a later step starts at the earlier step's decision.
        const approvals = matches.length
            ? await this.approvalRepository.find({ where: { id: In(matches.map(m => m.id)) }, relations: ['steps'] })
            : [];

        let filtered: UserTask[] = approvals.map(approval => this.convertToUserTask(approval, userId));

        if (filters?.status) {
            filtered = filtered.filter(t => t.status === filters.status);
        }
        if (filters?.priority) {
            filtered = filtered.filter(t => t.priority === filters.priority);
        }
        if (filters?.module) {
            filtered = filtered.filter(t => t.module === filters.module);
        }
        if (filters?.taskType) {
            filtered = filtered.filter(t => t.taskType === filters.taskType);
        }

        // Sort by priority and due date
        return filtered.sort((a, b) => {
            const priorityOrder = { 'critical': 4, 'high': 3, 'medium': 2, 'low': 1 };
            const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
            if (priorityDiff !== 0) return priorityDiff;

            if (a.dueDate && b.dueDate) {
                return a.dueDate.getTime() - b.dueDate.getTime();
            }
            return 0;
        });
    }

    async getTaskById(taskId: string, visibleTo?: ApprovalCaller): Promise<UserTask | null> {
        const approval = await this.approvalRepository.findOne({
            where: { id: taskId },
            relations: ['steps'],
        });

        if (!approval) return null;
        if (visibleTo && !canSeeApproval(approval, visibleTo)) return null;

        const pending = approval.steps.find(
            s => s.stepNumber === approval.currentStep && s.status === 'pending',
        );
        return this.convertToUserTask(approval, pending?.approverId ?? approval.steps[0]?.approverId);
    }

    /**
     * Approve, reject or send back the approval behind a task. "send-back" is
     * recorded as a rejection with the comment, which returns the item to its
     * requester. The approver is the signed-in user (ApprovalService checks it).
     */
    async updateTaskStatus(
        taskId: string,
        userId: string,
        action: string,
        comment?: string
    ): Promise<UserTask> {
        let decision: 'approve' | 'reject';
        if (action === 'approve') {
            decision = 'approve';
        } else if (action === 'reject' || action === 'send-back') {
            decision = 'reject';
        } else {
            throw new BadRequestException(`Unsupported task action "${action}"`);
        }
        if (decision === 'reject' && !comment?.trim()) {
            throw new BadRequestException(`A comment is required to ${action} a task`);
        }

        const approval = await this.approvalService.processAction(
            taskId,
            userId,
            decision,
            action === 'send-back' ? `Sent back: ${comment}` : comment,
        );
        this.logger.log(`User ${userId} performed action ${action} on task ${taskId}`);

        const task = this.convertToUserTask(approval, userId);
        task.status = 'completed';
        return task;
    }

    async getTaskCounts(userId: string): Promise<{
        total: number;
        pending: number;
        inProgress: number;
        overdue: number;
        critical: number;
    }> {
        const tasks = await this.getUserInbox(userId);
        const now = new Date();

        return {
            total: tasks.length,
            pending: tasks.filter(t => t.status === 'pending').length,
            inProgress: tasks.filter(t => t.status === 'in-progress').length,
            overdue: tasks.filter(t => t.dueDate && t.dueDate < now).length,
            critical: tasks.filter(t => t.priority === 'critical').length,
        };
    }

    private convertToUserTask(approval: WorkflowApproval, userId: string): UserTask {
        const currentStep = approval.steps.find(s => s.approverId === userId && s.status === 'pending');
        const sla = trackStep(approval, currentStep?.stepNumber ?? approval.currentStep) ?? undefined;

        return {
            id: approval.id,
            taskType: 'approval',
            title: `${approval.approvalType} Approval Required`,
            description: approval.description || `Please review and approve ${approval.approvalType}`,
            module: this.getModuleFromType(approval.approvalType),
            moduleUrl: this.getModuleUrl(approval.approvalType, approval.referenceId),
            referenceId: approval.referenceId,
            referenceNumber: approval.referenceId,
            priority: this.calculatePriority(approval),
            status: 'pending',
            assignedTo: userId,
            assignedBy: approval.createdBy,
            dueDate: sla?.dueTime,
            slaDueDate: sla?.dueTime,
            slaStatus: sla?.status,
            createdAt: approval.createdAt,
            actions: [
                {
                    id: 'approve',
                    label: 'Approve',
                    action: 'approve',
                    requiresComment: false,
                    buttonClass: 'primary',
                },
                {
                    id: 'reject',
                    label: 'Reject',
                    action: 'reject',
                    requiresComment: true,
                    buttonClass: 'danger',
                },
                {
                    id: 'send-back',
                    label: 'Send Back',
                    action: 'send-back',
                    requiresComment: true,
                    buttonClass: 'warning',
                },
            ],
        };
    }

    private getModuleFromType(approvalType: string): string {
        const mapping: Record<string, string> = {
            'purchase-requisition': 'procurement',
            'purchase-order': 'procurement',
            'sales-order': 'sales',
            'quotation': 'sales',
            'project': 'project-management',
            'leave-request': 'hr',
            'expense-claim': 'hr',
        };
        return mapping[approvalType] || 'workflow';
    }

    private getModuleUrl(approvalType: string, referenceId: string): string {
        const urlMapping: Record<string, string> = {
            'purchase-requisition': `/procurement/requisitions/${referenceId}`,
            'purchase-order': `/procurement/orders/${referenceId}`,
            'sales-order': `/sales/orders/${referenceId}`,
            'quotation': `/sales/quotations/${referenceId}`,
            'project': `/project-management/projects/${referenceId}`,
            'leave-request': `/hr/leave/${referenceId}`,
        };
        return urlMapping[approvalType] || `/workflow/approvals/${referenceId}`;
    }

    private calculatePriority(approval: WorkflowApproval): 'low' | 'medium' | 'high' | 'critical' {
        // Simple priority logic based on approval type and age
        const hoursSinceCreation = (Date.now() - approval.createdAt.getTime()) / (1000 * 60 * 60);

        if (hoursSinceCreation > 48) return 'critical';
        if (hoursSinceCreation > 24) return 'high';
        if (approval.approvalType.includes('emergency')) return 'critical';
        return 'medium';
    }
}
