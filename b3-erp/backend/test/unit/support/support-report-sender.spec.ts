import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import {
  nextRunAfter,
  periodEnding,
  SupportReportSenderService,
} from '../../../src/modules/support/services/support-report-sender.service';

const at = (iso: string) => new Date(iso);

describe('support scheduled reports: due calculation', () => {
  it('daily runs at the time today, or tomorrow once it has passed', () => {
    const s = { frequency: 'daily', dayOfWeek: null as any, time: '09:30' };
    expect(nextRunAfter(s, at('2026-12-17T08:00:00Z'))).toEqual(at('2026-12-17T09:30:00Z'));
    expect(nextRunAfter(s, at('2026-12-17T09:30:00Z'))).toEqual(at('2026-12-18T09:30:00Z'));
  });

  it('weekly runs on the chosen day (Monday by default)', () => {
    // 2026-12-17 is a Thursday
    expect(
      nextRunAfter(
        { frequency: 'weekly', dayOfWeek: 'friday', time: '07:00' },
        at('2026-12-17T12:00:00Z'),
      ),
    ).toEqual(at('2026-12-18T07:00:00Z'));
    expect(
      nextRunAfter(
        { frequency: 'weekly', dayOfWeek: null as any, time: '09:00' },
        at('2026-12-17T12:00:00Z'),
      ),
    ).toEqual(at('2026-12-21T09:00:00Z'));
    expect(
      nextRunAfter(
        { frequency: 'weekly', dayOfWeek: 'thursday', time: '09:00' },
        at('2026-12-17T12:00:00Z'),
      ),
    ).toEqual(at('2026-12-24T09:00:00Z'));
  });

  it('monthly on the 1st, quarterly on the 1st of the quarter', () => {
    expect(
      nextRunAfter(
        { frequency: 'monthly', dayOfWeek: null as any, time: '06:00' },
        at('2026-12-17T12:00:00Z'),
      ),
    ).toEqual(at('2027-01-01T06:00:00Z'));
    expect(
      nextRunAfter(
        { frequency: 'quarterly', dayOfWeek: null as any, time: '06:00' },
        at('2026-11-02T00:00:00Z'),
      ),
    ).toEqual(at('2027-01-01T06:00:00Z'));
    expect(
      nextRunAfter(
        { frequency: 'quarterly', dayOfWeek: null as any, time: '06:00' },
        at('2026-01-01T05:00:00Z'),
      ),
    ).toEqual(at('2026-01-01T06:00:00Z'));
    expect(
      nextRunAfter({ frequency: 'hourly', dayOfWeek: null as any, time: '06:00' }, new Date()),
    ).toBeNull();
  });

  it('a send covers the period ending at its slot', () => {
    expect(periodEnding('weekly', at('2026-12-21T09:00:00Z'))).toEqual({
      from: at('2026-12-14T09:00:00Z'),
      to: at('2026-12-21T09:00:00Z'),
    });
    expect(periodEnding('monthly', at('2027-01-01T06:00:00Z')).from).toEqual(
      at('2026-12-01T06:00:00Z'),
    );
  });
});

