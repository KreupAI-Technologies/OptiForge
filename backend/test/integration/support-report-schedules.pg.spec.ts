import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { SupportAgent } from '../../src/modules/support/entities/support-agent.entity';
import { SupportTicketCategory } from '../../src/modules/support/entities/support-ticket-category.entity';
import { SupportReportTemplate } from '../../src/modules/support/entities/support-report-template.entity';
import { SupportReportSchedule } from '../../src/modules/support/entities/support-report-schedule.entity';
import { SupportAnalyticsService } from '../../src/modules/support/services/support-analytics.service';
import { SupportReportScheduleService } from '../../src/modules/support/services/support-report-schedule.service';
import { SupportReportSenderService } from '../../src/modules/support/services/support-report-sender.service';

/**
 * GAP-23 Support: scheduled reports are sent. A due schedule is claimed once
 * across concurrent runners, rendered from its company's tickets only, emailed
 * with the file attached, and its outcome and next run recorded.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'support_test_report_schedules';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: 'u', username: 'u', isSystemAdmin: false }, fn);

describePg('Support scheduled report sender', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let schedules: SupportReportScheduleService;
  let sender: SupportReportSenderService;
  const mails: Array<{ to: string; attachments: any[] }> = [];
  const url = () => {
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    return u.toString();
  };

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    ds = new DataSource({
      type: 'postgres',
      url: url(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'A', $2), ($3, 'B', $4)`,
      [A, A, B, B],
    );
    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    const analytics = new SupportAnalyticsService(
      prisma,
      ds.getRepository(SupportTicketCategory),
      ds.getRepository(SupportAgent),
      ds.getRepository(SupportReportTemplate),
    );
    const email: any = {
      sendMail: async (to: string, _s: string, _h: string, _t: string, attachments: any[]) => {
        mails.push({ to, attachments });
        return true;
      },
    };
    schedules = new SupportReportScheduleService(
      ds.getRepository(SupportReportSchedule),
      ds.getRepository(SupportReportTemplate),
    );
    sender = new SupportReportSenderService(
      ds.getRepository(SupportReportSchedule),
      analytics,
      email,
    );

    const ticket = (companyId: string, n: number, priority: string, createdAt: Date) =>
      prisma.supportTicket.create({
        data: {
          companyId,
          ticketCode: `T${n}`,
          ticketNumber: `TKT-${n}`,
          channel: 'email',
          customerName: 'Harbour Grill',
          subject: 'Burner',
          description: 'x',
          ticketType: 'problem',
          priority,
          createdAt,
        },
      });
    await ticket(A, 1, 'high', new Date('2026-12-15T10:00:00Z'));
    await ticket(A, 2, 'high', new Date('2026-12-16T10:00:00Z'));
    await ticket(A, 3, 'low', new Date('2026-12-01T10:00:00Z')); // before the period
    await ticket(B, 4, 'high', new Date('2026-12-15T10:00:00Z')); // another company
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('validates schedules and times the first send', async () => {
    await expect(
      as(A, () =>
        schedules.create(A, { reportName: 'X', reportType: 'nope', recipients: ['a@x.io'] }),
      ),
    ).rejects.toThrow(/Report must be/);
    await expect(
      as(A, () =>
        schedules.create(A, {
          reportName: 'X',
          reportType: 'by_priority',
          recipients: ['not-an-email'],
        }),
      ),
    ).rejects.toThrow(/not an email/);
    await expect(
      as(A, () => schedules.create(A, { reportName: 'X', format: 'powerpoint' })),
    ).rejects.toThrow(/Format/);
    const s = await as(A, () =>
      schedules.create(A, {
        reportName: 'Weekly SLA',
        reportType: 'by_priority',
        frequency: 'weekly',
        dayOfWeek: 'Monday',
        time: '09:00',
        format: 'csv',
        recipients: ['ops@a.io', 'lead@a.io'],
        lastRunStatus: 'success',
      } as any),
    );
    expect(s.dayOfWeek).toBe('monday');
    expect(s.lastRunStatus ?? null).toBeNull();
    expect(new Date(s.nextRunAt).getUTCDay()).toBe(1);
    const paused = await as(A, () => schedules.update(A, s.id, { isActive: false }));
    expect(paused.nextRunAt).toBeNull();
    const resumed = await as(A, () => schedules.update(A, s.id, { isActive: true }));
    expect(resumed.nextRunAt).not.toBeNull();
    await as(A, () => schedules.update(A, s.id, { isActive: false }));
  });

  it('sends a due period once across concurrent runners, from its own company only', async () => {
    const repo = ds.getRepository(SupportReportSchedule);
    const s = await as(A, () =>
      schedules.create(A, {
        reportName: 'Priority mix',
        reportType: 'by_priority',
        frequency: 'weekly',
        dayOfWeek: 'monday',
        time: '09:00',
        format: 'csv',
        recipients: ['ops@a.io'],
      }),
    );
    await repo.update({ id: s.id }, { nextRunAt: new Date('2026-12-21T09:00:00Z') });
    mails.length = 0;
    const now = new Date('2026-12-21T09:05:00Z');
    const results = await Promise.all([sender.runDue(now), sender.runDue(now), sender.runDue(now)]);
    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    const mine = mails.filter((m) => m.to === 'ops@a.io');
    expect(mine).toHaveLength(1);
    const csv = mine[0].attachments[0].content.toString('utf8');
    expect(mine[0].attachments[0].filename).toBe('priority-mix-2026-12-21.csv');
    // Period 14-21 Dec, company A: two high tickets, the low one is older and B's is not counted
    expect(csv).toMatch(/\r\nhigh,100,2,/);
    expect(csv).not.toMatch(/\r\nlow,/);

    const after = await repo.findOneByOrFail({ id: s.id });
    expect(after).toMatchObject({
      lastRunStatus: 'success',
      lastError: null,
      lastDeliveredCount: 1,
      lastRowCount: 1,
      runCount: 1,
    });
    expect(after.nextRunAt).toEqual(new Date('2026-12-28T09:00:00Z'));

    // Nothing is due any more
    mails.length = 0;
    expect(await sender.runDue(now)).toBe(0);
    expect(mails.filter((m) => m.to === 'ops@a.io')).toHaveLength(0);
  });

  it('runs a schedule now without moving its next run, and records a failure', async () => {
    const repo = ds.getRepository(SupportReportSchedule);
    const s = await as(A, () =>
      schedules.create(A, {
        reportName: 'Exec',
        reportType: 'summary',
        frequency: 'daily',
        format: 'excel',
        recipients: ['ceo@a.io'],
      }),
    );
    const before = await repo.findOneByOrFail({ id: s.id });
    mails.length = 0;
    const out = await as(A, () => sender.runNow(A, s.id));
    expect(out.outcome.status).toBe('success');
    expect(out.nextRunAt).toEqual(before.nextRunAt);
    expect(mails[0].attachments[0].filename).toMatch(/\.xlsx$/);
    // B cannot run A's schedule
    await expect(as(B, () => sender.runNow(B, s.id))).rejects.toThrow(/not found/);
    await repo.update({ id: s.id }, { recipients: [] });
    const failed = await as(A, () => sender.runNow(A, s.id));
    expect(failed).toMatchObject({
      lastRunStatus: 'failed',
      lastError: 'The schedule has no valid recipients',
      runCount: 2,
    });
  });
});
