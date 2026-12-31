import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { PrismaService } from '../../src/modules/prisma/prisma.service';
import { SupportAgent } from '../../src/modules/support/entities/support-agent.entity';
import { SupportTicketCategory } from '../../src/modules/support/entities/support-ticket-category.entity';
import { SupportSlaSetting } from '../../src/modules/support/entities/support-sla-setting.entity';
import { SupportAutomationRule } from '../../src/modules/support/entities/support-automation-rule.entity';
import { SupportAssignmentRule } from '../../src/modules/support/entities/support-assignment-rule.entity';
import { SupportAssignmentSettings } from '../../src/modules/support/entities/support-assignment-settings.entity';
import { SupportResponseTemplate } from '../../src/modules/support/entities/support-response-template.entity';
import { SupportAutomationRun } from '../../src/modules/support/entities/support-automation-run.entity';
import { SLATrackingService } from '../../src/modules/support/services/sla-tracking.service';
import { SupportTicketCategoryService } from '../../src/modules/support/services/support-ticket-category.service';
import { SupportAutomationEngineService } from '../../src/modules/support/services/support-automation-engine.service';
import { SupportDeskService } from '../../src/modules/support/services/support-desk.service';

/**
 * GAP-23 Support: tickets run through their lifecycle with history; SLA due
 * times come from the company's SLA settings (or defaults); the first public
 * reply stops the response clock; SLA checks flag breaches and escalate by
 * the configured steps; another company sees nothing.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'support_desk_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(companyId: string, username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const desk = <T>(fn: () => Promise<T>) => as(A, 'desk', fn);

describePg('Support desk tickets and SLA', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let svc: SupportDeskService;
  let agentId: string;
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
    svc = new SupportDeskService(
      prisma,
      new SLATrackingService(ds.getRepository(SupportSlaSetting)),
      ds.getRepository(SupportAgent),
      ds.getRepository(SupportTicketCategory),
    );
    const agent = await desk(() =>
      ds
        .getRepository(SupportAgent)
        .save(ds.getRepository(SupportAgent).create({ name: 'Meera', team: 'Tier 1' })),
    );
    agentId = agent.id;
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs a ticket through its lifecycle with history and CSAT', async () => {
    await expect(
      desk(() => svc.create({ subject: 'No flame', description: 'Burner 2 will not light' })),
    ).rejects.toThrow(/customer/);
    const t = await desk(() =>
      svc.create({
        subject: 'No flame',
        description: 'Burner 2 will not light',
        priority: 'urgent',
        customerName: 'Harbour Grill',
      }),
    );
    expect(t).toMatchObject({
      status: 'new',
      ticketNumber: 'TKT-000001',
      priority: 'urgent',
      slaStatus: 'on_track',
    });
    // P0 default: 15 minute response, 4 hour resolution, round the clock
    const created = new Date(t.createdAt).getTime();
    expect(new Date(t.firstResponseDue!).getTime() - created).toBeLessThan(16 * 60_000);
    expect(
      Math.round((new Date(t.resolutionDue!).getTime() - created) / 60_000),
    ).toBeGreaterThanOrEqual(239);

    await expect(desk(() => svc.resolve(t.id, 'Replaced igniter'))).rejects.toThrow(
      /Cannot resolve a ticket that is new/,
    );
    const assigned = await desk(() => svc.assign(t.id, agentId));
    expect(assigned).toMatchObject({
      status: 'assigned',
      assignedAgentName: 'Meera',
      assignedTeam: 'Tier 1',
    });
    await desk(() => svc.comment(t.id, 'Checked the logs', true));
    let v = await desk(() => svc.get(t.id));
    expect(v.firstResponseAt).toBeNull();
    v = await desk(() => svc.comment(t.id, 'A technician is on the way', false));
    expect(v.firstResponseAt).not.toBeNull();
    expect(v.firstResponseBreached).toBe(false);
    await desk(() => svc.start(t.id));
    await desk(() => svc.pend(t.id, 'Waiting for site access'));
    await desk(() => svc.start(t.id));
    const resolved = await desk(() => svc.resolve(t.id, 'Replaced igniter'));
    expect(resolved).toMatchObject({ status: 'resolved', resolvedBy: 'desk', slaStatus: 'met' });
    await desk(() => svc.rate(t.id, 5, 'Quick'));
    await desk(() => svc.close(t.id));
    const reopened = await desk(() => svc.reopen(t.id, 'Fault came back'));
    expect(reopened).toMatchObject({ status: 'in_progress', reopenCount: 1, csatScore: 5 });
    expect(reopened.comments).toHaveLength(2);
    expect(reopened.history.map((h: any) => h.action)).toEqual([
      'created',
      'assigned',
      'note_added',
      'replied',
      'started',
      'pending',
      'resumed',
      'resolved',
      'csat_recorded',
      'closed',
      'reopened',
    ]);
    await expect(as(B, 'other', () => svc.get(t.id))).rejects.toThrow(/not found/);
    expect(await as(B, 'other', () => svc.list())).toHaveLength(0);
  });

  it('uses the saved SLA settings, flags breaches and escalates by the steps', async () => {
    for (const open of await desk(() => svc.list({ status: 'in_progress' }))) {
      await desk(() => svc.cancel(open.id, 'Out of this test'));
    }
    await desk(() =>
      ds.getRepository(SupportSlaSetting).save(
        ds.getRepository(SupportSlaSetting).create({
          slaConfigs: [
            {
              priority: 'P1',
              responseTime: 30,
              responseUnit: 'minutes',
              resolutionTime: 2,
              resolutionUnit: 'hours',
              escalationLevel1: 50,
              escalationLevel2: 100,
              escalationLevel3: 0,
              businessHoursOnly: false,
            },
          ],
          businessHours: [],
          escalationRules: [{ level: 1, escalateTo: 'Shift lead', active: true }],
          notifications: {},
        } as any),
      ),
    );
    const t = await desk(() =>
      svc.create({
        subject: 'Oven alarm',
        description: 'E4 on display',
        priority: 'high',
        customerName: 'Cafe Uno',
      }),
    );
    expect(
      Math.round((new Date(t.resolutionDue!).getTime() - new Date(t.createdAt).getTime()) / 60_000),
    ).toBe(120);

    const created = new Date(t.createdAt).getTime();
    let r = await desk(() => svc.runSlaChecks(new Date(created + 70 * 60_000)));
    expect(r).toMatchObject({ escalated: [t.ticketNumber], breachesFlagged: 1 }); // response missed
    let v = await desk(() => svc.get(t.id));
    expect(v).toMatchObject({
      escalationLevel: 1,
      escalatedTo: 'Shift lead',
      firstResponseBreached: true,
    });

    r = await desk(() => svc.runSlaChecks(new Date(created + 70 * 60_000)));
    expect(r.escalated).toEqual([]); // idempotent

    r = await desk(() => svc.runSlaChecks(new Date(created + 125 * 60_000)));
    expect(r).toMatchObject({ escalated: [t.ticketNumber], breachesFlagged: 1 });
    v = await desk(() => svc.get(t.id));
    expect(v).toMatchObject({
      escalationLevel: 2,
      escalatedTo: 'Support manager',
      resolutionBreached: true,
      slaStatus: 'breached',
    });

    const dash = await desk(() => svc.slaDashboard());
    expect(dash).toMatchObject({ usingDefaults: false, breachedOpen: 1, escalatedOpen: 1 });
    expect(dash.byPriority.high).toMatchObject({ total: 1, open: 1, breached: 1 });
    expect((await desk(() => svc.list({ sla: 'breached' }))).map((x) => x.id)).toEqual([t.id]);
    expect((await desk(() => svc.list({ escalated: true }))).map((x) => x.id)).toEqual([t.id]);
    expect(await desk(() => svc.listPage({ sla: 'breached' }, 1, 10))).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 10,
    });
    const all = await desk(() => svc.list({}));
    const paged = await desk(() => svc.listPage({}, 1, 1));
    expect(paged).toMatchObject({ total: all.length, pageSize: 1 });
    expect(paged.items).toHaveLength(1);
    // Pages follow the list order, and the counts cover every match, not the page.
    const second = await desk(() => svc.listPage({}, 2, 1));
    if (all.length > 1) expect(second.items[0].id).toBe(all[1].id);
    expect(paged.counts).toEqual({
      urgent: all.filter((x) => x.priority === 'urgent').length,
      unassigned: all.filter(
        (x) =>
          !x.assignedAgentId && ['new', 'assigned', 'in_progress', 'pending'].includes(x.status),
      ).length,
      atRisk: all.filter((x) => x.slaStatus === 'at_risk').length,
      breached: all.filter((x) => x.slaStatus === 'breached').length,
    });
    expect((await desk(() => svc.listPage({ sla: 'breached' }, 1, 10))).counts.breached).toBe(1);
    // A missed first response alone (resolution still on track) shows under breaches.
    const late = await desk(() =>
      svc.create({
        subject: 'No reply yet',
        description: 'Waiting',
        priority: 'low',
        customerName: 'Walk-in',
      }),
    );
    await ds.query(`UPDATE support_tickets SET "firstResponseBreached" = true WHERE id = $1`, [
      late.id,
    ]);
    expect((await desk(() => svc.list({ sla: 'breached' }))).map((x) => x.id).sort()).toEqual(
      [t.id, late.id].sort(),
    );
    // company B has no settings: defaults apply
    expect((await as(B, 'other', () => svc.slaDashboard())).usingDefaults).toBe(true);
  });

  it('routes a ticket by its category and reports per-category figures', async () => {
    const cats = new SupportTicketCategoryService(ds.getRepository(SupportTicketCategory));
    await expect(
      desk(() => cats.create({ companyId: A, name: 'Gas', defaultPriority: 'asap' })),
    ).rejects.toThrow(/Default priority/);
    const cat = await desk(() =>
      cats.create({
        companyId: A,
        name: 'Gas leaks',
        defaultPriority: 'urgent',
        defaultTeam: 'Field',
        defaultAgentId: agentId,
      }),
    );
    expect(cat.categoryCode).toMatch(/^CAT-\d{3}$/);
    const t = await desk(() =>
      svc.create({
        subject: 'Smell of gas',
        description: 'Near the range',
        categoryId: cat.id,
        customerName: 'Cafe Uno',
      }),
    );
    expect(t).toMatchObject({
      priority: 'urgent',
      assignedTeam: 'Field',
      assignedAgentId: agentId,
      status: 'assigned',
      categoryId: cat.id,
    });
    // Prisma reads the category the TypeORM side created
    expect(
      await desk(() => prisma.ticketCategory.findFirst({ where: { id: cat.id } })),
    ).toMatchObject({
      categoryCode: cat.categoryCode,
      defaultPriority: 'urgent',
    });
    const stats = await desk(() => svc.categoryStats());
    expect(stats.find((s) => s.id === cat.id)).toMatchObject({
      tickets: 1,
      open: 1,
      defaultAgentName: 'Meera',
    });
    expect(await as(B, 'other', () => svc.categoryStats())).toHaveLength(0);

    const meera = (await desk(() => svc.agentStats())).find((a) => a.id === agentId)!;
    expect(meera).toMatchObject({ name: 'Meera', openTickets: 1, csat: 5 });
    expect(meera.resolvedThisMonth).toBeGreaterThanOrEqual(0);
    expect(await as(B, 'other', () => svc.agentStats())).toHaveLength(0);
  });

  it('treats a ticket stored as `open` (the column default) as open', async () => {
    const t = await desk(() =>
      svc.create({
        subject: 'Imported',
        description: 'From the old portal',
        customerName: 'Cafe Dos',
      }),
    );
    await ds.query(
      `UPDATE support_tickets SET status = 'open', "assignedAgentId" = NULL WHERE id = $1`,
      [t.id],
    );
    const assigned = await desk(() => svc.assign(t.id, agentId));
    expect(assigned.status).toBe('assigned');
    await ds.query(`UPDATE support_tickets SET status = 'open' WHERE id = $1`, [t.id]);
    expect((await desk(() => svc.start(t.id))).status).toBe('in_progress');
    await ds.query(`UPDATE support_tickets SET status = 'open' WHERE id = $1`, [t.id]);
    const meera = (await desk(() => svc.agentStats())).find((a) => a.id === agentId)!;
    expect(meera.openTickets).toBeGreaterThanOrEqual(1);
    await ds.query(
      `UPDATE support_tickets SET "resolutionDue" = now() - interval '1 hour', "resolutionBreached" = false WHERE id = $1`,
      [t.id],
    );
    await desk(() => svc.runSlaChecks());
    const [row] = await ds.query(`SELECT "resolutionBreached" FROM support_tickets WHERE id = $1`, [
      t.id,
    ]);
    expect(row.resolutionBreached).toBe(true);
  });

  describe('automation rules that wait', () => {
    const HOUR = 3_600_000;
    let engine: SupportAutomationEngineService;
    const rule = (name: string, trigger: object, actions: object[], activeSince: Date) =>
      desk(() =>
        ds.getRepository(SupportAutomationRule).save(
          ds.getRepository(SupportAutomationRule).create({
            ruleId: name,
            name,
            trigger,
            actions,
            active: true,
            activeSince,
          } as object) as SupportAutomationRule,
        ),
      );
    const ticket = (subject: string) =>
      desk(() => svc.create({ subject, description: 'Clock test', customerName: 'Cafe Uno' }));
    const row = async (id: string) =>
      (await ds.query(`SELECT status, tags FROM support_tickets WHERE id = $1`, [id]))[0];

    beforeAll(() => {
      engine = new SupportAutomationEngineService(
        prisma,
        svc,
        {} as never,
        ds.getRepository(SupportAutomationRule),
        ds.getRepository(SupportAssignmentRule),
        ds.getRepository(SupportAssignmentSettings),
        ds.getRepository(SupportAgent),
        ds.getRepository(SupportTicketCategory),
        ds.getRepository(SupportResponseTemplate),
        ds.getRepository(SupportAutomationRun),
      );
    });
    afterEach(() => ds.query(`DELETE FROM support_automation_rules`));

    it('closes a resolved ticket after its time, once, and leaves older ones alone', async () => {
      const [late, old] = [await ticket('Late'), await ticket('Old')];
      for (const [t, hours] of [
        [late, 10],
        [old, 100],
      ] as const) {
        await ds.query(`DELETE FROM support_ticket_history WHERE "ticketId" = $1`, [t.id]);
        await ds.query(
          `UPDATE support_tickets SET status = 'resolved', "resolvedAt" = now() - $2::interval WHERE id = $1`,
          [t.id, `${hours} hours`],
        );
      }
      await rule(
        'close',
        {
          type: 'Time-based',
          conditions: [],
          criteria: [
            { field: 'Status', operator: 'equals', value: 'resolved' },
            { field: 'Hours In Status', operator: 'at least', value: '72' },
          ],
        },
        [{ type: 'Update Status', value: 'closed', details: '' }],
        new Date(),
      );
      const at = (hours: number) => new Date(Date.now() + hours * HOUR);
      expect(await desk(() => engine.runClockRules(at(61)))).toEqual({ applied: 0, failed: 0 });
      expect((await desk(() => engine.runClockRules(at(63)))).applied).toBeGreaterThanOrEqual(1);
      expect((await row(late.id)).status).toBe('closed');
      expect((await row(old.id)).status).toBe('resolved');
      expect(await desk(() => engine.runClockRules(at(64)))).toEqual({ applied: 0, failed: 0 });
      // Another company has no rules and sees none of this.
      expect(await as(B, 'other', () => engine.runClockRules(at(64)))).toEqual({
        applied: 0,
        failed: 0,
      });
    });

    it('tags an open ticket when most of its time is used', async () => {
      const t = await ticket('Runs out');
      await rule(
        'warn',
        {
          type: 'SLA Threshold',
          conditions: [],
          criteria: [{ field: 'Time Used %', operator: 'at least', value: '80' }],
        },
        [{ type: 'Add Tag', value: 'sla-warning', details: '' }],
        new Date(),
      );
      await desk(() => engine.runClockRules(new Date()));
      expect((await row(t.id)).tags ?? []).not.toContain('sla-warning');
      await desk(() => engine.runClockRules(new Date(Date.now() + 2000 * HOUR)));
      expect((await row(t.id)).tags).toContain('sla-warning');
    });

    it('answers a status change made by a person, not one made by a rule', async () => {
      const t = await ticket('Moves');
      await rule(
        'moved',
        {
          type: 'Status Changed',
          conditions: [],
          criteria: [{ field: 'Status', operator: 'equals', value: 'assigned' }],
        },
        [{ type: 'Add Tag', value: 'handed-out', details: '' }],
        new Date(),
      );
      const before = await desk(() => engine.statusOf(t.id));
      expect(await desk(() => engine.onTicketChanged(t.id, before))).toBe(false);
      await desk(() => svc.assign(t.id, agentId));
      expect(await desk(() => engine.onTicketChanged(t.id, before))).toBe(true);
      expect((await row(t.id)).tags).toContain('handed-out');
    });
  });
});
