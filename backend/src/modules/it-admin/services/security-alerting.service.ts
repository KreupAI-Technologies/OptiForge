import { Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThan, MoreThan, Not, Repository } from 'typeorm';
import { SECURITY_SIGNAL, SecuritySignal } from '../../../common/security/security-signal';
import { runAsCompany } from '../../../common/tenancy/tenant-context';
import { AlertRule } from '../entities/alert-rule.entity';
import { SecurityAlert } from '../entities/security-alert.entity';
import { SecuritySignalRecord } from '../entities/security-signal.entity';
import { User, UserStatus } from '../entities/user.entity';
import { UserSession } from '../entities/user-session.entity';
import { findUsersInRoles } from '../../workflow/services/role-members';
import { NotificationService } from '../../notifications/services/notification.service';
import { MailTransportService } from './mail-transport.service';
import {
  DetectorDef,
  EffectiveRule,
  alertText,
  cooldownMinutes,
  detectorsFor,
  effectiveRule,
  subjectOf,
} from './security-detectors';

/** Signals older than this are deleted (longer than any rule window). */
const SIGNAL_RETENTION_HOURS = 48;
const OPEN_STATUSES = ['new', 'investigating'];

/**
 * Turns security signals into security alerts: records each signal for its
 * company, runs the company's enabled rules for that signal, and raises an
 * alert (or folds a repeat into the open one) and tells the company's
 * administrators.
 */
@Injectable()
export class SecurityAlertingService {
  private readonly logger = new Logger(SecurityAlertingService.name);

  constructor(
    @InjectRepository(SecuritySignalRecord)
    private readonly signals: Repository<SecuritySignalRecord>,
    @InjectRepository(SecurityAlert) private readonly alerts: Repository<SecurityAlert>,
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly moduleRef: ModuleRef,
    @Optional() private readonly mail?: MailTransportService,
  ) {}

  @OnEvent(SECURITY_SIGNAL, { async: true })
  async onSignal(signal: SecuritySignal): Promise<void> {
    const companyId = signal?.companyId;
    if (!companyId) return;
    try {
      await runAsCompany(companyId, 'security-alerts', () => this.handle({ ...signal, companyId }));
    } catch (err) {
      // Alerting must never break sign-in or the request that raised the signal.
      this.logger.error(`Security signal ${signal.kind} not processed: ${(err as Error).message}`);
    }
  }

  /** Records the signal and raises what the company's rules say. Returns the alerts touched. */
  async handle(signal: SecuritySignal & { companyId: string }): Promise<SecurityAlert[]> {
    await this.signals.insert({
      companyId: signal.companyId,
      kind: signal.kind,
      userId: signal.userId ?? null,
      ip: signal.ip ? String(signal.ip).slice(0, 100) : null,
    });
    if (Math.random() < 0.02) {
      await this.signals.delete({
        createdAt: LessThan(new Date(Date.now() - SIGNAL_RETENTION_HOURS * 3_600_000)),
      });
    }

    const defs = detectorsFor(signal);
    if (!defs.length) return [];
    const rows = await this.rules.find({
      where: { companyId: signal.companyId, detector: In(defs.map((d) => d.key)) },
    });
    const touched: SecurityAlert[] = [];
    for (const def of defs) {
      const rule = effectiveRule(
        def,
        rows.find((r) => r.detector === def.key),
      );
      if (!rule.enabled) continue;
      const count = await this.measure(def, rule, signal);
      if (count === false) continue;
      touched.push(await this.raise(def, rule, signal, count));
    }
    return touched;
  }

  /** false = the rule is not met; otherwise the count the alert quotes (null when not counted). */
  private async measure(
    def: DetectorDef,
    rule: EffectiveRule,
    s: SecuritySignal & { companyId: string },
  ): Promise<number | null | false> {
    if (def.key === 'new_network_signin') {
      if (!s.ip || !s.userId) return false;
      const since = new Date(Date.now() - 90 * 86_400_000);
      const sessions = await this.dataSource.getRepository(UserSession).find({
        where: { userId: s.userId, createdAt: MoreThan(since) },
        select: ['id', 'ipAddress', 'sessionToken'],
        order: { createdAt: 'DESC' },
        take: 500,
      });
      const earlier = sessions.filter((x) => x.sessionToken !== s.detail?.sid);
      // A user's very first sign-in is not "new" in any useful sense.
      if (!earlier.length) return false;
      return earlier.some((x) => x.ipAddress === s.ip) ? false : null;
    }
    if (!def.counted) return null;
    const field = def.counted.by;
    const value = field === 'ip' ? s.ip : s.userId;
    if (!value) return false;
    const since = new Date(Date.now() - (rule.windowMinutes ?? def.counted.windowMinutes) * 60_000);
    const qb = this.signals
      .createQueryBuilder('s')
      .where('s.companyId = :companyId', { companyId: s.companyId })
      .andWhere('s.kind = :kind', { kind: def.signal })
      .andWhere('s.createdAt > :since', { since })
      .andWhere(field === 'ip' ? 's.ip = :value' : 's.userId = :value', { value });
    const count = def.counted.distinct
      ? Number(
          (await qb.select('COUNT(DISTINCT s.userId)', 'n').getRawOne<{ n: string }>())?.n ?? 0,
        )
      : await qb.getCount();
    return count >= (rule.threshold ?? def.counted.threshold) ? count : false;
  }

