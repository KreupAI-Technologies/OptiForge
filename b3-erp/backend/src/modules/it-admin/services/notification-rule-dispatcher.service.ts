import { Injectable, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { NotificationRule } from '../entities/notification-rule.entity';
import { User, UserStatus } from '../entities/user.entity';
import { NotificationService } from '../../notifications/services/notification.service';
import { EmailService } from '../../notifications/services/email.service';
import { SmsService } from '../../notifications/services/sms.service';
import { findUsersInRoles } from '../../workflow/services/role-members';
import { runAsCompany } from '../../../common/tenancy/tenant-context';
import { matchesConditions, normaliseChannel, parseRecipients, ruleMessage } from './notification-rule-dispatch';

export interface DeliveryReport {
  channel: string;
  delivered: string[];
  failed: Array<{ to: string; reason: string }>;
}

/**
 * Fires it_notification_rules: every event that goes through the EventBus is
 * re-emitted as 'workflow.event' with its company; active rules of that
 * company for that event type (and whose conditions match) are delivered to
 * their recipients. A recipient is an email, a phone number, a user (id or
 * username) or an RBAC role code (every active holder in the company).
 */
@Injectable()
export class NotificationRuleDispatcherService {
  private readonly logger = new Logger(NotificationRuleDispatcherService.name);

  constructor(
    @InjectRepository(NotificationRule) private readonly rules: Repository<NotificationRule>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    // NotificationsModule imports this module, so its services are looked up lazily.
    private readonly moduleRef: ModuleRef,
  ) {}

  private get notifications(): NotificationService {
    return this.moduleRef.get(NotificationService, { strict: false });
  }
  private get email(): EmailService {
    return this.moduleRef.get(EmailService, { strict: false });
  }
  private get sms(): SmsService {
    return this.moduleRef.get(SmsService, { strict: false });
  }

  @OnEvent('workflow.event', { async: true })
  async onWorkflowEvent(event: { type?: string; payload?: unknown; companyId?: string | null }): Promise<void> {
    const companyId = event?.companyId;
    const type = event?.type;
    if (!companyId || !type) return;
    try {
      await runAsCompany(companyId, 'notification-rules', async () => {
        const rules = await this.rules.find({ where: { companyId, eventType: type, isActive: true } });
        for (const rule of rules) {
          if (!matchesConditions(rule.conditions, event.payload)) continue;
          const report = await this.deliver(rule, type, event.payload, false);
          await this.rules.update(rule.id, { lastFiredAt: new Date(), fireCount: () => '"fire_count" + 1' } as any);
          if (report.failed.length) {
            this.logger.warn(`Rule "${rule.name}" (${type}): ${report.failed.length} recipient(s) not reached`);
          }
        }
      });
    } catch (err) {
      // A notification problem must never break the business action that raised the event.
      this.logger.error(`Notification rules for ${type} failed: ${(err as Error).message}`);
    }
  }

  /**
   * Sends the rule's message to its recipients now. Used by the event handler
   * and by "Test" (fallbackUserId = the signed-in user when the rule has none).
   */
  async deliver(
    rule: NotificationRule,
    eventType: string,
    payload: unknown,
    test: boolean,
    fallbackUserId?: string,
  ): Promise<DeliveryReport> {
    const channel = normaliseChannel(rule.channel);
    const { title, text } = ruleMessage(rule, eventType, payload, test);
    const report: DeliveryReport = { channel, delivered: [], failed: [] };
    const parsed = parseRecipients(rule.recipients);
    const { users, roles } = await this.resolveUsers(parsed.users, rule.companyId);
    if (!parsed.emails.length && !parsed.phones.length && !users.length && fallbackUserId) {
      const me = await this.users.findOne({ where: { id: fallbackUserId } });
      if (me) users.push(me);
    }
    for (const ref of parsed.users) {
      if (!users.some((u) => u.id === ref || u.username === ref) && !roles.has(ref.toUpperCase())) {
        report.failed.push({ to: ref, reason: 'No such user or role in this company' });
      }
    }

    if (channel === 'in-app') {
      for (const u of users) {
        try {
          await this.notifications.createNotification({
            userId: u.id, type: 'rule', title, message: text, priority: 'info',
            metadata: { ruleId: rule.id, eventType, test },
          });
          report.delivered.push(u.username || u.email);
        } catch (err) {
          report.failed.push({ to: u.username || u.id, reason: (err as Error).message });
        }
      }
      for (const to of [...parsed.emails, ...parsed.phones]) {
        report.failed.push({ to, reason: 'In-app notifications go to users, not addresses' });
      }
    } else if (channel === 'email') {
      const addresses = [...new Set([...parsed.emails, ...users.map((u) => u.email).filter(Boolean).map((e) => e.toLowerCase())])];
      const html = `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`;
      for (const to of addresses) {
        (await this.email.sendMail(to, title, html, text) ? report.delivered.push(to) : report.failed.push({ to, reason: 'Mail server refused the message' }));
      }
      for (const to of parsed.phones) report.failed.push({ to, reason: 'Email rule: phone numbers are not used' });
    } else {
      const phones = [...new Set([...parsed.phones, ...users.map((u) => u.phoneNumber).filter(Boolean)])];
      for (const to of phones) {
        try {
          await this.sms.send(to, `${title}\n${text}`.slice(0, 600));
          report.delivered.push(to);
        } catch (err) {
          report.failed.push({ to, reason: (err as Error).message });
        }
      }
      for (const u of users.filter((x) => !x.phoneNumber)) report.failed.push({ to: u.username, reason: 'User has no phone number' });
    }
    return report;
  }

  /** User ids / usernames first; anything else is tried as an RBAC role code. */
  private async resolveUsers(refs: string[], companyId: string | null): Promise<{ users: User[]; roles: Set<string> }> {
    const roles = new Set<string>();
    if (!refs.length || !companyId) return { users: [], roles };
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const ids = refs.filter((r) => uuid.test(r));
    const direct = await this.users.find({
      where: [
        ...(ids.length ? [{ id: In(ids), companyId, status: UserStatus.ACTIVE }] : []),
        { username: In(refs), companyId, status: UserStatus.ACTIVE },
      ],
    });
    const found = new Set(direct.flatMap((u) => [u.id, u.username]));
    const roleRefs = refs.filter((r) => !found.has(r));
    const roleUserIds: string[] = [];
    for (const role of roleRefs) {
      const holders = await findUsersInRoles(this.dataSource, [role], companyId);
      if (holders.length) {
        roles.add(role.toUpperCase());
        roleUserIds.push(...holders);
      }
    }
    const extra = roleUserIds.length
      ? await this.users.find({ where: { id: In([...new Set(roleUserIds)]), status: UserStatus.ACTIVE } })
      : [];
    const all = new Map<string, User>();
    [...direct, ...extra].forEach((u) => all.set(u.id, u));
    return { users: [...all.values()], roles };
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
