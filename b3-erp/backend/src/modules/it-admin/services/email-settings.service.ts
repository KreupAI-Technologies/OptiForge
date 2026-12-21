import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { resolveOutboundHost } from '../../../common/net/outbound-host';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { escapeHtml } from '../../../common/utils/html-escape';
import { EmailLog } from '../entities/email-log.entity';
import { EmailSettings, SmtpSecurity } from '../entities/email-settings.entity';
import { MailTransportService } from './mail-transport.service';

const SECURITY: SmtpSecurity[] = ['starttls', 'ssl', 'none'];
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const HOST = /^[a-z0-9.-]+$/i;

export interface EmailSettingsInput {
  sendingEnabled?: boolean;
  useOwnServer?: boolean;
  host?: string | null;
  port?: number;
  security?: SmtpSecurity;
  username?: string | null;
  /** Omitted or empty = keep the saved password; `clearPassword` removes it. */
  password?: string | null;
  clearPassword?: boolean;
  fromName?: string | null;
  fromEmail?: string | null;
  replyTo?: string | null;
}

export interface EmailSettingsView {
  companyId: string;
  sendingEnabled: boolean;
  useOwnServer: boolean;
  host: string | null;
  port: number;
  security: SmtpSecurity;
  username: string | null;
  hasPassword: boolean;
  fromName: string | null;
  fromEmail: string | null;
  replyTo: string | null;
  updatedBy: string | null;
  updatedAt: string | null;
  platform: { configured: boolean; from: string };
}

function trimOrNull(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
}

/**
 * Problems with a settings payload, as messages a person can act on.
 * Exported for tests.
 */
export function emailSettingsProblems(
  s: Pick<
    EmailSettings,
    'useOwnServer' | 'host' | 'port' | 'security' | 'fromEmail' | 'replyTo' | 'username'
  > & { hasPassword: boolean },
): string[] {
  const problems: string[] = [];
  if (s.fromEmail && !EMAIL.test(s.fromEmail)) problems.push('Sender email is not a valid address');
  if (s.replyTo && !EMAIL.test(s.replyTo)) problems.push('Reply-to is not a valid address');
  if (!SECURITY.includes(s.security)) problems.push('Encryption must be STARTTLS, SSL or none');
  if (!Number.isInteger(s.port) || s.port < 1 || s.port > 65535)
    problems.push('Port must be between 1 and 65535');
  if (s.useOwnServer) {
    if (!s.host) problems.push('SMTP host is required to use your own server');
    else if (!HOST.test(s.host)) problems.push('SMTP host must be a host name or IP address');
    if (!s.fromEmail) problems.push('Sender email is required to use your own server');
    if (s.username && !s.hasPassword) problems.push('Enter the SMTP password for this username');
  }
  return problems;
}