  private async raise(
    def: DetectorDef,
    rule: EffectiveRule,
    s: SecuritySignal & { companyId: string },
    count: number | null,
  ): Promise<SecurityAlert> {
    const subject = subjectOf(def, s);
    const { title, description } = alertText(def, s, count, rule);
    const now = new Date();
    const open = await this.alerts.findOne({
      where: {
        companyId: s.companyId,
        type: def.key,
        subject,
        status: In(OPEN_STATUSES),
        createdAt: MoreThan(new Date(now.getTime() - cooldownMinutes(rule) * 60_000)),
      },
      order: { createdAt: 'DESC' },
    });
    if (open) {
      open.occurrences = (open.occurrences ?? 1) + 1;
      open.lastSeenAt = now;
      open.title = title;
      open.description = description;
      if (s.ip) open.ipAddress = s.ip;
      return this.alerts.save(open);
    }
    // An address-wide alert is about the address, not the last account tried.
    const aboutUser = def.counted?.by !== 'ip';
    const alert = await this.alerts.save(
      this.alerts.create({
        companyId: s.companyId,
        type: def.key,
        severity: rule.severity,
        title,
        description,
        timestamp: now.toISOString(),
        source: def.name,
        ipAddress: s.ip ?? undefined,
        userId: aboutUser ? (s.userId ?? undefined) : undefined,
        userName: aboutUser ? (s.username ?? undefined) : undefined,
        status: 'new',
        subject,
        occurrences: 1,
        lastSeenAt: now,
        details: { ...(s.detail ?? {}), count },
      }),
    );
    await this.notify(alert, rule).catch((err) =>
      this.logger.warn(`Alert ${alert.id}: notification failed: ${(err as Error).message}`),
    );
    return alert;
  }

  /** Company administrators (ADMIN role) and the rule's extra addresses. */
  async notify(
    alert: SecurityAlert,
    rule: EffectiveRule,
  ): Promise<{ inApp: number; emails: number }> {
    let admins: User[] = [];
    if (rule.notifyAdmins) {
      const ids = await findUsersInRoles(this.dataSource, ['ADMIN'], alert.companyId);
      admins = ids.length
        ? await this.users.find({
            where: { id: In(ids), status: UserStatus.ACTIVE, isSystemAdmin: Not(true) },
          })
        : [];
    }
    const subject = `[${alert.severity.toUpperCase()}] Security alert: ${alert.title}`;
    let inApp = 0;
    if (rule.notifyInApp && admins.length) {
      const notifications = this.notifications();
      for (const u of admins) {
        if (!notifications) break;
        await notifications.createNotification({
          userId: u.id,
          type: 'security_alert',
          title: subject,
          message: alert.description,
          priority: alert.severity === 'critical' || alert.severity === 'high' ? 'urgent' : 'info',
          actionUrl: '/it-admin/security/alerts',
          metadata: { alertId: alert.id, type: alert.type },
        });
        inApp++;
      }
    }
    const addresses = [
      ...new Set(
        [...admins.map((u) => u.email), ...rule.notifyEmails]
          .filter(Boolean)
          .map((e) => e.toLowerCase()),
      ),
    ];
    let emails = 0;
    if (this.mail) {
      const text = `${alert.description}\n\nRule: ${alert.source}\nSeverity: ${alert.severity}\nTime: ${alert.timestamp}\n\nReview it under IT Admin > Security > Alerts.`;
      for (const to of addresses) {
        const result = await this.mail.send(
          { to, subject, text, html: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>` },
          'security-alert',
        );
        if (result.status === 'sent') emails++;
      }
    }
    return { inApp, emails };
  }

  private notifications(): NotificationService | null {
    try {
      return this.moduleRef.get(NotificationService, { strict: false });
    } catch {
      return null;
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}
