import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { DiscoveryService } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Job, JobOptions, Queue } from 'bull';
import { randomUUID } from 'crypto';
import { Counter, Gauge } from 'prom-client';
import { DataSource, Repository } from 'typeorm';
import { metricsRegistry } from '../metrics/metrics';
import { TenantContext } from '../tenancy/tenant-context';
import { JobOutboxEntry } from './job-outbox.entity';
import { redisTarget } from './redis-config';
import { JOB_TENANT_KEY, jobTenant } from './tenant-job';
import { UNIMPLEMENTED_JOBS } from './unimplemented-jobs';
import { captureError } from '../errors/error-capture';

type AddFn = (name: string, data: unknown, opts?: JobOptions) => Promise<Job>;

const jobsFailed = new Counter({
  name: 'jobs_failed_total',
  help: 'Background jobs that failed for good (all attempts used); alert on any increase',
  labelNames: ['queue', 'job'] as const,
  registers: [metricsRegistry],
});
const jobsRetried = new Counter({
  name: 'jobs_retried_total',
  help: 'Background job attempts that failed and will be retried',
  labelNames: ['queue', 'job'] as const,
  registers: [metricsRegistry],
});
const jobsCompleted = new Counter({
  name: 'jobs_completed_total',
  help: 'Background jobs completed',
  labelNames: ['queue', 'job'] as const,
  registers: [metricsRegistry],
});
const jobsParked = new Counter({
  name: 'jobs_parked_total',
  help: 'Jobs kept in job_outbox because Redis did not take them',
  labelNames: ['queue'] as const,
  registers: [metricsRegistry],
});

/** Timeout for one hand-off to Redis; past it the job waits in job_outbox. */
const ADD_TIMEOUT_MS = 3000;

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Redis did not answer within ${ms} ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });

