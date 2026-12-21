import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { CronTime } from 'cron';
import { MoreThan, Repository } from 'typeorm';
import { SCHEDULE_CRON_OPTIONS } from '@nestjs/schedule/dist/schedule.constants';
import { SCHEDULED_JOBS, RegisteredScheduledJob } from '../../../common/jobs/run-once-per-schedule';
import { ScheduledJobRun } from '../../../common/jobs/scheduled-job-run.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';

export interface SystemJobView {
  jobName: string;
  module: string;
  cron: string | null;
  nextRun: string | null;
  lastRun: {
    startedAt: string;
    finishedAt: string | null;
    status: string;
    error: string | null;
  } | null;
  runs30d: number;
  failed30d: number;
  avgDurationMs: number | null;
}

/** The cron expression a job was scheduled with (@Cron metadata), if any. */
export function cronOf(job: RegisteredScheduledJob): string | null {
  const fn = (job.target as any)?.prototype?.[job.key];
  const opts = fn ? Reflect.getMetadata(SCHEDULE_CRON_OPTIONS, fn) : undefined;
  const cron = opts?.cronTime;
  return typeof cron === 'string' ? cron : null;
}

export function nextRunOf(cron: string | null, timeZone?: string): Date | null {
  if (!cron) return null;
  try {
    return new CronTime(cron, timeZone).sendAt().toJSDate();
  } catch {
    return null;
  }
}

/**
 * The system's scheduled jobs as they really are: every @Cron method marked
 * with RunOncePerSchedule, its schedule and next firing, and its runs from
 * scheduled_job_runs (kept 30 days). Run history errors are shown to system
 * administrators only, and only they can start a job now: jobs work across
 * all companies, so they run outside the caller's company context.
 */
@Injectable()
export class SystemJobsService {
  constructor(
    private readonly moduleRef: ModuleRef,
    @InjectRepository(ScheduledJobRun) private readonly runs: Repository<ScheduledJobRun>,
  ) {}

  private isSystemAdmin(): boolean {
    return !!TenantContext.current()?.isSystemAdmin;
  }

  async list(): Promise<SystemJobView[]> {
    const since = new Date(Date.now() - 30 * 86_400_000);
    const recent = await this.runs.find({
      where: { startedAt: MoreThan(since) },
      order: { startedAt: 'DESC' },
    });
    const showErrors = this.isSystemAdmin();
    return [...SCHEDULED_JOBS]
      .sort((a, b) => a.jobName.localeCompare(b.jobName))
      .map((job) => {
        const mine = recent.filter((r) => r.jobName === job.jobName);
        const finished = mine.filter((r) => r.finishedAt);
        const last = mine[0];
        const cron = cronOf(job);
        return {
          jobName: job.jobName,
          module: job.jobName.split('.')[0],
          cron,
          nextRun: nextRunOf(cron)?.toISOString() ?? null,
          lastRun: last
            ? {
                startedAt: new Date(last.startedAt).toISOString(),
                finishedAt: last.finishedAt ? new Date(last.finishedAt).toISOString() : null,
                status: last.status,
                error: showErrors
                  ? last.error
                  : last.error
                    ? 'Failed (details for system administrators)'
                    : null,
              }
            : null,
          runs30d: mine.length,
          failed30d: mine.filter((r) => r.status === 'failed').length,
          avgDurationMs: finished.length
            ? Math.round(
                finished.reduce(
                  (s, r) =>
                    s + (new Date(r.finishedAt!).getTime() - new Date(r.startedAt).getTime()),
                  0,
                ) / finished.length,
              )
            : null,
        };
      });
  }

  async history(
    jobName?: string,
    limit = 100,
  ): Promise<
    Array<Omit<ScheduledJobRun, 'host'> & { durationMs: number | null; host?: string | null }>
  > {
    const rows = await this.runs.find({
      where: jobName ? { jobName } : {},
      order: { startedAt: 'DESC' },
      take: Math.min(Math.max(1, limit), 500),
    });
    const showErrors = this.isSystemAdmin();
    return rows.map((r) => ({
      ...r,
      host: showErrors ? r.host : undefined,
      error: showErrors ? r.error : r.error ? 'Failed (details for system administrators)' : null,
      durationMs: r.finishedAt
        ? new Date(r.finishedAt).getTime() - new Date(r.startedAt).getTime()
        : null,
    }));
  }

  /** Runs a job now, as its schedule would. System administrators only. */
  async runNow(jobName: string): Promise<{ jobName: string; ran: boolean; message: string }> {
    if (!this.isSystemAdmin()) {
      throw new ForbiddenException(
        'Only a system administrator can start a scheduled job; it works across all companies',
      );
    }
    const job = SCHEDULED_JOBS.find((j) => j.jobName === jobName);
    if (!job) throw new NotFoundException(`No scheduled job named ${jobName}`);
    const instance = this.moduleRef.get(job.target as any, { strict: false }) as Record<
      string | symbol,
      unknown
    >;
    const fn = instance?.[job.key];
    if (typeof fn !== 'function')
      throw new NotFoundException(`${jobName} is not available on this server`);
    const before = await this.runs.count({ where: { jobName } });
    await TenantContext.outside(() => (fn as () => Promise<unknown>).call(instance));
    const after = await this.runs.count({ where: { jobName } });
    const ran = after > before;
    return {
      jobName,
      ran,
      message: ran ? `${jobName} ran` : `${jobName} already ran this minute; try again in a minute`,
    };
  }
}
