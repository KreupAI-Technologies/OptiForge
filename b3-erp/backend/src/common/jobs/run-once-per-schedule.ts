import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hostname } from 'os';
import { LessThan, Repository } from 'typeorm';
import { ScheduledJobRun } from './scheduled-job-run.entity';

/** Run history kept per job. */
export const SCHEDULED_JOB_RUNS_KEEP_DAYS = 30;

/** The minute a firing belongs to. Crons fire on the minute, so rounding absorbs small clock skew between servers. */
export function scheduleSlot(at: Date): Date {
  return new Date(Math.round(at.getTime() / 60_000) * 60_000);
}

/**
 * Makes each scheduled firing run on one server only. With several backend
 * replicas every @Cron fires on each of them; without this, reminders and
 * report emails went out once per replica.
 */
@Injectable()
export class ScheduledJobLock implements OnModuleInit, OnModuleDestroy {
  private static instance: ScheduledJobLock | null = null;
  private readonly logger = new Logger(ScheduledJobLock.name);

  constructor(
    @InjectRepository(ScheduledJobRun) private readonly runs: Repository<ScheduledJobRun>,
  ) {}

  onModuleInit(): void {
    ScheduledJobLock.instance = this;
  }

  onModuleDestroy(): void {
    if (ScheduledJobLock.instance === this) ScheduledJobLock.instance = null;
  }

  static current(): ScheduledJobLock | null {
    return ScheduledJobLock.instance;
  }

  /** Claims the firing at `at` for this server; null when another server already has it. */
  async claim(jobName: string, at = new Date()): Promise<Date | null> {
    const slot = scheduleSlot(at);
    const result = await this.runs
      .createQueryBuilder()
      .insert()
      .into(ScheduledJobRun)
      .values({
        jobName,
        slot,
        startedAt: new Date(),
        status: 'running',
        host: hostname().slice(0, 255),
      })
      .orIgnore()
      .returning(['jobName'])
      .execute();
    return Array.isArray(result.raw) && result.raw.length > 0 ? slot : null;
  }

  async finish(jobName: string, slot: Date, error?: unknown): Promise<void> {
    try {
      await this.runs.update(
        { jobName, slot },
        {
          finishedAt: new Date(),
          status: error ? 'failed' : 'done',
          error: error ? String((error as Error)?.message ?? error).slice(0, 2000) : null,
        },
      );
      const cutoff = new Date(Date.now() - SCHEDULED_JOB_RUNS_KEEP_DAYS * 86_400_000);
      await this.runs.delete({ jobName, slot: LessThan(cutoff) });
    } catch (e) {
      this.logger.warn(`Could not record the end of ${jobName}: ${(e as Error).message}`);
    }
  }
}

/** Every method decorated with RunOncePerSchedule: the system's scheduled jobs. */
export interface RegisteredScheduledJob {
  jobName: string;
  target: Function;
  key: string | symbol;
}
export const SCHEDULED_JOBS: RegisteredScheduledJob[] = [];

/**
 * Put on every @Cron method: the firing runs on the one server that claims it.
 * `jobName` must be unique across the app. Without the lock service (unit
 * tests, scripts) the method just runs.
 */
export function RunOncePerSchedule(jobName: string): MethodDecorator {
  return (target, key, descriptor: PropertyDescriptor) => {
    if (!SCHEDULED_JOBS.some((j) => j.jobName === jobName)) {
      SCHEDULED_JOBS.push({
        jobName,
        target: (target as { constructor: Function }).constructor,
        key,
      });
    }
    const original = descriptor.value as (...args: unknown[]) => unknown;
    const wrapped = async function (this: unknown, ...args: unknown[]) {
      const lock = ScheduledJobLock.current();
      if (!lock) return original.apply(this, args);
      const slot = await lock.claim(jobName);
      if (!slot) return undefined;
      try {
        const result = await original.apply(this, args);
        await lock.finish(jobName, slot);
        return result;
      } catch (e) {
        await lock.finish(jobName, slot, e);
        throw e;
      }
    };
    // Keep metadata (e.g. @Cron's) whichever order the decorators are written in.
    for (const key of Reflect.getMetadataKeys(original)) {
      Reflect.defineMetadata(key, Reflect.getMetadata(key, original), wrapped);
    }
    Object.defineProperty(wrapped, 'name', { value: original.name });
    descriptor.value = wrapped;
    return descriptor;
  };
}