@Injectable()
export class EmailSettingsService {
  constructor(
    @InjectRepository(EmailSettings) private readonly settingsRepo: Repository<EmailSettings>,
    @InjectRepository(EmailLog) private readonly logRepo: Repository<EmailLog>,
    private readonly mail: MailTransportService,
  ) {}

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id)
      throw new ForbiddenException('Pick a company first: email settings belong to a company');
    return id;
  }

  private view(companyId: string, row: EmailSettings | null): EmailSettingsView {
    const platform = this.mail.platformTarget();
    return {
      companyId,
      sendingEnabled: row?.sendingEnabled ?? true,
      useOwnServer: row?.useOwnServer ?? false,
      host: row?.host ?? null,
      port: row?.port ?? 587,
      security: row?.security ?? 'starttls',
      username: row?.username ?? null,
      hasPassword: Boolean(row?.passwordSealed),
      fromName: row?.fromName ?? null,
      fromEmail: row?.fromEmail ?? null,
      replyTo: row?.replyTo ?? null,
      updatedBy: row?.updatedBy ?? null,
      updatedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : null,
      platform: { configured: this.mail.platformConfigured(), from: platform.from },
    };
  }

  async getSettings(): Promise<EmailSettingsView> {
    const companyId = this.companyId();
    return this.view(companyId, await this.settingsRepo.findOne({ where: { companyId } }));
  }

  /** Applies `input` over the saved row (or defaults) without saving. */
  private async merged(companyId: string, input: EmailSettingsInput): Promise<EmailSettings> {
    const existing = await this.settingsRepo.findOne({ where: { companyId } });
    const row =
      existing ??
      this.settingsRepo.create({
        companyId,
        sendingEnabled: true,
        useOwnServer: false,
        port: 587,
        security: 'starttls',
      });
    if (input.sendingEnabled !== undefined) row.sendingEnabled = Boolean(input.sendingEnabled);
    if (input.useOwnServer !== undefined) row.useOwnServer = Boolean(input.useOwnServer);
    if (input.host !== undefined) row.host = trimOrNull(input.host, 255)?.toLowerCase() ?? null;
    if (input.port !== undefined) row.port = Number(input.port);
    if (input.security !== undefined) row.security = input.security;
    if (input.username !== undefined) row.username = trimOrNull(input.username, 255);
    if (input.fromName !== undefined) row.fromName = trimOrNull(input.fromName, 120);
    if (input.fromEmail !== undefined) row.fromEmail = trimOrNull(input.fromEmail, 255);
    if (input.replyTo !== undefined) row.replyTo = trimOrNull(input.replyTo, 255);
    if (input.clearPassword) row.passwordSealed = null;
    if (typeof input.password === 'string' && input.password.length > 0) {
      if (input.password.length > 500) throw new BadRequestException('Password is too long');
      row.passwordSealed = this.mail.seal(input.password);
    }
    const problems = emailSettingsProblems({ ...row, hasPassword: Boolean(row.passwordSealed) });
    if (problems.length) throw new BadRequestException(problems.join('; '));
    if (row.useOwnServer && row.host) await resolveOutboundHost(row.host);
    return row;
  }

  async saveSettings(input: EmailSettingsInput): Promise<EmailSettingsView> {
    const companyId = this.companyId();
    const row = await this.merged(companyId, input ?? {});
    row.updatedBy = TenantContext.current()?.userId ?? null;
    const saved = await this.settingsRepo.save(row);
    return this.view(companyId, saved);
  }

  /**
   * Really sends a test email, through the settings on screen (unsaved changes
   * included, so a server can be tried before saving) and logs the result.
   */
  async sendTest(input: {
    toAddress?: string;
    settings?: EmailSettingsInput;
  }): Promise<{ success: boolean; message: string; server: string }> {
    const companyId = this.companyId();
    const to = (input?.toAddress ?? '').trim();
    if (!EMAIL.test(to)) throw new BadRequestException('Enter a valid recipient address');
    const draft = await this.merged(companyId, input?.settings ?? {});
    const who = TenantContext.current()?.username ?? 'an administrator';
    const mail = {
      to,
      subject: 'OptiForge test email',
      html: `<p>This is a test email sent by ${escapeHtml(who)} from the email settings page.</p><p>If you can read it, outgoing mail works.</p>`,
      text: `This is a test email sent by ${who} from the email settings page. If you can read it, outgoing mail works.`,
    };
    const result = await this.mail.deliver(draft, mail);
    await this.logRepo.insert({
      companyId,
      toAddress: to,
      subject: mail.subject,
      kind: 'test',
      status: result.status,
      server: result.server,
      messageId: result.messageId ?? null,
      error: result.error ?? null,
      attachmentCount: 0,
    });
    const via =
      result.server === 'company' ? `your server ${draft.host}` : 'the platform mail server';
    return {
      success: result.status === 'sent',
      server: result.server,
      message:
        result.status === 'sent'
          ? `Test email sent to ${to} via ${via}.`
          : `Sending via ${via} failed: ${result.error}`,
    };
  }

  /** Delivery figures from the email log of the signed-in company. */
  async stats(): Promise<{
    sent24h: number;
    sentThisMonth: number;
    failed: number;
    skipped: number;
    deliveryRate: number;
  }> {
    const companyId = this.companyId();
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const rows: { status: string; recent: string; total: string }[] = await this.logRepo
      .createQueryBuilder('l')
      .select('l.status', 'status')
      .addSelect('COUNT(*) FILTER (WHERE l.createdAt >= :dayAgo)', 'recent')
      .addSelect('COUNT(*)', 'total')
      .where('l.companyId = :companyId', { companyId })
      .andWhere('l.createdAt >= :monthStart', { monthStart })
      .andWhere("l.kind <> 'test'")
      .setParameter('dayAgo', dayAgo)
      .groupBy('l.status')
      .getRawMany();
    const by = (s: string) => rows.find((r) => r.status === s);
    const sentThisMonth = Number(by('sent')?.total ?? 0);
    const failed = Number(by('failed')?.total ?? 0);
    const attempted = sentThisMonth + failed;
    return {
      sent24h: Number(by('sent')?.recent ?? 0),
      sentThisMonth,
      failed,
      skipped: Number(by('skipped')?.total ?? 0),
      deliveryRate: attempted ? Math.round((sentThisMonth / attempted) * 1000) / 10 : 0,
    };
  }

  async recent(opts: { status?: string; limit?: number }): Promise<EmailLog[]> {
    const companyId = this.companyId();
    const take = Math.min(Math.max(Number(opts.limit) || 50, 1), 200);
    const where: Record<string, unknown> = { companyId };
    if (opts.status && ['sent', 'failed', 'skipped'].includes(opts.status))
      where.status = opts.status;
    return this.logRepo.find({ where, order: { createdAt: 'DESC' }, take });
  }
}
