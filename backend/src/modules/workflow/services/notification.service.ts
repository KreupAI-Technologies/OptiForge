import { InjectQueue } from '@nestjs/bull';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Queue } from 'bull';
import { DataSource, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { User } from '../../it-admin/entities/user.entity';
import { SmsService, normalisePhone } from '../../notifications/services/sms.service';
import { WebPushService } from '../../notifications/services/web-push.service';
import { NotificationPreference } from '../entities/notification-preference.entity';
import { NotificationTemplate } from '../entities/notification-template.entity';
import { WorkflowEventType, NotificationEventPayload } from '../events/event-types';
import { TEAM_FALLBACK_ROLES, findUsersInRoles, teamRoles } from './role-members';

export interface TeamNotification {
  title: string;
  message: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  data?: Record<string, any>;
  scheduledAt?: Date;
  /** Page the notification opens. */
  actionUrl?: string;
}

export interface UserNotification extends TeamNotification {
  userId: string;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectQueue('notifications') private readonly notificationQueue: Queue,
    @InjectRepository(NotificationTemplate)
    private templateRepository: Repository<NotificationTemplate>,
    @InjectRepository(NotificationPreference)
    private preferenceRepository: Repository<NotificationPreference>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly sms: SmsService,
    private readonly webPush: WebPushService,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  /** The company's users in a team (by RBAC role); administrators when nobody holds those roles. */
  async teamMembers(teamName: string): Promise<string[]> {
    const companyId = TenantContext.current()?.companyId ?? null;
    const members = await findUsersInRoles(this.dataSource, teamRoles(teamName), companyId);
    if (members.length) {
      return members;
    }
    return findUsersInRoles(this.dataSource, TEAM_FALLBACK_ROLES, companyId);
  }

  /**
   * Send notification to all members of a team
   */
  async notifyTeam(teamName: string, notification: TeamNotification): Promise<void> {
    const members = await this.teamMembers(teamName);

    if (members.length === 0) {
      this.logger.warn(
        `Nobody holds the ${teamName} roles (${teamRoles(teamName).join(', ')}) or ADMIN: "${notification.title}" not delivered`,
      );
      return;
    }

    this.logger.log(`Notifying team ${teamName} (${members.length}): ${notification.title}`);

    // One in-app notification per member (which also pushes to their browsers).
    for (const member of members) {
      await this.notifyUser({
        userId: member,
        ...notification,
      });
    }
  }

  /**
   * Send notification to a specific user
   */
  async notifyUser(notification: UserNotification): Promise<void> {
    // Check preferences
    const preferences = await this.preferenceRepository.find({
      where: { userId: notification.userId },
    });

    // Default to enabled if no preference set
    const inAppEnabled = preferences.find((p) => p.channel === 'in_app')?.enabled ?? true;

    if (inAppEnabled) {
      this.logger.log(`Notifying user ${notification.userId}: ${notification.title}`);

      await this.notificationQueue.add('create-in-app-notification', {
        userId: notification.userId,
        title: notification.title,
        message: notification.message,
        priority: notification.priority,
        data: notification.data,
        scheduledAt: notification.scheduledAt,
        actionUrl: notification.actionUrl,
      });
    }

    // Check other channels (email, sms, push) and send if enabled
    // This logic would be expanded based on how we map 'notification' to specific channels
    // For now, we assume 'notifyUser' primarily targets in-app, and specific methods are used for others
  }

  /**
   * Send notification to multiple users
   */
  async notifyUsers(userIds: string[], notification: TeamNotification): Promise<void> {
    this.logger.log(`Notifying ${userIds.length} users: ${notification.title}`);

    for (const userId of userIds) {
      await this.notifyUser({
        ...notification,
        userId,
      });
    }
  }

  /**
   * Send templated notification
   */
  async sendTemplatedNotification(
    userId: string,
    templateCode: string,
    data: Record<string, any>,
    channels: ('email' | 'sms' | 'push' | 'in_app')[] = ['in_app'],
  ): Promise<void> {
    const preferences = await this.preferenceRepository.find({
      where: { userId },
    });
    const user = await this.users.findOne({ where: { id: userId } });

    for (const channel of channels) {
      // Check if channel is enabled for user
      const pref = preferences.find((p) => p.channel === channel);
      if (pref && !pref.enabled) {
        continue;
      }

      const template = await this.templateRepository.findOne({
        where: { code: templateCode, channel, isActive: true },
      });

      if (!template) {
        this.logger.warn(`Template ${templateCode} not found for channel ${channel}`);
        continue;
      }

      const subject = this.compileTemplate(template.subjectTemplate, data);
      const body = this.compileTemplate(template.bodyTemplate, data);

      switch (channel) {
        case 'email':
          if (!user?.email) {
            this.logger.warn(`User ${userId} has no email address; ${templateCode} email skipped`);
            break;
          }
          await this.sendEmail([user.email], subject, body, data);
          break;
        case 'sms': {
          const phone = normalisePhone(user?.phoneNumber);
          if (!this.sms.isConfigured()) {
            this.logger.warn(`SMS is not set up; ${templateCode} SMS skipped`);
          } else if (!phone) {
            this.logger.warn(
              `User ${userId} has no international phone number; ${templateCode} SMS skipped`,
            );
          } else {
            await this.sendSMS([phone], body, data);
          }
          break;
        }
        case 'push':
          if (!this.webPush.isConfigured()) {
            this.logger.warn(`Push is not set up; ${templateCode} push skipped`);
            break;
          }
          await this.sendPush([userId], subject, body, data);
          break;
        case 'in_app':
          await this.notifyUser({
            userId,
            title: subject || 'Notification',
            message: body,
            priority: 'normal',
            data,
          });
          break;
      }
    }
  }

  private compileTemplate(template: string, data: Record<string, any>): string {
    if (!template) {
      return '';
    }
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return data[key] !== undefined ? String(data[key]) : match;
    });
  }

  /**
   * Send email notification
   */
  async sendEmail(
    recipients: string[],
    subject: string,
    body: string,
    data?: Record<string, any>,
  ): Promise<void> {
    this.logger.log(`Sending email to ${recipients.length} recipients: ${subject}`);

    await this.notificationQueue.add('send-email', {
      recipients,
      subject,
      body,
      data,
    });
  }

  /**
   * Send SMS notification
   */
  async sendSMS(
    phoneNumbers: string[],
    message: string,
    data?: Record<string, any>,
  ): Promise<void> {
    this.logger.log(`Sending SMS to ${phoneNumbers.length} numbers`);

    await this.notificationQueue.add('send-sms', {
      phoneNumbers,
      message,
      data,
    });
  }

  /**
   * Send push notification
   */
  async sendPush(
    userIds: string[],
    title: string,
    message: string,
    data?: Record<string, any>,
  ): Promise<void> {
    this.logger.log(`Sending push notification to ${userIds.length} users: ${title}`);

    await this.notificationQueue.add('send-push', {
      userIds,
      title,
      message,
      data,
    });
  }

  /**
   * Handle notification event from event bus
   */
  @OnEvent(WorkflowEventType.NOTIFICATION_SEND)
  async handleNotificationEvent(payload: NotificationEventPayload): Promise<void> {
    this.logger.log(`Handling notification event: ${payload.subject}`);

    switch (payload.type) {
      case 'email':
        await this.sendEmail(payload.recipients, payload.subject, payload.message, payload.data);
        break;
      case 'sms':
        await this.sendSMS(payload.recipients, payload.message, payload.data);
        break;
      case 'push':
        await this.sendPush(payload.recipients, payload.subject, payload.message, payload.data);
        break;
      case 'in_app':
        await this.notifyUsers(payload.recipients, {
          title: payload.subject,
          message: payload.message,
          priority: payload.priority,
          data: payload.data,
        });
        break;
      default:
        this.logger.warn(`Unknown notification type: ${payload.type}`);
    }
  }

  /**
   * Schedule a reminder notification
   */
  async scheduleReminder(
    userId: string,
    title: string,
    message: string,
    scheduledAt: Date,
    data?: Record<string, any>,
  ): Promise<void> {
    const delay = scheduledAt.getTime() - Date.now();

    if (delay <= 0) {
      this.logger.warn(`Scheduled time is in the past, sending immediately`);
      await this.notifyUser({
        userId,
        title,
        message,
        priority: 'normal',
        data,
      });
      return;
    }

    await this.notificationQueue.add(
      'send-scheduled-notification',
      {
        userId,
        title,
        message,
        data,
      },
      { delay },
    );

    this.logger.log(`Scheduled notification for ${userId} at ${scheduledAt}`);
  }

  /**
   * Send alert for critical business events
   */
  async sendAlert(
    alertType: 'error' | 'warning' | 'critical',
    title: string,
    message: string,
    affectedTeams: string[],
    data?: Record<string, any>,
  ): Promise<void> {
    const priority =
      alertType === 'critical' ? 'urgent' : alertType === 'error' ? 'high' : 'normal';

    for (const team of affectedTeams) {
      await this.notifyTeam(team, {
        title: `[${alertType.toUpperCase()}] ${title}`,
        message,
        priority,
        data,
      });
    }

    // Always notify management for critical alerts
    if (alertType === 'critical') {
      await this.notifyTeam('management', {
        title: `[CRITICAL] ${title}`,
        message,
        priority: 'urgent',
        data,
      });
    }
  }
  /**
   * Helper methods for specific notification types
   */
  async notifyApprovalAssigned(
    userId: string,
    approvalId: string,
    workflowName: string,
    entityId: string,
  ) {
    return this.notifyUser({
      userId,
      title: 'New Approval Request',
      message: `You have a new ${workflowName} approval request for ${entityId}`,
      priority: 'high',
      data: { approvalId, workflowName, entityId },
      actionUrl: `/workflow/approvals/${approvalId}`,
    });
  }

  async notifyApprovalApproved(
    userId: string,
    approvalId: string,
    approverName: string,
    workflowName: string,
  ) {
    return this.notifyUser({
      userId,
      title: 'Approval Granted',
      message: `${approverName} approved your ${workflowName} request`,
      priority: 'normal',
      data: { approvalId, approverName, workflowName },
      actionUrl: `/workflow/approvals/${approvalId}`,
    });
  }

  async notifyApprovalRejected(
    userId: string,
    approvalId: string,
    approverName: string,
    workflowName: string,
    reason: string,
  ) {
    return this.notifyUser({
      userId,
      title: 'Approval Rejected',
      message: `${approverName} rejected your ${workflowName} request: ${reason}`,
      priority: 'high',
      data: { approvalId, approverName, workflowName, reason },
      actionUrl: `/workflow/approvals/${approvalId}`,
    });
  }

  async notifySLAApproaching(
    userId: string,
    approvalId: string,
    workflowName: string,
    hoursRemaining: number,
  ) {
    return this.notifyUser({
      userId,
      title: 'SLA Deadline Approaching',
      message: `${workflowName} approval due in ${hoursRemaining} hours`,
      priority: 'high',
      data: { approvalId, workflowName, hoursRemaining },
      actionUrl: `/workflow/approvals/${approvalId}`,
    });
  }

  async notifySLABreached(userId: string, approvalId: string, workflowName: string) {
    return this.notifyUser({
      userId,
      title: 'SLA Deadline Breached',
      message: `${workflowName} approval is overdue`,
      priority: 'urgent',
      data: { approvalId, workflowName },
      actionUrl: `/workflow/approvals/${approvalId}`,
    });
  }

  async notifyEscalation(
    userId: string,
    approvalId: string,
    workflowName: string,
    originalApprover: string,
  ) {
    return this.notifyUser({
      userId,
      title: 'Approval Escalated to You',
      message: `${workflowName} escalated from ${originalApprover} due to SLA breach`,
      priority: 'urgent',
      data: { approvalId, workflowName, originalApprover },
    });
  }
}