/**
 * Makes every Bull queue in the app safe to use from a request (GAP-13):
 *
 * - `queue.add` never waits on Redis. While Redis is down or not configured
 *   the job is written to job_outbox and handed to Bull when Redis answers
 *   (every JOBS_RELAY_MS, default 15 s), with the same job id, so it runs once.
 * - Each job carries the company and user that queued it; handlers marked
 *   @TenantJob() run in that company.
 * - Job types nobody handles (UNIMPLEMENTED_JOBS) are skipped with a warning.
 * - Failures are logged and counted (jobs_failed_total for alerting);
 *   queue depth is exported as jobs_queued{queue,state}; system admins list
 *   and retry failed jobs at /admin/jobs.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('Jobs');
  private readonly queues = new Map<string, { queue: Queue; add: AddFn }>();
  private readonly warnedSkips = new Set<string>();
  private lastRedisWarning = 0;
  private timer?: NodeJS.Timeout;
  private relaying = false;

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly dataSource: DataSource,
    @InjectRepository(JobOutboxEntry) private readonly outbox: Repository<JobOutboxEntry>,
  ) {}

  onApplicationBootstrap() {
    for (const wrapper of this.discovery.getProviders()) {
      const instance = wrapper.instance as Queue | undefined;
      if (isBullQueue(instance) && !this.queues.has(instance.name)) {
        this.adopt(instance);
      }
    }
    if (!redisTarget()) {
      this.logger.warn(
        'No Redis configured (REDIS_URL or BULL_REDIS_HOST): background jobs wait in job_outbox',
      );
    }
    this.registerQueueGauge();
    const every = Number(process.env.JOBS_RELAY_MS ?? 15_000);
    if (every > 0) {
      this.timer = setInterval(() => void this.relay(), every);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Takes over a queue: safe add, failure monitoring. Public for tests. */
  adopt(queue: Queue): void {
    const add = queue.add.bind(queue) as AddFn;
    this.queues.set(queue.name, { queue, add });
    (queue as any).add = (...args: unknown[]) => {
      const [name, data, opts] =
        typeof args[0] === 'string'
          ? (args as [string, unknown, JobOptions?])
          : (['__default__', args[0], args[1]] as [string, unknown, JobOptions?]);
      return this.enqueue(queue.name, name, (data ?? {}) as Record<string, unknown>, opts ?? {});
    };

    queue.on('failed', (job: Job, err: Error) => {
      const final = job.attemptsMade >= (job.opts.attempts ?? 1);
      const labels = { queue: queue.name, job: job.name };
      if (!final) {
        jobsRetried.inc(labels);
        return;
      }
      jobsFailed.inc(labels);
      this.logger.error(
        `Job ${queue.name}/${job.name} #${job.id} failed after ${job.attemptsMade} attempts: ${err?.message ?? err}` +
          ` (company ${job.data?.[JOB_TENANT_KEY]?.companyId ?? '-'})`,
      );
      captureError({
        source: 'job',
        error: err,
        method: queue.name,
        route: `${queue.name}/${job.name}`,
        path: `job #${job.id}`,
        companyId: job.data?.[JOB_TENANT_KEY]?.companyId ?? null,
        userId: job.data?.[JOB_TENANT_KEY]?.userId ?? null,
      });
    });
    queue.on('completed', (job: Job) => jobsCompleted.inc({ queue: queue.name, job: job.name }));
    queue.on('stalled', (job: Job) =>
      this.logger.warn(`Job ${queue.name}/${job.name} #${job.id} stalled and will run again`),
    );
    queue.on('error', (err: Error) => {
      // Redis connection errors repeat while it is down: one line a minute.
      if (Date.now() - this.lastRedisWarning > 60_000) {
        this.lastRedisWarning = Date.now();
        this.logger.warn(`Queue ${queue.name}: ${err?.message ?? err}`);
      }
    });
  }

  private ready(queue: Queue): boolean {
    return (queue as any).client?.status === 'ready';
  }

  /** queue.add, after adopt(). Resolves to the Bull job, or null when it was parked or skipped. */
  async enqueue(
    queueName: string,
    name: string,
    data: Record<string, unknown>,
    opts: JobOptions,
  ): Promise<Job | null> {
    if (UNIMPLEMENTED_JOBS.has(name)) {
      if (!this.warnedSkips.has(name)) {
        this.warnedSkips.add(name);
        this.logger.warn(`No handler for job ${queueName}/${name}; not queued`);
      }
      return null;
    }
    const entry = this.queues.get(queueName)!;
    const payload = { ...data, [JOB_TENANT_KEY]: data[JOB_TENANT_KEY] ?? jobTenant() };
    const options: JobOptions = { ...opts, jobId: opts.jobId ?? randomUUID() };
    let lastError = 'Redis is not connected';
    if (this.ready(entry.queue)) {
      try {
        return await withTimeout(entry.add(name, payload, options), ADD_TIMEOUT_MS);
      } catch (err: any) {
        lastError = String(err?.message ?? err);
      }
    }
    const tenant = payload[JOB_TENANT_KEY] as { companyId?: string | null } | undefined;
    await this.outbox.save(
      this.outbox.create({
        companyId: tenant?.companyId ?? null,
        queueName,
        jobName: name,
        data: payload,
        options: options as Record<string, unknown>,
        lastError,
      }),
    );
    jobsParked.inc({ queue: queueName });
    return null;
  }

  /** Hands parked jobs to Bull for every queue whose Redis is up; returns how many. */
  async relay(batch = 100): Promise<number> {
    if (this.relaying) return 0;
    this.relaying = true;
    let moved = 0;
    try {
      for (const [queueName, { queue, add }] of this.queues) {
        if (!this.ready(queue)) continue;
        moved += await this.dataSource.transaction(async (m) => {
          const rows: JobOutboxEntry[] = await m.query(
            `SELECT * FROM "job_outbox" WHERE "queueName" = $1
              ORDER BY "createdAt", "id" LIMIT $2 FOR UPDATE SKIP LOCKED`,
            [queueName, batch],
          );
          let n = 0;
          for (const row of rows) {
            try {
              await withTimeout(
                add(row.jobName, row.data, (row.options ?? {}) as JobOptions),
                ADD_TIMEOUT_MS,
              );
              await m.query(`DELETE FROM "job_outbox" WHERE "id" = $1`, [row.id]);
              n++;
            } catch (err: any) {
              await m.query(
                `UPDATE "job_outbox" SET "attempts" = "attempts" + 1, "lastError" = $2 WHERE "id" = $1`,
                [row.id, String(err?.message ?? err).slice(0, 2000)],
              );
              break; // Redis went away again; the rest waits for the next run.
            }
          }
          return n;
        });
      }
      if (moved) this.logger.log(`Handed ${moved} parked job(s) to Redis`);
      return moved;
    } catch (err: any) {
      this.logger.error(`Job relay failed: ${err?.message ?? err}`);
      return moved;
    } finally {
      this.relaying = false;
    }
  }

  private registerQueueGauge() {
    if (metricsRegistry.getSingleMetric('jobs_queued')) return;
    const queues = this.queues;
    const ready = (q: Queue) => this.ready(q);
    const outbox = this.dataSource;
    new Gauge({
      name: 'jobs_queued',
      help: 'Background jobs by queue and state (state=parked: waiting in job_outbox for Redis)',
      labelNames: ['queue', 'state'] as const,
      registers: [metricsRegistry],
      async collect() {
        this.reset();
        for (const [name, { queue }] of queues) {
          if (!ready(queue)) continue;
          const counts = await withTimeout(queue.getJobCounts(), 1000).catch(() => null);
          for (const [state, n] of Object.entries(counts ?? {})) {
            this.set({ queue: name, state }, Number(n));
          }
        }
        const parked: Array<{ queueName: string; n: string }> = await outbox
          .query(`SELECT "queueName", count(*) AS n FROM "job_outbox" GROUP BY 1`)
          .catch(() => []);
        for (const p of parked) this.set({ queue: p.queueName, state: 'parked' }, Number(p.n));
      },
    });
  }

  // ---- system admin views (/admin/jobs) ----

  private assertSystemAdmin() {
    if (!TenantContext.current()?.isSystemAdmin) {
      throw new ForbiddenException('Only system administrators can manage background jobs');
    }
  }

  private queueOrThrow(name: string): Queue {
    const entry = this.queues.get(name);
    if (!entry) throw new NotFoundException(`No queue named ${name}`);
    return entry.queue;
  }

  async summary() {
    this.assertSystemAdmin();
    const parked: Array<{ queueName: string; n: string }> = await this.dataSource.query(
      `SELECT "queueName", count(*) AS n FROM "job_outbox" GROUP BY 1`,
    );
    const result = [];
    for (const [name, { queue }] of this.queues) {
      const redis = (queue as any).client?.status ?? 'unknown';
      const counts = this.ready(queue)
        ? await withTimeout(queue.getJobCounts(), 2000).catch(() => null)
        : null;
      result.push({
        queue: name,
        redis,
        counts,
        parked: Number(parked.find((p) => p.queueName === name)?.n ?? 0),
      });
    }
    return result;
  }

  async failed(queueName: string, limit = 50) {
    this.assertSystemAdmin();
    const queue = this.queueOrThrow(queueName);
    if (!this.ready(queue)) throw new NotFoundException('Redis is not connected');
    const jobs = await queue.getFailed(0, Math.min(Math.max(limit, 1), 500) - 1);
    return jobs.map((j) => ({
      id: j.id,
      name: j.name,
      failedReason: j.failedReason,
      attemptsMade: j.attemptsMade,
      failedAt: j.finishedOn ? new Date(j.finishedOn) : null,
      companyId: j.data?.[JOB_TENANT_KEY]?.companyId ?? null,
    }));
  }

  async retry(queueName: string, jobId: string) {
    this.assertSystemAdmin();
    const queue = this.queueOrThrow(queueName);
    const job = this.ready(queue) ? await queue.getJob(jobId) : null;
    if (!job) throw new NotFoundException(`No job ${jobId} in ${queueName}`);
    if (!(await job.isFailed())) throw new ForbiddenException('Only failed jobs can be retried');
    await job.retry();
    return { id: job.id, name: job.name, retried: true };
  }
}

function isBullQueue(x: unknown): x is Queue {
  return (
    !!x &&
    typeof (x as Queue).add === 'function' &&
    typeof (x as Queue).getJobCounts === 'function' &&
    typeof (x as Queue).process === 'function' &&
    typeof (x as Queue).name === 'string'
  );
}
