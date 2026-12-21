import 'reflect-metadata';
import * as fs from 'fs';
import * as path from 'path';
import {
  RunOncePerSchedule,
  ScheduledJobLock,
  scheduleSlot,
} from '../../../../src/common/jobs/run-once-per-schedule';

/** Fake repository: one shared table, as two replicas would see it. */
function fakeRuns() {
  const rows = new Map<string, any>();
  const key = (r: any) => `${r.jobName}|${new Date(r.slot).toISOString()}`;
  return {
    rows,
    createQueryBuilder: () => {
      let values: any;
      const qb: any = {
        insert: () => qb,
        into: () => qb,
        values: (v: any) => ((values = v), qb),
        orIgnore: () => qb,
        returning: () => qb,
        execute: async () => {
          if (rows.has(key(values))) return { raw: [] };
          rows.set(key(values), { ...values });
          return { raw: [{ jobName: values.jobName }] };
        },
      };
      return qb;
    },
    update: async (where: any, patch: any) => {
      const r = rows.get(key(where));
      if (r) Object.assign(r, patch);
    },
    delete: async () => undefined,
  };
}

describe('RunOncePerSchedule', () => {
  afterEach(() => new ScheduledJobLock(fakeRuns() as any).onModuleDestroy());

  it('rounds a firing to its minute', () => {
    expect(scheduleSlot(new Date('2026-12-19T10:00:00.400Z')).toISOString()).toBe(
      '2026-12-19T10:00:00.000Z',
    );
    expect(scheduleSlot(new Date('2026-12-19T09:59:58.000Z')).toISOString()).toBe(
      '2026-12-19T10:00:00.000Z',
    );
  });

  it('runs a firing once when two replicas fire it', async () => {
    const runs = fakeRuns();
    const replicaA = new ScheduledJobLock(runs as any);
    const replicaB = new ScheduledJobLock(runs as any);
    const calls: string[] = [];
    class Job {
      constructor(private readonly who: string) {}
      @RunOncePerSchedule('test.job')
      async run() {
        calls.push(this.who);
      }
    }
    replicaA.onModuleInit();
    await new Job('A').run();
    replicaB.onModuleInit();
    await new Job('B').run();
    expect(calls).toEqual(['A']);
    expect([...runs.rows.values()][0].status).toBe('done');
  });

  it('records a failed run and rethrows', async () => {
    const runs = fakeRuns();
    new ScheduledJobLock(runs as any).onModuleInit();
    class Job {
      @RunOncePerSchedule('test.failing')
      async run() {
        throw new Error('boom');
      }
    }
    await expect(new Job().run()).rejects.toThrow('boom');
    const row = [...runs.rows.values()][0];
    expect(row.status).toBe('failed');
    expect(row.error).toBe('boom');
  });

  it('keeps metadata set by decorators written above it', () => {
    const KEY = 'test:meta';
    const Meta = (): MethodDecorator => (_t, _k, d: PropertyDescriptor) => {
      Reflect.defineMetadata(KEY, 'kept', d.value);
    };
    class Job {
      @RunOncePerSchedule('test.meta')
      @Meta()
      async run() {}
    }
    expect(Reflect.getMetadata(KEY, Job.prototype.run)).toBe('kept');
  });

  it('runs directly when no lock service is up', async () => {
    let ran = false;
    class Job {
      @RunOncePerSchedule('test.direct')
      async run() {
        ran = true;
      }
    }
    await new Job().run();
    expect(ran).toBe(true);
  });
});

describe('every @Cron runs once per firing across replicas', () => {
  const SRC = path.resolve(__dirname, '../../../../src');
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return walk(p);
      return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [p] : [];
    });
  const sources = walk(SRC).map((f) => ({
    f: path.relative(SRC, f),
    src: fs.readFileSync(f, 'utf8'),
  }));

  it('each @Cron method also has @RunOncePerSchedule', () => {
    const missing: string[] = [];
    for (const { f, src } of sources) {
      const lines = src.split('\n');
      lines.forEach((line, i) => {
        if (!/^\s*@Cron\(/.test(line)) return;
        // The method's decorator block: walk to the method signature both ways.
        let a = i;
        while (a > 0 && /^\s*@/.test(lines[a - 1])) a--;
        let b = i;
        while (b + 1 < lines.length && /^\s*@/.test(lines[b + 1])) b++;
        if (!lines.slice(a, b + 1).some((l) => /@RunOncePerSchedule\(/.test(l)))
          missing.push(`${f}:${i + 1}`);
      });
    }
    expect(missing).toEqual([]);
  });

  it('job names are unique', () => {
    const names = sources.flatMap(({ src }) =>
      [...src.matchAll(/@RunOncePerSchedule\('([^']+)'\)/g)].map((m) => m[1]),
    );
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});
