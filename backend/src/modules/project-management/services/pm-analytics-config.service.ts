import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { PmAnalyticsConfigEntity } from '../entities/pm-analytics-config.entity';
import { PmAnalyticsService } from './pm-analytics.service';
import { EmailService } from '../../notifications/services/email.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { SaveAnalyticsConfigDto, ShareAnalyticsDto } from '../dto/pm-analytics-config.dto';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

const actor = () =>
  TenantContext.current()?.username ?? TenantContext.current()?.userId ?? 'system';
const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;');

export function nextRun(frequency: string | null | undefined, from = new Date()): Date {
  const d = new Date(from);
  if (frequency === 'daily') d.setDate(d.getDate() + 1);
  else if (frequency === 'monthly') d.setMonth(d.getMonth() + 1);
  else if (frequency === 'quarterly') d.setMonth(d.getMonth() + 3);
  else d.setDate(d.getDate() + 7);
  return d;
}

/**
 * Saved analytics settings plus the email side of the analytics page: share
 * the current summary now, or on a schedule (checked hourly, each schedule run
 * inside its own company).
 */
@Injectable()
export class PmAnalyticsConfigService {
  private readonly logger = new Logger(PmAnalyticsConfigService.name);

  constructor(
    @InjectRepository(PmAnalyticsConfigEntity)
    private readonly repo: Repository<PmAnalyticsConfigEntity>,
    private readonly analytics: PmAnalyticsService,
    @Optional() private readonly email?: EmailService,
  ) {}

  list(kind?: string) {
    return this.repo.find({ where: kind ? { kind } : {}, order: { updatedAt: 'DESC' } });
  }

  async findOne(id: string) {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Analytics setting ${id} not found`);
    return row;
  }

  async save(input: SaveAnalyticsConfigDto, id?: string) {
    if (!input.name?.trim()) throw new BadRequestException('Name it');
    if (input.kind === 'schedule' && !input.recipients?.length) {
      throw new BadRequestException('Add at least one recipient for the schedule');
    }
    const row = id ? await this.findOne(id) : this.repo.create({ createdBy: actor() });
    Object.assign(row, {
      kind: input.kind,
      name: input.name.trim(),
      config: input.config ?? row.config ?? null,
      recipients: input.recipients ?? row.recipients ?? null,
      frequency: input.kind === 'schedule' ? (input.frequency ?? 'weekly') : null,
      isActive: input.isActive ?? row.isActive ?? true,
    });
    if (row.kind === 'schedule' && (!row.nextRunAt || input.frequency))
      row.nextRunAt = nextRun(row.frequency);
    return this.repo.save(row);
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  /** The analytics summary as an email body (HTML) and CSV text. */
  async render(title: string, message?: string) {
    const s: any = await this.analytics.getSummary();
    const m = s.metrics ?? {};
    const rows: Array<[string, unknown]> = [
      ['Total projects', m.totalProjects],
      ['Active projects', m.activeProjects],
      ['Completed projects', m.completedProjects],
      ['Delayed / on hold', m.delayedProjects],
      ['Total budget', m.totalRevenue],
      ['Profit margin %', m.profitMargin],
      ['On-time delivery %', m.onTimeDelivery],
    ];
    const types: any[] = s.projectTypeMetrics ?? [];
    const csv = [
      'Metric,Value',
      ...rows.map(([k, v]) => `${k},${v ?? 0}`),
      '',
      'Project type,Projects,Budget,Cost',
      ...types.map(
        (t) => `"${String(t.type).replace(/"/g, '""')}",${t.count},${t.revenue},${t.cost}`,
      ),
    ].join('\n');
    const html =
      `<h3>${esc(title)}</h3>${message ? `<p>${esc(message).replace(/\n/g, '<br/>')}</p>` : ''}` +
      `<table border="1" cellpadding="4" cellspacing="0">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v ?? 0)}</td></tr>`).join('')}</table>` +
      (types.length
        ? `<p>By project type</p><table border="1" cellpadding="4" cellspacing="0"><tr><th>Type</th><th>Projects</th><th>Budget</th><th>Cost</th></tr>${types
            .map(
              (t) =>
                `<tr><td>${esc(t.type)}</td><td>${t.count}</td><td>${t.revenue}</td><td>${t.cost}</td></tr>`,
            )
            .join('')}</table>`
        : '');
    return { html, csv };
  }

  private async send(recipients: string[], subject: string, message?: string) {
    const { html, csv } = await this.render(subject, message);
    const sent: string[] = [];
    const failed: string[] = [];
    for (const to of recipients) {
      const ok = this.email ? await this.email.sendMail(to, subject, html, csv) : false;
      (ok ? sent : failed).push(to);
    }
    return { sent, failed };
  }

  share(input: ShareAnalyticsDto) {
    if (!input.recipients?.length) throw new BadRequestException('Add at least one recipient');
    return this.send(input.recipients, `Project analytics shared by ${actor()}`, input.message);
  }

  /** Sends one schedule now and moves its next run on. */
  async runSchedule(row: PmAnalyticsConfigEntity) {
    const res = await this.send(row.recipients ?? [], `Scheduled report: ${row.name}`);
    row.lastRunAt = new Date();
    row.nextRunAt = nextRun(row.frequency, row.lastRunAt);
    await this.repo.save(row);
    return res;
  }

  async runNow(id: string) {
    const row = await this.findOne(id);
    if (row.kind !== 'schedule') throw new BadRequestException('Only a schedule can be run');
    return this.runSchedule(row);
  }

  @Cron(CronExpression.EVERY_HOUR)
  @RunOncePerSchedule('project-management.runDue')
  async runDue(): Promise<void> {
    let due: PmAnalyticsConfigEntity[] = [];
    try {
      due = await this.repo.find({
        where: { kind: 'schedule', isActive: true, nextRunAt: LessThanOrEqual(new Date()) },
        take: 100,
      });
    } catch (e) {
      this.logger.error(`Analytics schedule scan failed: ${(e as Error).message}`);
      return;
    }
    for (const row of due) {
      try {
        await TenantContext.run(
          {
            companyId: row.companyId,
            userId: row.createdBy ?? 'system',
            username: row.createdBy ?? 'system',
            isSystemAdmin: false,
          },
          () => this.runSchedule(row),
        );
      } catch (e) {
        this.logger.error(`Analytics schedule ${row.id} failed: ${(e as Error).message}`);
      }
    }
  }
}
