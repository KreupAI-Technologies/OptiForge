import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  contentTypeFor,
  fileExtensionFor,
  normalizeFormat,
  renderReport,
  ReportDefinition,
  safeFileName,
} from '../../../common/utils/report-render.util';
import { EmailService } from '../../notifications/services/email.service';
import { SupportReportSchedule } from '../entities/support-report-schedule.entity';
import { SupportAnalyticsService } from './support-analytics.service';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

export const SCHEDULE_FREQUENCIES = ['daily', 'weekly', 'monthly', 'quarterly'] as const;
/** Index = Date.getUTCDay(). */
export const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
export const EMAIL_RE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type Timing = Pick<SupportReportSchedule, 'frequency' | 'dayOfWeek' | 'time'>;

function hm(time?: string | null): [number, number] {
  const t = time && TIME_RE.test(time) ? time : '09:00';
  return [Number(t.slice(0, 2)), Number(t.slice(3, 5))];
}

/**
 * The first send time strictly after `after` (UTC): daily at `time`; weekly on
 * `dayOfWeek` (default Monday); monthly on the 1st; quarterly on the 1st of
 * Jan/Apr/Jul/Oct. Null for a frequency the sender does not know.
 */
export function nextRunAfter(s: Timing, after: Date): Date | null {
  const [h, m] = hm(s.time);
  const y = after.getUTCFullYear();
  const mo = after.getUTCMonth();
  const d = after.getUTCDate();
  switch (s.frequency) {
    case 'daily': {
      const c = new Date(Date.UTC(y, mo, d, h, m));
      if (c <= after) c.setUTCDate(c.getUTCDate() + 1);
      return c;
    }
    case 'weekly': {
      const idx = WEEKDAYS.indexOf(
        String(s.dayOfWeek ?? '').toLowerCase() as (typeof WEEKDAYS)[number],
      );
      const dow = idx >= 0 ? idx : 1;
      const c = new Date(Date.UTC(y, mo, d + ((dow - after.getUTCDay() + 7) % 7), h, m));
      if (c <= after) c.setUTCDate(c.getUTCDate() + 7);
      return c;
    }
    case 'monthly': {
      const c = new Date(Date.UTC(y, mo, 1, h, m));
      if (c <= after) c.setUTCMonth(c.getUTCMonth() + 1);
      return c;
    }
    case 'quarterly': {
      const c = new Date(Date.UTC(y, mo - (mo % 3), 1, h, m));
      while (c <= after) c.setUTCMonth(c.getUTCMonth() + 3);
      return c;
    }
    default:
      return null;
  }
}

/** The reporting period a send at `end` covers: the frequency's length up to `end`. */
export function periodEnding(frequency: string, end: Date): { from: Date; to: Date } {
  const from = new Date(end);
  if (frequency === 'daily') from.setUTCDate(from.getUTCDate() - 1);
  else if (frequency === 'monthly') from.setUTCMonth(from.getUTCMonth() - 1);
  else if (frequency === 'quarterly') from.setUTCMonth(from.getUTCMonth() - 3);
  else from.setUTCDate(from.getUTCDate() - 7);
  return { from, to: new Date(end) };
}

export interface ReportRunOutcome {
  status: 'success' | 'partial' | 'failed';
  error: string | null;
  rows: number | null;
  delivered: number;
  recipients: number;
}

const escapeHtml = (v: unknown) =>
  (v === null || v === undefined ? '' : String(v))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Sends support scheduled reports. Every 10 minutes it finds active schedules
 * whose next run has passed, claims each one atomically (a conditional update
 * on the slot it was due at, so only one instance sends a period), renders the
 * report from the company's tickets in the schedule's format and emails it as
 * an attachment. The outcome is recorded on the schedule.
 */
@Injectable()
export class SupportReportSenderService {
  private readonly logger = new Logger(SupportReportSenderService.name);

