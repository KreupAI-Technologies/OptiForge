import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bull';
import { DataSource, Repository } from 'typeorm';
import { WorkflowHistory, HistoryEventType } from '../entities/workflow-history.entity';
import {
  WorkflowEventType,
  ApprovalEventPayload,
  WorkOrderEventPayload,
} from '../events/event-types';
import { NotificationService } from '../services/notification.service';
import { approvalTypeLabel } from '../services/approval-record';
import { peopleNames } from '../services/people-names';

/** `purchase-order` inside a sentence: "purchase order", but "IT change" and "RFP" stay as they are. */
function typeInText(type: string): string {
  const label = approvalTypeLabel(type);
  return /^[A-Z]{2}/.test(label) ? label : label[0].toLowerCase() + label.slice(1);
}

@Injectable()
export class WorkflowEventListener {
  private readonly logger = new Logger(WorkflowEventListener.name);

  constructor(
    private readonly notificationService: NotificationService,
    @InjectRepository(WorkflowHistory)
    private historyRepository: Repository<WorkflowHistory>,
    @InjectQueue('workflow')
    private workflowQueue: Queue,
    private readonly dataSource: DataSource,
  ) {}

  @OnEvent('workflow.event')
  async handleAllEvents(payload: { type: string; payload: any }) {
    // Persist event to history
    try {
      const historyEntry = this.historyRepository.create({
        eventType: payload.type as HistoryEventType, // Cast or map if needed
        message: `Event ${payload.type} occurred`,
        eventData: payload.payload,
        userId: payload.payload.userId,
        createdAt: new Date(),
        // Map other fields if available in payload
        instanceId: payload.payload.instanceId, // Assuming payload has instanceId
      });

      await this.historyRepository.save(historyEntry);
    } catch (error) {
      this.logger.error(`Failed to persist event ${payload.type}: ${error.message} `, error.stack);
    }
  }

  @OnEvent('workflow.phase.changed')
  async handlePhaseChange(payload: any) {
    this.logger.log(
      `Phase changed for project ${payload.projectId}: ${payload.fromPhase} -> ${payload.toPhase} `,
    );

    // Example: Send notification to project manager
    await this.notificationService.notifyUser({
      userId: 'project-manager-id', // This should be dynamic
      title: 'Project Phase Changed',
      message: `Project ${payload.projectId} has moved to phase ${payload.toPhase} `,
      priority: 'normal',
      data: payload,
    });
  }

  @OnEvent(WorkflowEventType.ORDER_CREATED)
  async handleOrderCreated(payload: any) {
    this.logger.log(`Order created: ${payload.orderId} `);
    // Trigger initial workflow steps for the order
  }

  @OnEvent(WorkflowEventType.APPROVAL_REQUIRED)
  async handleApprovalRequired(payload: ApprovalEventPayload) {
    this.logger.log(`Approval required for ${payload.entityType} ${payload.entityId}`);

    // SLA tracking is derived from the approval steps (SLAService).

    // Notify approvers
    for (const userId of payload.requiredApprovers) {
      await this.notificationService.notifyApprovalAssigned(
        userId,
        payload.approvalId,
        typeInText(payload.entityType),
        payload.entityId,
      );
    }
  }

  /** The approval reached the next approver, or was handed on to someone else. */
  @OnEvent(WorkflowEventType.APPROVAL_LEVEL_APPROVED)
  @OnEvent(WorkflowEventType.APPROVAL_ROUTED)
  async handleApprovalReachedApprover(payload: ApprovalEventPayload) {
    for (const userId of payload.requiredApprovers) {
      await this.notificationService.notifyApprovalAssigned(
        userId,
        payload.approvalId,
        typeInText(payload.entityType),
        payload.entityId,
      );
    }
  }

  @OnEvent(WorkflowEventType.APPROVAL_GRANTED)
  async handleApprovalGranted(payload: ApprovalEventPayload) {
    this.logger.log(`Approval granted for ${payload.entityType} ${payload.entityId}`);

    if (!payload.requesterId) {
      return;
    }
    await this.notificationService.notifyApprovalApproved(
      payload.requesterId,
      payload.approvalId,
      await this.nameOf(payload.userId),
      typeInText(payload.entityType),
    );
  }

  @OnEvent(WorkflowEventType.APPROVAL_REJECTED)
  async handleApprovalRejected(payload: ApprovalEventPayload) {
    this.logger.log(`Approval rejected for ${payload.entityType} ${payload.entityId}`);

    if (!payload.requesterId) {
      return;
    }
    await this.notificationService.notifyApprovalRejected(
      payload.requesterId,
      payload.approvalId,
      await this.nameOf(payload.userId),
      typeInText(payload.entityType),
      payload.comments || 'No reason provided',
    );
  }

  private async nameOf(userId: string): Promise<string> {
    const names = await peopleNames(this.dataSource, [userId]);
    return names.get(userId) ?? 'The approver';
  }
}
