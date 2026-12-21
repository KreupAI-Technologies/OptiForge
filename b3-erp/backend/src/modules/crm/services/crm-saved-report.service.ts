import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { CrmSavedReport } from '../entities/crm-saved-report.entity';
import { Lead } from '../entities/lead.entity';
import { CrmCustomer } from '../entities/crm-customer.entity';
import { ActivityRecord } from '../entities/activity-record.entity';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailService } from '../../notifications/services/email.service';
import { TenantContext } from '../../../common/tenancy';
import { csvCell } from '../../../common/utils/csv.util';
import {
  normalizeDefinition,
  ReportDataSource,
  ReportDefinition,
  ReportResult,
  runReport,
} from '../engines/report-runner.engine';
import { RunOncePerSchedule } from '../../../common/jobs/run-once-per-schedule';

export const REPORT_SCHEDULES = ['daily', 'weekly', 'monthly'] as const;
const MAX_ROWS = 50000;

export function nextScheduledRun(schedule: string | null | undefined, from: Date): Date | null {
  if (!schedule || !(REPORT_SCHEDULES as readonly string[]).includes(schedule)) return null;
  const next = new Date(from);
  if (schedule === 'daily') next.setDate(next.getDate() + 1);
  else if (schedule === 'weekly') next.setDate(next.getDate() + 7);
  else next.setMonth(next.getMonth() + 1);
  return next;
}

export function resultToCsv(result: ReportResult): string {
  const lines = [result.columns.map(csvCell).join(',')];
  for (const row of result.rows) {
    lines.push(
      result.columns
        .map((c) => csvCell(row[c] === null || row[c] === undefined ? '' : String(row[c])))
        .join(','),
    );
  }
  return lines.join('\r\n');
}

// definition is stored as a JSON string; (de)serialize at the boundary.
const serialize = (data: any): any => {
  const out = { ...data };
  if (
    out.definition !== undefined &&
    out.definition !== null &&
    typeof out.definition !== 'string'
  ) {
    out.definition = JSON.stringify(out.definition);
  }
  return out;
};

const deserialize = (row: CrmSavedReport): any => {
  if (!row) return row;
  let definition: any = row.definition;
  if (typeof definition === 'string') {
    try {
      definition = JSON.parse(definition);
    } catch {
      /* leave as-is */
    }
  }
  return { ...row, definition };
};

@Injectable()
export class CrmSavedReportService {
  private readonly logger = new Logger(CrmSavedReportService.name);

  constructor(
    @InjectRepository(CrmSavedReport)
    private readonly repo: Repository<CrmSavedReport>,
    @InjectRepository(Lead)
    private readonly leads: Repository<Lead>,
    @InjectRepository(CrmCustomer)
    private readonly customers: Repository<CrmCustomer>,
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    @InjectRepository(ActivityRecord)
    private readonly activities: Repository<ActivityRecord>,
  ) {}

  /** Checks the definition and schedule before they are stored. */
  private prepare(
    data: Partial<CrmSavedReport>,
    existing?: CrmSavedReport,
  ): Partial<CrmSavedReport> {
    const out: any = serialize(data);
    if (out.definition !== undefined && out.definition !== null) {
      try {
        normalizeDefinition(out.definition, out.module ?? existing?.module);
      } catch (e) {
        throw new BadRequestException((e as Error).message);
      }
    }
    if (out.schedule !== undefined) {
      if (out.schedule === '' || out.schedule === 'none') out.schedule = null;
      if (out.schedule && !(REPORT_SCHEDULES as readonly string[]).includes(out.schedule)) {
        throw new BadRequestException(`Schedule must be one of ${REPORT_SCHEDULES.join(', ')}`);
      }
      if (out.schedule !== (existing?.schedule ?? null)) {
        out.nextRunAt = nextScheduledRun(out.schedule, new Date());
      }
    }
    if (Array.isArray(out.recipients)) {
      const bad = out.recipients.find(
        (r: string) => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(String(r).trim()),
      );
      if (bad) throw new BadRequestException(`"${bad}" is not an email address`);
      out.recipients = out.recipients.map((r: string) => String(r).trim());
    }
    delete out.runCount;
    delete out.lastError;
    return out;
  }