describe('support scheduled reports: claim and send', () => {
  const table = {
    title: 'SLA',
    dataset: 'by_priority',
    from: '',
    to: '',
    columns: [
      { key: 'label', header: 'Priority' },
      { key: 'total', header: 'Tickets' },
    ],
    rows: [{ label: 'high', total: 3 }],
  };

  function setup(opts: { affected?: number; mail?: boolean[] } = {}) {
    const updates: any[] = [];
    const qb: any = {
      update: () => qb,
      set: (v: any) => {
        qb._set = v;
        return qb;
      },
      where: (sql: string, p: any) => {
        qb._where = [[sql, p]];
        return qb;
      },
      andWhere: (sql: string, p?: any) => {
        qb._where.push([sql, p]);
        return qb;
      },
      execute: jest.fn(async () => {
        updates.push({ set: qb._set, where: qb._where });
        const isClaim = qb._where.some(([sql]: [string]) => sql.includes('= :slot'));
        return { affected: isClaim ? (opts.affected ?? 1) : 1 };
      }),
    };
    const repo: any = {
      find: jest.fn(),
      createQueryBuilder: () => qb,
    };
    const analytics: any = { reportFor: jest.fn(async () => table) };
    const results = [...(opts.mail ?? [true, true])];
    const email: any = { sendMail: jest.fn(async () => results.shift() ?? true) };
    return {
      svc: new SupportReportSenderService(repo, analytics, email),
      repo,
      analytics,
      email,
      updates,
    };
  }

  const schedule = (over: any = {}) => ({
    id: 's1',
    companyId: 'c1',
    reportName: 'Weekly SLA',
    reportType: 'by_priority',
    frequency: 'weekly',
    dayOfWeek: 'monday',
    time: '09:00',
    format: 'excel',
    recipients: ['a@x.io', 'b@x.io'],
    isActive: true,
    nextRunAt: at('2026-12-21T09:00:00Z'),
    ...over,
  });

  it('claims the slot, sends the period as an XLSX attachment to every recipient and records success', async () => {
    const { svc, email, analytics, updates } = setup();
    const now = at('2026-12-21T09:05:00Z');
    const out = await svc.runScheduled(schedule() as any, now);
    expect(out).toMatchObject({ status: 'success', delivered: 2, rows: 1 });
    // claim: conditional on the slot, moves to next Monday
    expect(updates[0].where).toEqual(
      expect.arrayContaining([['"nextRunAt" = :slot', { slot: at('2026-12-21T09:00:00Z') }]]),
    );
    expect(updates[0].set).toMatchObject({
      nextRunAt: at('2026-12-28T09:00:00Z'),
      lastRunStatus: 'running',
    });
    expect(analytics.reportFor).toHaveBeenCalledWith(
      'by_priority',
      'Weekly SLA',
      at('2026-12-14T09:00:00Z'),
      at('2026-12-21T09:00:00Z'),
    );
    expect(email.sendMail).toHaveBeenCalledTimes(2);
    const [to, subject, , , attachments] = email.sendMail.mock.calls[0];
    expect(to).toBe('a@x.io');
    expect(subject).toContain('Weekly SLA');
    expect(attachments[0].filename).toBe('weekly-sla-2026-12-21.xlsx');
    expect(Buffer.isBuffer(attachments[0].content)).toBe(true);
    expect(attachments[0].content.subarray(0, 2).toString()).toBe('PK');
    expect(updates[1].set).toMatchObject({
      lastRunStatus: 'success',
      lastError: null,
      lastDeliveredCount: 2,
      lastRowCount: 1,
    });
  });

  it('sends nothing when another instance claimed the slot first', async () => {
    const { svc, email, analytics } = setup({ affected: 0 });
    expect(await svc.runScheduled(schedule() as any, at('2026-12-21T09:05:00Z'))).toBeNull();
    expect(analytics.reportFor).not.toHaveBeenCalled();
    expect(email.sendMail).not.toHaveBeenCalled();
  });

  it('gives an untimed schedule its first slot without sending', async () => {
    const { svc, email, updates } = setup();
    expect(
      await svc.runScheduled(schedule({ nextRunAt: null }) as any, at('2026-12-17T12:00:00Z')),
    ).toBeNull();
    expect(updates[0].set).toEqual({ nextRunAt: at('2026-12-21T09:00:00Z') });
    expect(updates[0].where).toEqual(expect.arrayContaining([['"nextRunAt" IS NULL', undefined]]));
    expect(email.sendMail).not.toHaveBeenCalled();
  });

  it('records partial and failed sends with the reason', async () => {
    const a = setup({ mail: [true, false] });
    expect(
      await a.svc.runScheduled(schedule({ format: 'csv' }) as any, at('2026-12-21T09:05:00Z')),
    ).toMatchObject({
      status: 'partial',
      error: '1 of 2 email(s) could not be sent',
    });
    expect(a.email.sendMail.mock.calls[0][4][0]).toMatchObject({ contentType: 'text/csv' });
    const b = setup();
    expect(
      await b.svc.runScheduled(schedule({ recipients: [] }) as any, at('2026-12-21T09:05:00Z')),
    ).toMatchObject({
      status: 'failed',
      error: 'The schedule has no valid recipients',
    });
  });

  it('runs due schedules in their own company and skips ones without a company', async () => {
    const { svc, repo } = setup();
    repo.find.mockResolvedValue([schedule({ companyId: null, id: 'x' }), schedule()]);
    const seen: Array<string | null | undefined> = [];
    jest.spyOn(svc, 'runScheduled').mockImplementation(async (s: any) => {
      seen.push(`${s.id}:${TenantContext.companyId()}`);
      return { status: 'success', error: null, rows: 1, delivered: 1, recipients: 1 };
    });
    expect(await svc.runDue(at('2026-12-21T09:05:00Z'))).toBe(1);
    expect(seen).toEqual(['s1:c1']);
  });
});
