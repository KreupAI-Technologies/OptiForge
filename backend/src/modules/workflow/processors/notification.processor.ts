import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { NotificationService } from '../../notifications/services/notification.service';
import { EmailService } from '../../notifications/services/email.service';
import { SmsService } from '../../notifications/services/sms.service';
import { WebPushService } from '../../notifications/services/web-push.service';
import { TenantJob } from '../../../common/jobs/tenant-job';

/**
 * NotificationProcessor — Sprint 3.2
 * Implements real processing of BullMQ notification queue jobs.
 * Covers: in-app storage, email dispatch, team broadcasts, and scheduled delivery.
 */
@Processor('notifications')
export class NotificationProcessor {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(
    private readonly notificationService: NotificationService,
    private readonly emailService: EmailService,
    private readonly sms: SmsService,
    private readonly webPush: WebPushService,
  ) {}

  /**
   * Send notification to all members of a team
   * Job payload: { teamName, members: string[], notification: { userId, type, title, message, priority, actionUrl } }
   */
  @Process('send-team-notification')
  @TenantJob()
  async sendTeamNotification(job: Job): Promise<void> {
    const { teamName, members, notification } = job.data;
    this.logger.log(
      `Sending notification to team "${teamName}" (${members.length} members): ${notification.title}`,
    );

    const results = await Promise.allSettled(
      members.map((userId: string) =>
        this.notificationService.createNotification({
          ...notification,
          userId,
        }),
      ),
    );

    const failed = results.filter((r) => r.status === 'rejected');
    if (failed.length > 0) {
      this.logger.warn(
        `${failed.length}/${members.length} team notifications failed for team "${teamName}"`,
      );
    } else {
      this.logger.log(
        `Team notification delivered to all ${members.length} members of "${teamName}"`,
      );
    }
  }

  /**
   * Send notification to a single user and persist as in-app notification
   * Job payload: { userId, type, title, message, priority, actionUrl, sendEmail }
   */
  @Process('send-user-notification')
  @TenantJob()
  async sendUserNotification(job: Job): Promise<void> {
    const { userId, type, title, message, priority, actionUrl, sendEmail } = job.data;
    this.logger.log(`Sending notification to user ${userId}: "${title}"`);

    try {
      await this.notificationService.createNotification({
        userId,
        type: type || 'info',
        title,
        message,
        priority,
        actionUrl,
        sendEmail: sendEmail ?? false,
      });

      this.logger.log(`Notification delivered to user ${userId}`);
    } catch (error) {
      this.logger.error(
        `Failed to deliver notification to user ${userId}: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  /**
   * Create an in-app notification and optionally emit a WebSocket event
   * Job payload: { userId, title, message, priority, data, actionUrl }
   */
  @Process('create-in-app-notification')
  @TenantJob()
  async createInAppNotification(job: Job): Promise<void> {
    const { userId, title, message, priority, data, actionUrl } = job.data;
    this.logger.log(`Creating in-app notification for user ${userId}: "${title}"`);

    try {
      const notification = await this.notificationService.createNotification({
        userId,
        type: 'info',
        title,
        message,
        priority: priority || 'info',
        actionUrl,
        metadata: data || {},
      });

      // notification.created event is emitted inside NotificationService via EventEmitter2,
      // so WebSocket gateway (Sprint 3.2.2) can subscribe to it without coupling here.
      this.logger.log(`In-app notification ${notification.id} created for user ${userId}`);
    } catch (error) {
      this.logger.error(`Failed to create in-app notification: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Send a transactional email directly
   * Job payload: { recipients: string[], subject: string, body: string, data?: any }
   */
  @Process('send-email')
  @TenantJob()
  async sendEmail(job: Job): Promise<void> {
    const { recipients, subject, body } = job.data;
    if (!(await this.emailService.canSend())) {
      this.logger.warn(`No email server is set up; email to ${recipients.length} dropped`);
      return;
    }
    this.logger.log(`Sending email to ${recipients.length} recipient(s): "${subject}"`);

    try {
      // Each recipient is an address: send the standard notification email to
      // it. A send that returns false counts as failed, so the job retries.
      const html = this.emailService.renderNotificationEmail(subject, body);
      const results = await Promise.allSettled(
        (recipients as string[]).map(async (to) => {
          if (!(await this.emailService.sendMail(to, subject, html, body))) {
            throw new Error(`Email to ${to} was not sent`);
          }
        }),
      );

      const failed = results.filter((r) => r.status === 'rejected').length;
      this.logger.log(
        `Email "${subject}" delivered to ${recipients.length - failed}/${recipients.length} recipients`,
      );

      if (failed > 0) {
        throw new Error(`${failed} of ${recipients.length} emails failed to deliver`);
      }
    } catch (error) {
      this.logger.error(`Failed to send email "${subject}": ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Send SMS through Twilio (SmsService).
   * Job payload: { phoneNumbers: string[], message: string, data?: any }
   */
  @Process('send-sms')
  @TenantJob()
  async sendSMS(job: Job): Promise<void> {
    const { phoneNumbers, message } = job.data as { phoneNumbers: string[]; message: string };
    if (!this.sms.isConfigured()) {
      this.logger.warn(`SMS is not set up; ${phoneNumbers.length} SMS dropped`);
      return;
    }
    const failures: string[] = [];
    for (const to of phoneNumbers) {
      try {
        await this.sms.send(to, message);
      } catch (e) {
        failures.push((e as Error).message);
      }
    }
    if (failures.length) {
      throw new Error(`${failures.length} of ${phoneNumbers.length} SMS failed: ${failures[0]}`);
    }
  }

  /**
   * Send browser push (Web Push) to each user's subscribed browsers.
   * Job payload: { userIds: string[], title: string, message: string, data?: any }
   */
  @Process('send-push')
  @TenantJob()
  async sendPush(job: Job): Promise<void> {
    const { userIds, title, message, data } = job.data as {
      userIds: string[];
      title: string;
      message: string;
      data?: { actionUrl?: string };
    };
    if (!this.webPush.isConfigured()) {
      this.logger.warn(`Push is not set up; push to ${userIds.length} user(s) dropped`);
      return;
    }
    const url =
      typeof data?.actionUrl === 'string' && data.actionUrl.startsWith('/')
        ? data.actionUrl
        : undefined;
    for (const userId of userIds) {
      await this.webPush.sendToUser(userId, { title, body: message, url });
    }
  }

  /**
   * Deliver a previously enqueued delayed/scheduled notification
   * Job payload: { userId, title, message, data, actionUrl }
   */
  @Process('send-scheduled-notification')
  @TenantJob()
  async sendScheduledNotification(job: Job): Promise<void> {
    const { userId, title, message, actionUrl } = job.data;
    this.logger.log(`Delivering scheduled notification to user ${userId}: "${title}"`);

    try {
      await this.notificationService.createNotification({
        userId,
        type: 'reminder',
        title,
        message,
        actionUrl,
        priority: 'info',
      });
      this.logger.log(`Scheduled notification delivered to user ${userId}`);
    } catch (error) {
      this.logger.error(`Failed to deliver scheduled notification: ${error.message}`, error.stack);
      throw error;
    }
  }
}
