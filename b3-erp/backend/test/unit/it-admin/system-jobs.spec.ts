import { Cron, CronExpression } from '@nestjs/schedule';
import { RunOncePerSchedule, SCHEDULED_JOBS } from '../../../src/common/jobs/run-once-per-schedule';
import {
  cronOf,
  nextRunOf,
  SystemJobsService,
} from '../../../src/modules/it-admin/services/system-jobs.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

class SampleJobs {
  calls: Array<string | undefined> = [];
  @Cron(CronExpression.EVERY_HOUR)
  @RunOncePerSchedule('test.sample')
  async tick() {
    this.calls.push(TenantContext.companyId());
  }
}

describe('system scheduled jobs', () => {
  const runs: any[] = [
    {
      jobName: 'test.sample',
      slot: new Date(),
      startedAt: new Date(Date.now() - 5000),
      finishedAt: new Date(Date.now() - 3000),
      status: 'failed',
      error: 'Company X broke',
      host: 'h1',
    },
  ];
  const repo = {
    find: jest.fn(async () => runs),
    count: jest.fn(async () => runs.length),
  };
  const instance = new SampleJobs();
  const svc = new SystemJobsService({ get: () => instance } as any, repo as any);
  const as =
    (isSystemAdmin: boolean) =>
    <T>(fn: () => Promise<T>) =>
      TenantContext.run({ companyId: 'c1', userId: 'u', username: 'u', isSystemAdmin }, fn);

  it('registers decorated jobs with their cron schedule', () => {
    const job = SCHEDULED_JOBS.find((j) => j.jobName === 'test.sample')!;
    expect(job).toBeDefined();
    expect(cronOf(job)).toBe(CronExpression.EVERY_HOUR);
    const next = nextRunOf(CronExpression.EVERY_HOUR)!;
    expect(next.getTime()).toBeGreaterThan(Date.now());
    expect(next.getUTCMinutes()).toBe(0);
  });

  it('lists jobs with last run; errors only for system admins', async () => {
    const list = await as(false)(() => svc.list());
    const row = list.find((j) => j.jobName === 'test.sample')!;
    expect(row).toMatchObject({
      module: 'test',
      cron: CronExpression.EVERY_HOUR,
      runs30d: 1,
      failed30d: 1,
      avgDurationMs: 2000,
    });
    expect(row.lastRun?.error).toMatch(/system administrators/);
    const admin = (await as(true)(() => svc.list())).find((j) => j.jobName === 'test.sample')!;
    expect(admin.lastRun?.error).toBe('Company X broke');
  });

  it('only a system admin can run a job, and it runs outside the caller company', async () => {
    await expect(as(false)(() => svc.runNow('test.sample'))).rejects.toThrow(
      /system administrator/,
    );
    repo.count.mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    const res = await as(true)(() => svc.runNow('test.sample'));
    expect(res.ran).toBe(true);
    expect(instance.calls).toEqual([undefined]);
    await expect(as(true)(() => svc.runNow('nope'))).rejects.toThrow(/No scheduled job/);
  });
});