  /** The company's records for a data source, as plain objects. */
  async loadRecords(source: ReportDataSource): Promise<Record<string, any>[]> {
    switch (source) {
      case 'leads':
        return this.leads.find({ take: MAX_ROWS });
      case 'customers':
        return this.customers.find({ take: MAX_ROWS });
      case 'opportunities':
        return this.prisma.crmOpportunity.findMany({ take: MAX_ROWS });
      case 'contacts':
        return this.prisma.crmContact.findMany({ where: { isActive: true }, take: MAX_ROWS });
      case 'activities':
        return this.activities.find({ take: MAX_ROWS });
      case 'contracts':
        return this.prisma.crmContract.findMany({ take: MAX_ROWS });
      case 'tickets':
        return this.prisma.crmSupportTicket.findMany({ take: MAX_ROWS });
      default:
        throw new BadRequestException(`Unsupported data source ${source}`);
    }
  }

  async evaluate(def: ReportDefinition): Promise<ReportResult> {
    const records = await this.loadRecords(def.dataSource);
    try {
      return runReport(def, records);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
  }

  /** Runs a definition that has not been saved (the builder's preview). */
  async preview(rawDefinition: unknown): Promise<ReportResult> {
    let def: ReportDefinition;
    try {
      def = normalizeDefinition(rawDefinition);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    return this.evaluate(def);
  }

  /** Runs a saved report on current data and records the run. */
  async run(id: string): Promise<{ report: any; result: ReportResult }> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Saved report ${id} not found`);
    let def: ReportDefinition;
    try {
      def = normalizeDefinition(row.definition, row.module);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const result = await this.evaluate(def);
    row.runCount = (row.runCount ?? 0) + 1;
    row.lastRun = result.generatedAt;
    row.lastError = null;
    const saved = await this.repo.save(row);
    return { report: deserialize(saved), result };
  }

  /** Hourly: runs scheduled reports that are due and emails the CSV to their recipients. */
  @Cron(CronExpression.EVERY_HOUR)
  @RunOncePerSchedule('crm.runDueSchedules')
  async runDueSchedules(now = new Date()): Promise<number> {
    let due: CrmSavedReport[] = [];
    try {
      due = await this.repo.find({
        where: [
          { schedule: In([...REPORT_SCHEDULES]), nextRunAt: LessThanOrEqual(now) },
          { schedule: In([...REPORT_SCHEDULES]), nextRunAt: IsNull() },
        ],
        take: 200,
      });
    } catch (e) {
      this.logger.error(`Scheduled CRM report scan failed: ${(e as Error).message}`);
      return 0;
    }
    let sent = 0;
    for (const report of due) {
      await TenantContext.run(
        { companyId: report.companyId ?? null, isSystemAdmin: false },
        async () => {
          try {
            const def = normalizeDefinition(report.definition, report.module);
            const result = runReport(def, await this.loadRecords(def.dataSource), now);
            const csv = resultToCsv(result);
            const recipients = report.recipients ?? [];
            if (!recipients.length) throw new Error('No recipients for the scheduled report');
            let delivered = 0;
            for (const to of recipients) {
              const ok = await this.email.sendMail(
                to,
                `Scheduled report: ${report.name}`,
                `<p>${escapeHtml(report.name)} — ${result.totalRecords} record(s), generated ${result.generatedAt}.</p><pre>${escapeHtml(csv)}</pre>`,
                csv,
              );
              if (ok) delivered += 1;
            }
            report.runCount = (report.runCount ?? 0) + 1;
            report.lastRun = result.generatedAt;
            report.lastError = delivered ? null : 'Email could not be sent';
            if (delivered) sent += 1;
          } catch (e) {
            report.lastError = (e as Error).message.slice(0, 250);
            this.logger.warn(`Scheduled CRM report ${report.id} failed: ${report.lastError}`);
          }
          report.nextRunAt = nextScheduledRun(report.schedule, now);
          await this.repo.save(report);
        },
      );
    }
    return sent;
  }

  async findAll(companyId?: string): Promise<any[]> {
    const where = companyId ? { companyId } : {};
    const rows = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return rows.map(deserialize);
  }

  async findOne(id: string): Promise<any> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Saved report ${id} not found`);
    return deserialize(row);
  }

  async create(data: Partial<CrmSavedReport>): Promise<any> {
    const saved = await this.repo.save(
      this.repo.create(this.prepare(data) as Partial<CrmSavedReport>),
    );
    return deserialize(saved);
  }

  async update(id: string, data: Partial<CrmSavedReport>): Promise<any> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Saved report ${id} not found`);
    Object.assign(row, this.prepare(data, row));
    const saved = await this.repo.save(row);
    return deserialize(saved);
  }

  async remove(id: string): Promise<void> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Saved report ${id} not found`);
    await this.repo.remove(row);
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