  constructor(
    @InjectRepository(SupportReportSchedule)
    private readonly repo: Repository<SupportReportSchedule>,
    private readonly analytics: SupportAnalyticsService,
    private readonly email: EmailService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  @RunOncePerSchedule('support.runDue')
  async runDue(now = new Date()): Promise<number> {
    let due: SupportReportSchedule[];
    try {
      due = await this.repo.find({
        where: [
          { isActive: true, nextRunAt: LessThanOrEqual(now) },
          { isActive: true, nextRunAt: IsNull() },
        ],
        order: { nextRunAt: 'ASC' },
        take: 200,
      });
    } catch (err) {
      this.logger.error(`Support report scan failed: ${(err as Error)?.message}`);
      return 0;
    }
    let sent = 0;
    for (const s of due) {
      // A schedule with no company would read every company's tickets: never run it.
      if (!s.companyId) continue;
      await TenantContext.run(
        {
          companyId: s.companyId,
          userId: 'system',
          username: 'report-scheduler',
          isSystemAdmin: false,
        },
        async () => {
          try {
            const out = await this.runScheduled(s, now);
            if (out && out.delivered > 0) sent += 1;
          } catch (err) {
            this.logger.error(
              `Support report ${s.id} (${s.reportName}) failed: ${(err as Error)?.message}`,
            );
          }
        },
      );
    }
    return sent;
  }

  /**
   * One due schedule, in its company. A schedule that has never been timed
   * gets its first slot without sending. Otherwise the slot is claimed and the
   * period ending at it is sent; missed slots are not replayed.
   * Returns null when nothing was sent (timed, or another instance claimed it).
   */
  async runScheduled(s: SupportReportSchedule, now: Date): Promise<ReportRunOutcome | null> {
    const next = nextRunAfter(s, now);
    if (!next) {
      await this.repo
        .createQueryBuilder()
        .update(SupportReportSchedule)
        .set({
          isActive: false,
          nextRunAt: null as any,
          lastRunStatus: 'failed',
          lastError: `Unknown frequency "${s.frequency}"`,
        })
        .where('id = :id', { id: s.id })
        .execute();
      return null;
    }
    if (!s.nextRunAt) {
      await this.repo
        .createQueryBuilder()
        .update(SupportReportSchedule)
        .set({ nextRunAt: next })
        .where('id = :id', { id: s.id })
        .andWhere('"nextRunAt" IS NULL')
        .execute();
      return null;
    }
    const slot = s.nextRunAt;
    if (!(await this.claim(s.id, slot, next, now))) return null;
    const { from, to } = periodEnding(s.frequency, slot);
    return this.deliver(s, from, to, now);
  }

  /** Moves the schedule from `slot` to `next` only if it is still at `slot`: true for the one caller that did. */
  async claim(id: string, slot: Date, next: Date, now: Date): Promise<boolean> {
    const r = await this.repo
      .createQueryBuilder()
      .update(SupportReportSchedule)
      .set({ nextRunAt: next, lastRunAt: now, lastRunStatus: 'running', lastError: null })
      .where('id = :id', { id })
      .andWhere('"nextRunAt" = :slot', { slot })
      .andWhere('"isActive" = true')
      .execute();
    return (r.affected ?? 0) > 0;
  }

  /** "Run now": sends the period ending now, without moving the schedule. */
  async runNow(
    companyId: string,
    id: string,
  ): Promise<SupportReportSchedule & { outcome: ReportRunOutcome }> {
    const s = await this.repo.findOne({ where: { id, companyId } });
    if (!s) throw new NotFoundException(`Report schedule with ID ${id} not found`);
    const now = new Date();
    await this.repo.update(
      { id: s.id },
      { lastRunAt: now, lastRunStatus: 'running', lastError: null },
    );
    const { from, to } = periodEnding(s.frequency, now);
    const outcome = await this.deliver(s, from, to, now);
    const fresh = await this.repo.findOneOrFail({ where: { id: s.id } });
    return { ...fresh, outcome };
  }

  /** Renders the report for [from, to], emails it, and records how it went. */
  async deliver(
    s: SupportReportSchedule,
    from: Date,
    to: Date,
    now: Date,
  ): Promise<ReportRunOutcome> {
    const recipients = (s.recipients ?? [])
      .map((r) => String(r).trim())
      .filter((r) => EMAIL_RE.test(r));
    let out: ReportRunOutcome = {
      status: 'failed',
      error: null,
      rows: null,
      delivered: 0,
      recipients: recipients.length,
    };
    try {
      if (!recipients.length) throw new Error('The schedule has no valid recipients');
      const table = await this.analytics.reportFor(s.reportType, s.reportName, from, to);
      const def: ReportDefinition = {
        title: table.title || s.reportName,
        subtitle: `${from.toISOString().slice(0, 16).replace('T', ' ')} to ${to.toISOString().slice(0, 16).replace('T', ' ')} UTC`,
        columns: table.columns.map((c) => ({ key: c.key, header: c.header })),
        rows: table.rows,
        generatedAt: now,
      };
      const format = normalizeFormat(s.format);
      const file = await renderReport(def, format);
      const attachment = {
        filename: `${safeFileName(s.reportName)}-${to.toISOString().slice(0, 10)}.${fileExtensionFor(format)}`,
        content: file,
        contentType: contentTypeFor(format),
      };
      const subject = `Support report: ${s.reportName}`;
      const html = this.html(def, table.rows.length, attachment.filename);
      const text = `${def.title}\n${def.subtitle}\n${table.rows.length} row(s). The report is attached (${attachment.filename}).`;
      let delivered = 0;
      for (const to of recipients) {
        if (await this.email.sendMail(to, subject, html, text, [attachment])) delivered += 1;
      }
      out = {
        status: delivered === recipients.length ? 'success' : delivered ? 'partial' : 'failed',
        error:
          delivered === recipients.length
            ? null
            : `${recipients.length - delivered} of ${recipients.length} email(s) could not be sent`,
        rows: table.rows.length,
        delivered,
        recipients: recipients.length,
      };
    } catch (err) {
      out = {
        ...out,
        status: 'failed',
        error: ((err as Error)?.message ?? String(err)).slice(0, 500),
      };
    }
    await this.repo
      .createQueryBuilder()
      .update(SupportReportSchedule)
      .set({
        lastRunAt: now,
        lastRunStatus: out.status,
        lastError: out.error,
        lastRowCount: out.rows,
        lastDeliveredCount: out.delivered,
        runCount: () => '"runCount" + 1',
      })
      .where('id = :id', { id: s.id })
      .execute();
    if (out.status !== 'success')
      this.logger.warn(`Support report ${s.id} ${out.status}: ${out.error}`);
    return out;
  }

  private html(def: ReportDefinition, rows: number, filename: string): string {
    const head = def.columns
      .map(
        (c) =>
          `<th style="text-align:left;padding:4px;border-bottom:1px solid #ccc">${escapeHtml(c.header)}</th>`,
      )
      .join('');
    const body = def.rows
      .slice(0, 50)
      .map(
        (r) =>
          `<tr>${def.columns.map((c) => `<td style="padding:4px">${escapeHtml(r[c.key])}</td>`).join('')}</tr>`,
      )
      .join('');
    const more = rows > 50 ? `<p>Showing 50 of ${rows} rows; the full report is attached.</p>` : '';
    return `<h2>${escapeHtml(def.title)}</h2><p>${escapeHtml(def.subtitle)}</p>
<table style="border-collapse:collapse;font-size:12px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${more}
<p>Attached: ${escapeHtml(filename)}</p>`;
  }
}
