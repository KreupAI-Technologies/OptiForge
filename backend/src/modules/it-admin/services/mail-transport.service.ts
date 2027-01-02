import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as nodemailer from 'nodemailer';
import { Repository } from 'typeorm';
import { SecretBox } from '../../auth/mfa/secret-box';
import { resolveOutboundHost } from '../../../common/net/outbound-host';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { EmailLog, EmailLogServer } from '../entities/email-log.entity';
import { EmailSettings, SmtpSecurity } from '../entities/email-settings.entity';

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}

export interface MailResult {
  status: 'sent' | 'failed' | 'skipped';
  server: EmailLogServer;
  messageId?: string;
  error?: string;
}

/** The SMTP connection a company's mail goes through. */
export interface SmtpTarget {
  server: EmailLogServer;
  host: string;
  port: number;
  security: SmtpSecurity;
  username?: string | null;
  password?: string | null;
  from: string;
  replyTo?: string | null;
  /**
   * STARTTLS must succeed (default for company servers). The platform server
   * keeps nodemailer's opportunistic upgrade unless SMTP_REQUIRE_TLS=true.
   */
  requireTls?: boolean;
}

export const NO_MAIL_SERVER =
  'No email server is set up (SMTP_HOST, or your own server under Email settings)';
const SEND_TIMEOUT_MS = 20_000;

export function smtpTransportOptions(target: SmtpTarget, connectTo = target.host): any {
  return {
    host: connectTo,
    port: target.port,
    secure: target.security === 'ssl',
    requireTLS: target.security === 'starttls' && target.requireTls !== false,
    ignoreTLS: target.security === 'none',
    // Connecting to a pinned address still checks the certificate against the name.
    tls: { servername: target.host },
    auth: target.username ? { user: target.username, pass: target.password ?? '' } : undefined,
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: SEND_TIMEOUT_MS,
  };
}

