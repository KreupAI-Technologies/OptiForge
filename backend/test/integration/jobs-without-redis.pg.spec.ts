import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { JobOutboxEntry } from '../../src/common/jobs/job-outbox.entity';
import { JobsService, retryDelay } from '../../src/common/jobs/jobs.service';
import { TenantJob } from '../../src/common/jobs/tenant-job';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';

/** Without a Redis the app runs the jobs of job_outbox itself. */
const url = process.env.TENANT_TEST_DATABASE_URL;
const describePg = url ? describe : describe.skip;
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>, isSystemAdmin = false) =>
  TenantContext.run({ companyId, userId: 'u1', username: 'ann', isSystemAdmin }, fn);

it('waits between attempts as Bull does', () => {
  expect(retryDelay(undefined, 1)).toBe(2000);
  expect(retryDelay({ type: 'exponential', delay: 1000 }, 3)).toBe(7000);
  expect(retryDelay({ type: 'fixed', delay: 1000 }, 3)).toBe(1000);
  expect(retryDelay(500, 2)).toBe(500);
});

describePg('background jobs without Redis', () => {
  jest.setTimeout(60_000);
  let ds: DataSource;
  const services: JobsService[] = [];
  const setup = (handle: (job: any) => Promise<void>) => {
    class Worker {
      @TenantJob()
      handle(job: any) {
        return handle(job);
      }
    }
    const worker = new Worker();
    const queue = {
      name: 'notifications',
      client: { status: 'reconnecting' },
      add: jest.fn(),
      on: jest.fn(),
      handlers: { note: (job: any) => worker.handle(job) },
    } as any;
    const svc = new JobsService(
      { getProviders: () => [] } as any,
      ds,
      ds.getRepository(JobOutboxEntry),
    );
    svc.adopt(queue);
    (svc as any).local = true; // startLocal without its timer
    jest.spyOn(svc as any, 'wake').mockImplementation(() => undefined);
    services.push(svc);
    return { svc, queue };
  };
  const rows = () => ds.query(`SELECT * FROM job_outbox ORDER BY "createdAt"`);
  const makeDue = () =>
    ds.query(`UPDATE job_outbox SET options = options || '{"notBefore":"2020-01-01T00:00:00Z"}'`);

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
  afterEach(() => services.splice(0).forEach((s) => s.onModuleDestroy()));

  it('runs each job once, in its own company, and removes it', async () => {
    const seen: any[] = [];
    const { svc, queue } = setup(async (j) => {
      seen.push([TenantContext.companyId(), j.data.n]);
    });
    await as(A, () => queue.add('note', { n: 1 }));
    await as(B, () => queue.add('note', { n: 2 }));
    // Started from a request of company A: must not leak into B's job.
    expect(await as(A, () => svc.runParked())).toBe(2);
    expect(seen).toEqual([
      [A, 1],
      [B, 2],
    ]);
    expect(await rows()).toEqual([]);
  });

  it('keeps a delayed job for later and plans the next look', async () => {
    const run = jest.fn();
    const { svc, queue } = setup(run);
    await as(A, () => queue.add('note', {}, { delay: 60_000 }));
    expect(await svc.runParked()).toBe(0);
    expect(run).not.toHaveBeenCalled();
    const calls = ((svc as any).wake as jest.Mock).mock.calls;
    const ms = calls[calls.length - 1][0];
    expect(ms).toBeGreaterThan(50_000);
    expect(ms).toBeLessThanOrEqual(60_000);
  });

  it('tries again after a failure, then keeps the job for an administrator', async () => {
    const run = jest.fn().mockRejectedValue(new Error('boom'));
    const { svc, queue } = setup(run);
    await as(A, () => queue.add('note', {}));
    for (let i = 0; i < 4; i++) {
      await svc.runParked();
      await makeDue();
    }
    expect(run).toHaveBeenCalledTimes(3);
    const [failed] = await as(A, () => svc.failed('notifications'), true);
    expect(failed).toMatchObject({ name: 'note', failedReason: 'boom', attemptsMade: 3 });
    const [s] = await as(A, () => svc.summary(), true);
    expect(s).toMatchObject({ redis: 'not configured', counts: { waiting: 0, failed: 1 } });

    run.mockResolvedValue(undefined);
    await as(A, () => svc.retry('notifications', failed.id as string), true);
    expect(await svc.runParked()).toBe(1);
    expect(await rows()).toEqual([]);
  });

  it('does not queue a job id twice while it waits, and runs it once across processes', async () => {
    const run = jest.fn(() => new Promise<void>((r) => setTimeout(r, 50)));
    const one = setup(run);
    const two = setup(run);
    await as(A, () => one.queue.add('note', {}, { jobId: 'reminder-1' }));
    await as(A, () => one.queue.add('note', {}, { jobId: 'reminder-1' }));
    expect(await rows()).toHaveLength(1);
    const ran = await Promise.all([one.svc.runParked(), two.svc.runParked()]);
    expect(ran[0] + ran[1]).toBe(1);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
