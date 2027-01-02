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

/** Without Redis: a job whose run was cut off (restart, crash) is taken again after this long. */
const LOCAL_LEASE_MS = 10 * 60_000;
const LOCAL_START_DELAY_MS = 500;
const DEFAULT_ATTEMPTS = 3;
const MAX_TIMER_MS = 24 * 3600_000;

/** When a parked job may run here: its retry time, else when it was queued plus its delay. */
const DUE_AT = `COALESCE(("options"->>'notBefore')::timestamptz,
  "createdAt" + COALESCE(("options"->>'delay')::float8, 0) * interval '1 millisecond')`;
const NOT_FAILED = `("options"->>'failedAt') IS NULL`;

/** The wait before the next attempt, as Bull computes it. */
export function retryDelay(backoff: JobOptions['backoff'], attemptsMade: number): number {
  if (typeof backoff === 'number') return backoff;
  const delay = backoff?.delay ?? 2000;
  return backoff?.type === 'fixed' ? delay : Math.round((2 ** attemptsMade - 1) * delay);
}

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
 * - Where no Redis is configured at all (small installs, the demo) the app
 *   runs the jobs itself, straight from job_outbox, with the same handlers,
 *   delays and retries. JOBS_RELAY_MS=0 switches that off too.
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
  /** No Redis configured: this process runs the parked jobs (set at start). */
  private local = false;
  private running = false;
  private stopped = false;
  private wakeTimer?: NodeJS.Timeout;
  private wakeAt = Infinity;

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
    this.registerQueueGauge();
    const every = Number(process.env.JOBS_RELAY_MS ?? 15_000);
    if (!redisTarget()) {
      if (every > 0) this.startLocal();
      this.logger.warn(
        'No Redis configured (REDIS_URL or BULL_REDIS_HOST): background jobs ' +
          (every > 0 ? 'run inside this process' : 'wait in job_outbox (JOBS_RELAY_MS=0)'),
      );
      return;
    }
    if (every > 0) {
      this.timer = setInterval(() => void this.relay(), every);
      this.timer.unref();
    }
  }

  /** Run parked jobs in this process from now on. Public for tests. */
  startLocal(): void {
    this.local = true;
    this.wake(LOCAL_START_DELAY_MS);
  }

  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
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
      this.reportFailure(queue.name, job.name, job.id, job.attemptsMade, job.data, err);
    });
    queue.on('completed', (job: Job) => jobsCompleted.inc({ queue: queue.name, job: job.name }));
    queue.on('stalled', (job: Job) =>
      this.logger.warn(`Job ${queue.name}/${job.name} #${job.id} stalled and will run again`),
    );
    queue.on('error', (err: Error) => {
      if (!redisTarget()) return; // None is configured: nothing to report.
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
    let lastError: string | null = this.local ? null : 'Redis is not connected';
    if (this.ready(entry.queue)) {
      try {
        return await withTimeout(entry.add(name, payload, options), ADD_TIMEOUT_MS);
      } catch (err: any) {
        lastError = String(err?.message ?? err);
      }
    }
    // Like Bull, a job id that is already waiting is not queued a second time.
    if (opts.jobId && (await this.isParked(queueName, String(opts.jobId)))) return null;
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
    if (this.local) this.wake(Math.max(Number(opts.delay) || 0, LOCAL_START_DELAY_MS));
    else jobsParked.inc({ queue: queueName });
    return null;
  }

  private async isParked(queueName: string, jobId: string): Promise<boolean> {
    const rows: unknown[] = await TenantContext.outside(() =>
      this.dataSource.query(
        `SELECT 1 FROM "job_outbox"
          WHERE "queueName" = $1 AND "options"->>'jobId' = $2 AND ${NOT_FAILED} LIMIT 1`,
        [queueName, jobId],
      ),
    );
    return rows.length > 0;
  }

  // ---- no Redis: run the parked jobs here ----

  /** Look for due jobs in `ms`; an earlier look that is already planned stays. */
  private wake(ms: number): void {
    if (!this.local || this.stopped) return;
    const at = Date.now() + Math.min(Math.max(ms, 0), MAX_TIMER_MS);
    if (this.wakeTimer && this.wakeAt <= at) return;
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    this.wakeAt = at;
    this.wakeTimer = setTimeout(() => {
      this.wakeTimer = undefined;
      this.wakeAt = Infinity;
      void this.runParked();
    }, at - Date.now());
    this.wakeTimer.unref();
  }

  /**
   * Runs every parked job that is due, one after another, and plans the next
   * look for when the next one is (no polling, so an idle database can sleep).
   * Returns how many jobs ran. Several processes can do this at once: each
   * job is claimed by one of them.
   */
  async runParked(): Promise<number> {
    if (this.running) {
      this.wake(LOCAL_START_DELAY_MS);
      return 0;
    }
    this.running = true;
    let ran = 0;
    try {
      // Not in the context of whoever queued a job: each job carries its own.
      return await TenantContext.outside(async () => {
        for (;;) {
          const job = this.stopped ? null : await this.claimParked();
          if (!job) break;
          await this.runOne(job);
          ran++;
        }
        const [next] = await this.dataSource.query(
          `SELECT EXTRACT(EPOCH FROM (MIN(${DUE_AT}) - now())) * 1000 AS ms
             FROM "job_outbox" WHERE "queueName" = ANY($1) AND ${NOT_FAILED}`,
          [[...this.queues.keys()]],
        );
        if (next?.ms != null) this.wake(Math.max(Number(next.ms), LOCAL_START_DELAY_MS));
        return ran;
      });
    } catch (err: any) {
      this.logger.error(`Background jobs could not be read: ${err?.message ?? err}`);
      this.wake(60_000);
      return ran;
    } finally {
      this.running = false;
    }
  }

  private async claimParked(): Promise<JobOutboxEntry | null> {
    const claimed = await this.dataSource.query(
      `UPDATE "job_outbox" SET "attempts" = "attempts" + 1,
              "options" = COALESCE("options", '{}'::jsonb) || jsonb_build_object('notBefore', $2::text)
        WHERE "id" = (
          SELECT "id" FROM "job_outbox"
           WHERE "queueName" = ANY($1) AND ${NOT_FAILED} AND ${DUE_AT} <= now()
           ORDER BY "createdAt", "id" LIMIT 1 FOR UPDATE SKIP LOCKED)
        RETURNING *`,
      [[...this.queues.keys()], new Date(Date.now() + LOCAL_LEASE_MS).toISOString()],
    );
    // TypeORM answers an UPDATE with [rows, count].
    return (Array.isArray(claimed[0]) ? claimed[0][0] : claimed[0]) ?? null;
  }

  private async runOne(row: JobOutboxEntry): Promise<void> {
    const { queue } = this.queues.get(row.queueName)!;
    const options = (row.options ?? {}) as JobOptions;
    const labels = { queue: row.queueName, job: row.jobName };
    const handlers = (queue as any).handlers ?? {};
    const handler = handlers[row.jobName] ?? handlers['*'];
    try {
      if (!handler) throw new Error(`No handler for job ${row.jobName}`);
      await handler({
        id: options.jobId ?? row.id,
        name: row.jobName,
        data: row.data,
        opts: options,
        attemptsMade: row.attempts - 1,
        timestamp: new Date(row.createdAt).getTime(),
        queue,
        progress: async () => undefined,
        log: async () => undefined,
      });
      await this.dataSource.query(`DELETE FROM "job_outbox" WHERE "id" = $1`, [row.id]);
      jobsCompleted.inc(labels);
    } catch (err: any) {
      const message = String(err?.message ?? err).slice(0, 2000);
      const final = !handler || row.attempts >= (options.attempts ?? DEFAULT_ATTEMPTS);
      const change = final
        ? { failedAt: new Date().toISOString() }
        : {
            notBefore: new Date(
              Date.now() + retryDelay(options.backoff, row.attempts),
            ).toISOString(),
          };
      await this.dataSource.query(
        `UPDATE "job_outbox" SET "lastError" = $2, "options" = "options" || $3::jsonb WHERE "id" = $1`,
        [row.id, message, JSON.stringify(change)],
      );
      if (final)
        this.reportFailure(row.queueName, row.jobName, row.id, row.attempts, row.data, err);
      else jobsRetried.inc(labels);
    }
  }

  private reportFailure(
    queue: string,
    name: string,
    id: unknown,
    attempts: number,
    data: any,
    err: unknown,
  ): void {
    jobsFailed.inc({ queue, job: name });
    const tenant = data?.[JOB_TENANT_KEY];
    this.logger.error(
      `Job ${queue}/${name} #${id} failed after ${attempts} attempts: ${(err as Error)?.message ?? err}` +
        ` (company ${tenant?.companyId ?? '-'})`,
    );
    captureError({
      source: 'job',
      error: err,
      method: queue,
      route: `${queue}/${name}`,
      path: `job #${id}`,
      companyId: tenant?.companyId ?? null,
      userId: tenant?.userId ?? null,
    });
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
            `SELECT * FROM "job_outbox" WHERE "queueName" = $1 AND ${NOT_FAILED}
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
    const parked: Array<{ queueName: string; n: string; failed: string }> =
      await this.dataSource.query(
        `SELECT "queueName", count(*) FILTER (WHERE ${NOT_FAILED}) AS n,
                count(*) FILTER (WHERE NOT (${NOT_FAILED})) AS failed
           FROM "job_outbox" GROUP BY 1`,
      );
    const result = [];
    for (const [name, { queue }] of this.queues) {
      const row = parked.find((p) => p.queueName === name);
      if (this.local) {
        const counts = {
          waiting: Number(row?.n ?? 0),
          delayed: 0,
          failed: Number(row?.failed ?? 0),
        };
        result.push({ queue: name, redis: 'not configured', counts, parked: 0 });
        continue;
      }
      const redis = (queue as any).client?.status ?? 'unknown';
      const counts = this.ready(queue)
        ? await withTimeout(queue.getJobCounts(), 2000).catch(() => null)
        : null;
      result.push({
        queue: name,
        redis,
        counts,
        parked: Number(row?.n ?? 0),
      });
    }
    return result;
  }

  async failed(queueName: string, limit = 50) {
    this.assertSystemAdmin();
    const queue = this.queueOrThrow(queueName);
    const max = Math.min(Math.max(limit, 1), 500);
    if (this.local) {
      const rows: JobOutboxEntry[] = await this.dataSource.query(
        `SELECT * FROM "job_outbox" WHERE "queueName" = $1 AND NOT (${NOT_FAILED})
          ORDER BY "options"->>'failedAt' DESC LIMIT $2`,
        [queueName, max],
      );
      return rows.map((r) => ({
        id: r.id,
        name: r.jobName,
        failedReason: r.lastError,
        attemptsMade: r.attempts,
        failedAt: new Date(r.options!.failedAt as string),
        companyId: r.companyId,
      }));
    }
    if (!this.ready(queue)) throw new NotFoundException('Redis is not connected');
    const jobs = await queue.getFailed(0, max - 1);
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
    if (this.local) {
      const res = await this.dataSource.query(
        `UPDATE "job_outbox" SET "attempts" = 0, "options" = "options" - 'failedAt' - 'notBefore' - 'delay'
          WHERE "queueName" = $1 AND "id"::text = $2 AND NOT (${NOT_FAILED}) RETURNING "id", "jobName"`,
        [queueName, jobId],
      );
      const row = Array.isArray(res[0]) ? res[0][0] : res[0];
      if (!row) throw new NotFoundException(`No failed job ${jobId} in ${queueName}`);
      this.wake(0);
      return { id: row.id, name: row.jobName, retried: true };
    }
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