export function formatFrom(name: string | null | undefined, email: string): string {
  const clean = (name ?? '').replace(/["\r\n<>]/g, '').trim();
  return clean ? `"${clean}" <${email}>` : email;
}

/**
 * Sends every outgoing email. A company with its own SMTP server configured
 * sends through it (the host must resolve to a public address, as for
 * webhooks); everyone else goes through the platform server (SMTP_* env).
 * Each attempt is written to it_email_log.
 */
@Injectable()
export class MailTransportService {
  private readonly logger = new Logger(MailTransportService.name);
  private readonly box: SecretBox;
  private platformTransport?: nodemailer.Transporter;

  constructor(
    @InjectRepository(EmailSettings) private readonly settingsRepo: Repository<EmailSettings>,
    @InjectRepository(EmailLog) private readonly logRepo: Repository<EmailLog>,
    private readonly config: ConfigService,
  ) {
    this.box = new SecretBox({
      encryptionKey: this.config.get<string>('MFA_ENCRYPTION_KEY') || undefined,
      fallbackSecret: this.config.get<string>('JWT_SECRET') || 'optiforge-dev-secret',
      purpose: 'smtp-password',
    });
  }

  seal(password: string): string {
    return this.box.seal(password);
  }

  platformTarget(): SmtpTarget {
    const env = (k: string) => this.config.get<string>(k) ?? process.env[k];
    const port = parseInt(env('SMTP_PORT') || '587', 10);
    const secure = env('SMTP_SECURE') === 'true';
    return {
      server: 'platform',
      host: env('SMTP_HOST') || 'smtp.gmail.com',
      port,
      security: secure ? 'ssl' : 'starttls',
      username: env('SMTP_USER') || null,
      password: env('SMTP_PASSWORD') || null,
      from: env('SMTP_FROM') || '"ERP System" <noreply@erp.com>',
      requireTls: env('SMTP_REQUIRE_TLS') === 'true',
    };
  }

  /** Whether the platform server has at least a host configured. */
  platformConfigured(): boolean {
    return Boolean(this.config.get<string>('SMTP_HOST') ?? process.env.SMTP_HOST);
  }

  private hasServer(settings: EmailSettings | null): boolean {
    return Boolean(settings?.useOwnServer && settings.host) || this.platformConfigured();
  }

  /** Whether mail of the current company can go out at all (a server, and sending not turned off). */
  async canSend(): Promise<boolean> {
    const settings = await this.settingsFor(TenantContext.companyId());
    return settings?.sendingEnabled !== false && this.hasServer(settings);
  }

  async settingsFor(companyId: string | undefined): Promise<EmailSettings | null> {
    if (!companyId) return null;
    return this.settingsRepo.findOne({ where: { companyId } });
  }

  /** Where a company's mail goes, from its saved settings (or the platform). */
  targetFrom(settings: EmailSettings | null): SmtpTarget {
    const platform = this.platformTarget();
    if (!settings?.useOwnServer || !settings.host) {
      if (settings?.fromEmail) {
        // A company may still set its display name and reply-to on platform mail;
        // the sender address stays the platform's so SPF/DKIM keep passing.
        const platformAddress = /<([^>]+)>/.exec(platform.from)?.[1] ?? platform.from;
        return {
          ...platform,
          from: formatFrom(settings.fromName, platformAddress),
          replyTo: settings.replyTo || settings.fromEmail,
        };
      }
      return { ...platform, replyTo: settings?.replyTo };
    }
    let password: string | null = null;
    if (settings.passwordSealed) {
      try {
        password = this.box.open(settings.passwordSealed);
      } catch {
        throw new Error(
          'The saved SMTP password can no longer be decrypted (encryption key changed): enter it again',
        );
      }
    }
    return {
      server: 'company',
      host: settings.host,
      port: settings.port,
      security: settings.security,
      username: settings.username,
      password,
      from: formatFrom(
        settings.fromName,
        settings.fromEmail || settings.username || `noreply@${settings.host}`,
      ),
      replyTo: settings.replyTo,
    };
  }

  /** Sends one email as the current company and logs it. Never throws. */
  async send(mail: OutgoingMail, kind = 'transactional'): Promise<MailResult> {
    const companyId = TenantContext.companyId();
    let result: MailResult;
    let settings: EmailSettings | null = null;
    try {
      settings = await this.settingsFor(companyId);
    } catch (err) {
      this.logger.warn(`Could not read email settings: ${(err as Error).message}`);
    }
    if (settings && !settings.sendingEnabled) {
      result = {
        status: 'skipped',
        server: settings.useOwnServer ? 'company' : 'platform',
        error: 'Email sending is turned off for this company',
      };
    } else {
      result = await this.deliver(settings, mail);
    }
    await this.log(companyId ?? null, mail, kind, result);
    return result;
  }

  /** Sends through explicit settings (used by the settings page's test). */
  async deliver(settings: EmailSettings | null, mail: OutgoingMail): Promise<MailResult> {
    if (!this.hasServer(settings)) {
      return { status: 'skipped', server: 'platform', error: NO_MAIL_SERVER };
    }
    let server: EmailLogServer = settings?.useOwnServer && settings.host ? 'company' : 'platform';
    try {
      const target = this.targetFrom(settings);
      server = target.server;
      const transport = await this.transportFor(target);
      const info = await transport.sendMail({
        from: target.from,
        replyTo: target.replyTo || undefined,
        to: mail.to,
        subject: mail.subject,
        html: mail.html,
        text: mail.text,
        ...(mail.attachments?.length ? { attachments: mail.attachments } : {}),
      });
      if (target.server === 'company') transport.close();
      return { status: 'sent', server, messageId: info?.messageId };
    } catch (err) {
      const error = (err as Error)?.message || String(err);
      this.logger.error(`Email to ${mail.to} failed (${server}): ${error}`);
      return { status: 'failed', server, error };
    }
  }

  private async transportFor(target: SmtpTarget): Promise<nodemailer.Transporter> {
    if (target.server === 'platform') {
      // The operator's own server: trusted, and reused across sends.
      this.platformTransport ??= nodemailer.createTransport(smtpTransportOptions(target));
      return this.platformTransport;
    }
    // A tenant-supplied host: refuse private/internal addresses and connect to
    // the address that was checked, so DNS can't be switched in between.
    const address = await resolveOutboundHost(target.host);
    return nodemailer.createTransport(smtpTransportOptions(target, address));
  }

  private async log(
    companyId: string | null,
    mail: OutgoingMail,
    kind: string,
    result: MailResult,
  ): Promise<void> {
    try {
      await this.logRepo.insert({
        companyId,
        toAddress: mail.to.slice(0, 1000),
        subject: (mail.subject || '').slice(0, 500),
        kind,
        status: result.status,
        server: result.server,
        messageId: result.messageId?.slice(0, 255) ?? null,
        error: result.error ?? null,
        attachmentCount: mail.attachments?.length ?? 0,
      });
    } catch (err) {
      this.logger.warn(`Could not log email: ${(err as Error).message}`);
    }
  }
}
