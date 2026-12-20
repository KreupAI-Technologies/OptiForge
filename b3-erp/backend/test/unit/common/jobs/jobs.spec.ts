import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import { Process } from '@nestjs/bull';
import { BULL_MODULE_QUEUE_PROCESS } from '@nestjs/bull/dist/bull.constants';
import { bullRootOptions } from '../../../../src/common/jobs/bull-options';
import { JobsService } from '../../../../src/common/jobs/jobs.service';
import { JOB_TENANT_KEY, TenantJob } from '../../../../src/common/jobs/tenant-job';
import { UNIMPLEMENTED_JOBS } from '../../../../src/common/jobs/unimplemented-jobs';
import { TenantContext } from '../../../../src/common/tenancy/tenant-context';

const SRC = path.join(__dirname, '../../../../src');
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.ts') ? [p] : [];
  });
const sources = walk(SRC).map((f) => ({ f, s: fs.readFileSync(f, 'utf8') }));

const CO = '00000000-0000-4000-8000-0000000000a1';
const inCompany = <T>(fn: () => T) =>
  TenantContext.run({ companyId: CO, userId: 'u1', username: 'ann', isSystemAdmin: false }, fn);

describe('background jobs (GAP-13)', () => {
  describe('@TenantJob', () => {
    class Worker {
      seen: unknown;
      @Process('demo')
      @TenantJob()
      handle(job: any) {
        this.seen = TenantContext.companyId();
        return 'done';
      }
    }

    it('runs the handler in the company the job was queued for, keeping @Process', async () => {
      const w = new Worker();
      expect(Reflect.getMetadata(BULL_MODULE_QUEUE_PROCESS, Worker.prototype.handle)).toEqual({
        name: 'demo',
      });
      expect(
        await w.handle({ data: { [JOB_TENANT_KEY]: { companyId: CO, isSystemAdmin: false } } }),
      ).toBe('done');
      expect(w.seen).toBe(CO);
      w.handle({ data: {} });
      expect(w.seen).toBeUndefined();
    });

    it('is on every @Process handler, right below it', () => {
      const missing = sources.flatMap(({ f, s }) =>
        [...s.matchAll(/^[ \t]*@Process\([^\n]*\)\n(\s*)(\S[^\n]*)/gm)]
          .filter((m) => m[2] !== '@TenantJob()')
          .map((m) => `${path.relative(SRC, f)}: ${m[0].split('\n')[0].trim()}`),
      );
      expect(missing).toEqual([]);
    });
  });

  it('UNIMPLEMENTED_JOBS lists exactly the queued job names nobody handles', () => {
    const all = sources.map((x) => x.s).join('\n');
    const queued = new Set([...all.matchAll(/[Qq]ueue\.add\(\s*'([^']+)'/g)].map((m) => m[1]));
    const handled = new Set([...all.matchAll(/@Process\(\s*'([^']+)'/g)].map((m) => m[1]));
    const unhandled = [...queued].filter((n) => !handled.has(n)).sort();
    expect([...UNIMPLEMENTED_JOBS].sort()).toEqual(unhandled);
  });

  it('Bull uses REDIS_URL like the readiness check, and fails fast while Redis is away', () => {
    const opts = bullRootOptions({ REDIS_URL: 'rediss://:pw@cache.example.org:6380/2' } as any);
    const client = opts.createClient!('client', {} as any) as any;
    const blocking = opts.createClient!('bclient', {} as any) as any;
    try {
      expect(client.options).toMatchObject({
        host: 'cache.example.org',
        port: 6380,
        db: 2,
        password: 'pw',
        enableOfflineQueue: false,
      });
      expect(client.options.tls).toBeDefined();
      expect(blocking.options).toMatchObject({
        maxRetriesPerRequest: null,
        enableReadyCheck: false,
      });
    } finally {
      client.disconnect();
      blocking.disconnect();
    }
  });

  describe('JobsService.enqueue', () => {
    const fakeQueue = (status: string, add = jest.fn().mockResolvedValue({ id: 'j1' })) =>
      ({
        name: 'workflow',
        client: { status },
        add,
        on: jest.fn(),
      }) as any;
    const service = () => {
      const saved: any[] = [];
      const repo = {
        create: (x: any) => x,
        save: jest.fn(async (x: any) => saved.push(x)),
      };
      const svc = new JobsService({ getProviders: () => [] } as any, {} as any, repo as any);
      return { svc, saved, repo };
    };

    it('hands the job to Redis with the caller company and a job id', async () => {
      const { svc } = service();
      const add = jest.fn().mockResolvedValue({ id: 'j1' });
      const q = fakeQueue('ready', add);
      svc.adopt(q);
      await inCompany(() => q.add('send-email', { to: 'x' }, { delay: 5 }));
      expect(add).toHaveBeenCalledWith(
        'send-email',
        { to: 'x', [JOB_TENANT_KEY]: expect.objectContaining({ companyId: CO, username: 'ann' }) },
        expect.objectContaining({ delay: 5, jobId: expect.any(String) }),
      );
    });

    it('parks the job in the database at once while Redis is down', async () => {
      const { svc, saved } = service();
      const add = jest.fn();
      const q = fakeQueue('reconnecting', add);
      svc.adopt(q);
      const started = Date.now();
      expect(await inCompany(() => q.add('send-email', { to: 'x' }))).toBeNull();
      expect(Date.now() - started).toBeLessThan(500);
      expect(add).not.toHaveBeenCalled();
      expect(saved).toEqual([
        expect.objectContaining({
          companyId: CO,
          queueName: 'workflow',
          jobName: 'send-email',
          options: { jobId: expect.any(String) },
          lastError: 'Redis is not connected',
        }),
      ]);
    });

    it('parks the job when Redis takes too long, so the request does not hang', async () => {
      jest.useFakeTimers();
      try {
        const { svc, saved } = service();
        const q = fakeQueue(
          'ready',
          jest.fn(() => new Promise(() => undefined)),
        );
        svc.adopt(q);
        const pending = inCompany(() => q.add('send-email', { to: 'x' }));
        await jest.advanceTimersByTimeAsync(3100);
        expect(await pending).toBeNull();
        expect(saved[0].lastError).toMatch(/did not answer/);
      } finally {
        jest.useRealTimers();
      }
    });

    it('skips job types nobody handles', async () => {
      const { svc, saved } = service();
      const add = jest.fn();
      const q = fakeQueue('ready', add);
      svc.adopt(q);
      // Nothing is unhandled today; list one for the test.
      const list = UNIMPLEMENTED_JOBS as Set<string>;
      list.add('nobody-handles-this');
      try {
        expect(await q.add('nobody-handles-this', {})).toBeNull();
      } finally {
        list.delete('nobody-handles-this');
      }
      expect(add).not.toHaveBeenCalled();
      expect(saved).toEqual([]);
    });
  });
});
