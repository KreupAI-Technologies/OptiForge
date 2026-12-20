import { Injectable, Logger, Optional } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { Notification as PrismaNotification } from '@prisma/client';
import { UserService } from '../../it-admin/services/user.service';
import { MailTransportService, OutgoingMail } from '../../it-admin/services/mail-transport.service';
import { escapeHtml, escapeHtmlLines } from '../../../common/utils/html-escape';

/** A file sent with an email (e.g. a scheduled report). */
export interface EmailAttachment {
    filename: string;
    content: Buffer;
    contentType?: string;
}

@Injectable()
export class EmailService {
    private fallbackTransport?: nodemailer.Transporter;
    private readonly logger = new Logger(EmailService.name);

    constructor(
        private readonly userService: UserService,
        @Optional() private readonly mail?: MailTransportService,
    ) {}

    /**
     * Sends through MailTransportService: the company's own SMTP server when it
     * has one, else the platform server; each attempt lands in the email log.
     */
    private async deliver(mail: OutgoingMail, kind: string): Promise<boolean> {
        if (this.mail) {
            const result = await this.mail.send(mail, kind);
            if (result.status === 'sent') this.logger.log(`Email sent to ${mail.to} (${kind})`);
            return result.status === 'sent';
        }
        this.fallbackTransport ??= nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port: parseInt(process.env.SMTP_PORT || '587'),
            secure: process.env.SMTP_SECURE === 'true',
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
        });
        try {
            await this.fallbackTransport.sendMail({
                from: process.env.SMTP_FROM || '"ERP System" <noreply@erp.com>',
                ...mail,
            });
            return true;
        } catch (error) {
            this.logger.error(`Failed to send email to ${mail.to}:`, error);
            return false;
        }
    }

    /**
     * Send notification email
     */
    async sendNotificationEmail(notification: PrismaNotification): Promise<boolean> {
        try {
            const userEmail = await this.getUserEmail(notification.userId);
            if (!userEmail) {
                this.logger.warn(`No email found for user ${notification.userId}`);
                return false;
            }

            const htmlContent = this.generateEmailTemplate(notification);

            return await this.deliver({ to: userEmail, subject: notification.title, html: htmlContent }, 'notification');
        } catch (error) {
            this.logger.error('❌ Failed to send email:', error);
            return false;
        }
    }

    /**
     * Send a generic transactional email (arbitrary recipient/subject/body).
     * Used by finance reminder delivery, scheduled reports, and automation rules.
     * Attachments, when given, are sent as real MIME parts.
     */
    async sendMail(
        to: string,
        subject: string,
        html: string,
        text?: string,
        attachments?: EmailAttachment[],
    ): Promise<boolean> {
        return this.deliver({ to, subject, html, text, ...(attachments?.length ? { attachments } : {}) }, 'transactional');
    }

    /**
     * The standard notification email for a plain-text title and message,
     * sent to an address rather than a user (workflow emails).
     */
    renderNotificationEmail(title: string, message: string, priority = 'info'): string {
        return this.generateEmailTemplate({ title, message, priority, actionUrl: null } as any);
    }

    /**
     * Send daily digest email
     */
    async sendDailyDigest(userId: string, notifications: PrismaNotification[]): Promise<boolean> {
        try {
            const userEmail = await this.getUserEmail(userId);
            if (!userEmail || notifications.length === 0) {
                return false;
            }

            const htmlContent = this.generateDigestTemplate(notifications);

            return await this.deliver(
                { to: userEmail, subject: `Daily Digest - ${notifications.length} Pending Approvals`, html: htmlContent },
                'digest',
            );
        } catch (error) {
            this.logger.error('❌ Failed to send daily digest:', error);
            return false;
        }
    }

    /**
     * Generate HTML email template
     */
    private generateEmailTemplate(notification: PrismaNotification): string {
        const priorityColors: Record<string, string> = {
            info: '#3b82f6',
            warning: '#f59e0b',
            urgent: '#ef4444',
        };

        const color = priorityColors[notification.priority] || priorityColors.info;

        return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: ${color}; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; }
        .button { display: inline-block; padding: 12px 24px; background: ${color}; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
        .footer { text-align: center; padding: 20px; color: #6b7280; font-size: 12px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2 style="margin: 0;">${escapeHtml(notification.title)}</h2>
        </div>
        <div class="content">
            <p>${escapeHtmlLines(notification.message)}</p>
            ${actionLink(notification.actionUrl)}
        </div>
        <div class="footer">
            <p>This is an automated notification from ERP System</p>
            <p>© ${new Date().getFullYear()} Manufacturing ERP. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Generate daily digest template
     */
    private generateDigestTemplate(notifications: PrismaNotification[]): string {
        const notificationItems = notifications
            .map(
                (n) => `
            <li style="margin-bottom: 15px; padding: 15px; background: white; border-left: 3px solid #3b82f6;">
                <strong>${escapeHtml(n.title)}</strong><br/>
                <span style="color: #6b7280; font-size: 14px;">${escapeHtmlLines(n.message)}</span>
            </li>
        `,
            )
            .join('');

        return `
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #3b82f6; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
        .content { background: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; }
        ul { list-style: none; padding: 0; }
        .button { display: inline-block; padding: 12px 24px; background: #3b82f6; color: white; text-decoration: none; border-radius: 6px; margin-top: 20px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h2 style="margin: 0;">Daily Approval Digest</h2>
        </div>
        <div class="content">
            <p>You have <strong>${notifications.length}</strong> pending approval(s):</p>
            <ul>${notificationItems}</ul>
            <a href="${process.env.FRONTEND_URL}/workflow/approvals" class="button">View All Approvals</a>
        </div>
    </div>
</body>
</html>
        `;
    }

    /**
     * Get user email by ID
     */
    private async getUserEmail(userId: string): Promise<string | null> {
        try {
            const user = await this.userService.findOne(userId);
            return user?.email || null;
        } catch (error) {
            this.logger.warn(`Failed to fetch email for user ${userId}: ${error.message}`);
            return null;
        }
    }
}

/**
 * The "View Details" button: only an app path (one leading slash) is linked,
 * under FRONTEND_URL, so a notification can't send readers to another site.
 */
export function actionLink(actionUrl: string | null | undefined): string {
    const path = String(actionUrl ?? '').trim();
    if (!/^\/(?!\/)/.test(path)) return '';
    const base = (process.env.FRONTEND_URL ?? '').replace(/\/+$/, '');
    return `<a href="${escapeHtml(base + path)}" class="button">View Details</a>`;
}
