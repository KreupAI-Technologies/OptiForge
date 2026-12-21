import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportReportSchedule } from '../entities/support-report-schedule.entity';
import { SupportReportTemplate } from '../entities/support-report-template.entity';
import { REPORT_DATASETS } from './support-analytics.service';
import {
  EMAIL_RE,
  nextRunAfter,
  SCHEDULE_FREQUENCIES,
  TIME_RE,
  WEEKDAYS,
} from './support-report-sender.service';

const FORMATS = ['pdf', 'excel', 'csv'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Written by the sender only. */
export const SCHEDULE_SERVER_FIELDS = [
  'lastRunAt',
  'nextRunAt',
  'lastRunStatus',
  'lastError',
  'lastRowCount',
  'lastDeliveredCount',
  'runCount',
];

@Injectable()
export class SupportReportScheduleService {
  constructor(
    @InjectRepository(SupportReportSchedule)
    private readonly repo: Repository<SupportReportSchedule>,
    @InjectRepository(SupportReportTemplate)
    private readonly templates: Repository<SupportReportTemplate>,
  ) {}

  /** Checks what the sender needs and times the next send when the timing changes. */
  private async prepare(
    data: Partial<SupportReportSchedule>,
    existing?: SupportReportSchedule,
  ): Promise<Partial<SupportReportSchedule>> {
    const out: Partial<SupportReportSchedule> = { ...data };
    for (const f of SCHEDULE_SERVER_FIELDS) delete (out as Record<string, unknown>)[f];
    if (
      out.frequency !== undefined &&
      !(SCHEDULE_FREQUENCIES as readonly string[]).includes(out.frequency)
    ) {
      throw new BadRequestException(`Frequency must be one of ${SCHEDULE_FREQUENCIES.join(', ')}`);
    }
    if (out.format !== undefined) {
      const f = String(out.format).toLowerCase();
      out.format = f === 'xlsx' ? 'excel' : f;
      if (!FORMATS.includes(out.format))
        throw new BadRequestException('Format must be pdf, excel or csv');
    }
    if (out.time !== undefined && !TIME_RE.test(out.time))
      throw new BadRequestException('Time must be HH:mm (UTC)');
    if (out.dayOfWeek !== undefined && out.dayOfWeek !== null && out.dayOfWeek !== '') {
      out.dayOfWeek = String(out.dayOfWeek).toLowerCase();
      if (!(WEEKDAYS as readonly string[]).includes(out.dayOfWeek)) {
        throw new BadRequestException(`Day of week must be one of ${WEEKDAYS.join(', ')}`);
      }
    }
    if (out.recipients !== undefined) {
      if (!Array.isArray(out.recipients))
        throw new BadRequestException('Recipients must be a list of email addresses');
      out.recipients = out.recipients.map((r) => String(r).trim()).filter(Boolean);
      const bad = out.recipients.find((r) => !EMAIL_RE.test(r));
      if (bad) throw new BadRequestException(`"${bad}" is not an email address`);
    }
    if (out.reportType !== undefined) {
      const t = String(out.reportType).trim();
      if (!t) throw new BadRequestException('Choose a report');
      if (UUID_RE.test(t)) {
        if (!(await this.templates.findOne({ where: { id: t } }))) {
          throw new BadRequestException('The report template was not found');
        }
      } else if (
        !(REPORT_DATASETS as readonly string[]).includes(t) &&
        t !== existing?.reportType
      ) {
        throw new BadRequestException(
          `Report must be a report template or one of ${REPORT_DATASETS.join(', ')}`,
        );
      }
      out.reportType = t;
    }

    const merged = { ...(existing ?? {}), ...out } as SupportReportSchedule;
    const active = merged.isActive ?? true;
    const timingChanged =
      !existing ||
      (['frequency', 'dayOfWeek', 'time'] as const).some(
        (k) => out[k] !== undefined && out[k] !== existing[k],
      ) ||
      (out.isActive === true && !existing.isActive);
    const nextRunAt = !active
      ? null
      : timingChanged || !existing?.nextRunAt
        ? nextRunAfter(
            {
              frequency: merged.frequency ?? 'weekly',
              dayOfWeek: merged.dayOfWeek,
              time: merged.time ?? '09:00',
            },
            new Date(),
          )
        : existing.nextRunAt;
    return { ...out, nextRunAt: nextRunAt as Date };
  }

  async create(
    companyId: string,
    data: Partial<SupportReportSchedule>,
  ): Promise<SupportReportSchedule> {
    if (!data.reportType) data = { ...data, reportType: 'summary' };
    const entity = this.repo.create({ ...(await this.prepare(data)), companyId });
    return this.repo.save(entity);
  }

  async findAll(
    companyId: string,
    filters?: { isActive?: boolean; reportType?: string },
  ): Promise<SupportReportSchedule[]> {
    try {
      const query = this.repo
        .createQueryBuilder('schedule')
        .where('schedule.companyId = :companyId', { companyId })
        .orderBy('schedule.createdAt', 'DESC');

      if (filters?.isActive !== undefined) {
        query.andWhere('schedule.isActive = :isActive', {
          isActive: filters.isActive,
        });
      }
      if (filters?.reportType) {
        query.andWhere('schedule.reportType = :reportType', {
          reportType: filters.reportType,
        });
      }
      return await query.getMany();
    } catch {
      // Table not yet created / empty — degrade gracefully.
      return [];
    }
  }

  async findOne(companyId: string, id: string): Promise<SupportReportSchedule> {
    const entity = await this.repo.findOne({ where: { id, companyId } });
    if (!entity) {
      throw new NotFoundException(`Report schedule with ID ${id} not found`);
    }
    return entity;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<SupportReportSchedule>,
  ): Promise<SupportReportSchedule> {
    const entity = await this.findOne(companyId, id);
    Object.assign(entity, await this.prepare(data, entity));
    return this.repo.save(entity);
  }

  async delete(companyId: string, id: string): Promise<void> {
    const entity = await this.findOne(companyId, id);
    await this.repo.remove(entity);
  }
}
