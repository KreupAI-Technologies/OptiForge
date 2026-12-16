import 'reflect-metadata';
import Bull from 'bull';
import { DataSource } from 'typeorm';
import { JobOutboxEntry } from '../../src/common/jobs/job-outbox.entity';
import { JobsService } from '../../src/common/jobs/jobs.service';
import { redisClient } from '../../src/common/jobs/redis-config';
import { JOB_TENANT_KEY, TenantJob } from '../../src/common/jobs/tenant-job';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';

/**
 * GAP-13: jobs queued while Redis is away wait in job_outbox and go out
 * once, when it is back. TENANT_TEST_DATABASE_URL runs it; REDIS_TEST_URL
 * adds a run against a real Redis and Bull worker.
 */
const url = process.env.TENANT_TEST_DATABASE_URL;
const redisUrl = process.env.REDIS_TEST_URL;
const describePg = url ? describe : describe.skip;
const itRedis = redisUrl ? it : it.skip;
const A = '00000000-0000-4000-8000-0000000000a1';
const inA = <T>(fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: 'u1', username: 'ann', isSystemAdmin: false }, fn);

describePg('job outbox on a real PostgreSQL', () => {
  jest.setTimeout(60_000);
  let ds: DataSource;
  const service = () =>
    new JobsService({ getProviders: () => [] } as any, ds, ds.getRepository(JobOutboxEntry));
  const fakeQueue = (status: { value: string }, add: jest.Mock) =>
    ({
      name: 'workflow',
      get client() {
        return { status: status.value };
      },
      add,
      on: jest.fn(),
    }) as any;
  const parked = () => ds.query(`SELECT * FROM job_outbox ORDER BY "createdAt"`);

  beforeAll(async () => {
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url,
      entities: [JobOutboxEntry],
      subscribers: [TenantSubscriber],
      synchronize: true,
      dropSchema: true,
    });
    await ds.initialize();
  });

  afterAll(async () => {
    await ds?.destroy();
  });

  beforeEach(() => ds.query('DELETE FROM job_outbox'));

  it('parks jobs while Redis is down and hands each over once when it is back', async () => {
    const status = { value: 'connecting' };
    const add = jest.fn().mockResolvedValue({ id: 'x' });
    const svc = service();
    const q = fakeQueue(status, add);
    svc.adopt(q);
    await inA(() => q.add('send-email', { to: 'a' }));
    await inA(() => q.add('send-email', { to: 'b' }));
    const rows = await parked();
    expect(rows.map((r: any) => [r.companyId, r.jobName, r.data.to])).toEqual([
      [A, 'send-email', 'a'],
      [A, 'send-email', 'b'],
    ]);
    expect(await svc.relay()).toBe(0); // still down

    status.value = 'ready';
    // Two instances relaying together hand each job over once.
    const [x, y] = await Promise.all([svc.relay(), service().relay()]);
    expect(x + y).toBeLessThanOrEqual(2);
    if (x + y < 2) await svc.relay(); // the second instance has no queues adopted
    expect(add).toHaveBeenCalledTimes(2);
    expect(
      add.mock.calls.map((c) => [c[0], c[1].to, c[1][JOB_TENANT_KEY].companyId, c[2].jobId]),
    ).toEqual([
      ['send-email', 'a', A, rows[0].options.jobId],
      ['send-email', 'b', A, rows[1].options.jobId],
    ]);
    expect(await parked()).toEqual([]);
  });

  it('keeps a job whose hand-over fails, with the error, for the next run', async () => {
    const status = { value: 'connecting' };
    const add = jest.fn().mockRejectedValueOnce(new Error('READONLY')).mockResolvedValue({});
    const svc = service();
    const q = fakeQueue(status, add);
    svc.adopt(q);
    await inA(() => q.add('send-sms', { n: 1 }));
    status.value = 'ready';
    expect(await svc.relay()).toBe(0);
    expect(await parked()).toEqual([
      expect.objectContaining({ attempts: 1, lastError: 'READONLY' }),
    ]);
    expect(await svc.relay()).toBe(1);
    expect(await parked()).toEqual([]);
  });

  itRedis('a real Bull worker runs a parked job once, in its company', async () => {
    const redis = redisClient({ url: redisUrl!, options: {} });
    await redis.flushdb();
    redis.disconnect();
    const prefix = `gap13-${Date.now()}`;
    // Queued while the queue points at a Redis that is not there.
    const down = new Bull('workflow', {
      prefix,
      redis: { port: 1, maxRetriesPerRequest: 1, enableOfflineQueue: false } as any,
    });
    down.on('error', () => undefined);
    const svc = service();
    svc.adopt(down);
    const started = Date.now();
    await inA(() => down.add('send-email', { to: 'c' }));
    expect(Date.now() - started).toBeLessThan(1000);
    await down.close(true).catch(() => undefined);

    // The app restarts with Redis back: the worker picks the job up.
    const up = new Bull('workflow', redisUrl!, { prefix });
    const seen: Array<string | null | undefined> = [];
    class Worker {
      @TenantJob()
      async handle(_job: Bull.Job) {
        seen.push(TenantContext.companyId());
      }
    }
    const worker = new Worker();
    const done = new Promise<void>((resolve) => up.on('completed', () => resolve()));
    up.process('send-email', (job) => worker.handle(job));
    await up.isReady();
    for (let i = 0; i < 50 && (up as any).client.status !== 'ready'; i++) {
      await new Promise((r) => setTimeout(r, 100));
    }
    const svc2 = service();
    svc2.adopt(up);
    expect(await svc2.relay()).toBe(1);
    await done;
    expect(seen).toEqual([A]);
    expect(await up.getJobCounts()).toMatchObject({ waiting: 0, failed: 0 });
    await up.close();
  });
});
