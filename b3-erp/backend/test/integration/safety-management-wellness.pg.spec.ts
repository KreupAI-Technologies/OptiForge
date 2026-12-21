import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { SafetyTraining } from '../../src/modules/hr/entities/safety-training.entity';
import { SafetyTrainingService } from '../../src/modules/hr/services/safety-training.service';
import { SafetyWellness } from '../../src/modules/hr/entities/safety-wellness.entity';
import { SafetyWellnessService } from '../../src/modules/hr/services/safety-wellness.service';

/**
 * GAP-23 safety: policies (publish by someone else, versions,
 * acknowledgements), safety training records, the safety committee
 * (members, minutes, actions) and occupational health (checkups,
 * programmes, exposure monitoring, ergonomics).
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'safety_mgmt_wellness_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);

describePg('Safety management and wellness workflows', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let mgmt: SafetyTrainingService;
  let wellness: SafetyWellnessService;

  beforeAll(async () => {
    admin = new DataSource({ type: 'postgres', url: baseUrl });
    await admin.initialize();
    await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${DB}`);
    installTenantQueryFilter();
    const u = new URL(baseUrl!);
    u.pathname = `/${DB}`;
    ds = new DataSource({
      type: 'postgres',
      url: u.toString(),
      entities: [ENTITIES_GLOB],
      migrations: [MIGRATIONS_GLOB],
      migrationsTableName: MIGRATIONS_TABLE,
      subscribers: [TenantSubscriber],
      extra: { max: 4 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    mgmt = new SafetyTrainingService(ds.getRepository(SafetyTraining));
    wellness = new SafetyWellnessService(ds.getRepository(SafetyWellness));
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const today = new Date().toISOString().slice(0, 10);

  it('Policies, training and committee', async () => {
    const p = await as('hse', () =>
      mgmt.createPolicy({
        title: 'Lock-out tag-out',
        category: 'Operational Safety',
        owner: 'HSE head',
      }),
    );
    expect(p).toMatchObject({ code: 'SP-001', status: 'draft', version: '1.0' });
    await expect(as('hse', () => mgmt.publishPolicy(p.id))).rejects.toThrow(/cannot publish/);
    const live = await as('plant-head', () => mgmt.publishPolicy(p.id));
    expect(live).toMatchObject({ status: 'active', effectiveDate: today });
    await as('emp1', () => mgmt.acknowledgePolicy(p.id));
    await expect(as('emp1', () => mgmt.acknowledgePolicy(p.id))).rejects.toThrow(
      /already acknowledged/,
    );
    const v2 = await as('hse', () => mgmt.revisePolicy(p.id, 'Add contractor isolation'));
    expect(v2).toMatchObject({ status: 'draft', version: '2.0' });
    expect(v2.meta.history[0]).toMatchObject({ version: '1.0', acknowledged: 1 });
    await expect(as('hse', () => mgmt.publishPolicy(p.id))).rejects.toThrow(/cannot publish/);
    // Whoever edits the draft cannot publish it either.
    await as('plant-head', () =>
      mgmt.updatePolicy(p.id, {
        title: 'Lock-out tag-out v2',
        category: 'Operational Safety',
        owner: 'HSE head',
      }),
    );
    await expect(as('plant-head', () => mgmt.publishPolicy(p.id))).rejects.toThrow(
      /cannot publish/,
    );
    const live2 = await as('ops-head', () => mgmt.publishPolicy(p.id));
    expect(live2.meta.acknowledgements).toHaveLength(0);
    // Concurrent acknowledgements are all kept.
    await Promise.all(
      ['emp2', 'emp3', 'emp4'].map((u) => as(u, () => mgmt.acknowledgePolicy(p.id))),
    );
    expect((await mgmt.findOne(p.id)).meta.acknowledgements).toHaveLength(3);
    await expect(as('hse', () => mgmt.remove(p.id))).rejects.toThrow(/kept/);

    const t = await as('hse', () =>
      mgmt.scheduleTraining({
        title: 'Forklift refresher',
        category: 'Forklift',
        memberName: 'Ravi',
        trainer: 'Ext',
        scheduledDate: today,
        validityMonths: 24,
      }),
    );
    expect(t.code).toMatch(/^STR-\d{4}-0001$/);
    const done = await as('hse', () => mgmt.completeTraining(t.id, { passed: true, score: 88 }));
    expect(done.status).toBe('completed');
    expect(done.reviewDate! > today).toBe(true);
    await expect(as('hse', () => mgmt.completeTraining(t.id, { passed: true }))).rejects.toThrow(
      /completed/,
    );

    await as('hse', () =>
      mgmt.addMember({ memberName: 'Meera', role: 'Chairperson', termEnds: '2099-01-01' }),
    );
    await expect(
      as('hse', () =>
        mgmt.addMember({ memberName: 'Anil', role: 'Chairperson', termEnds: '2099-01-01' }),
      ),
    ).rejects.toThrow(/already has a Chairperson/);
    const mt = await as('hse', () =>
      mgmt.scheduleMeeting({ title: 'Q4 safety committee', scheduledDate: today }),
    );
    await expect(
      as('hse', () => mgmt.recordMinutes(mt.id, { minutes: 'x', attendees: ['Meera'] })),
    ).rejects.toThrow(/two attendees/);
    const { meeting, actions } = await as('hse', () =>
      mgmt.recordMinutes(mt.id, {
        minutes: 'Reviewed near misses',
        attendees: ['Meera', 'Ravi'],
        actions: [{ title: 'Repaint walkways', owner: 'Maint', due: today, priority: 'High' }],
      }),
    );
    expect(meeting).toMatchObject({ status: 'completed', participants: 2 });
    expect(actions[0]).toMatchObject({ recordType: 'committee-action', status: 'open' });
    const a = await as('maint', () => mgmt.completeAction(actions[0].id, 'Done'));
    expect(a.status).toBe('done');

    // Generic create is only for procedures.
    await expect(
      mgmt.create({ companyId: A, recordType: 'policy', title: 'x' } as any),
    ).rejects.toThrow(/policy, training/);
  });

  it('Checkups, programmes, exposures and ergonomics', async () => {
    const c = await as('ohc', () =>
      wellness.scheduleCheckup({
        employeeName: 'Ravi',
        category: 'Annual',
        scheduledDate: today,
        provider: 'OHC',
      }),
    );
    await expect(
      as('ohc', () =>
        wellness.scheduleCheckup({
          employeeName: 'Ravi',
          category: 'Annual',
          scheduledDate: today,
          provider: 'OHC',
        }),
      ),
    ).rejects.toThrow(/already has/);
    await expect(
      as('ohc', () =>
        wellness.recordCheckup(c.id, { result: 'Fit with restrictions', nextDueMonths: 12 }),
      ),
    ).rejects.toThrow(/restrictions/);
    const r = await as('ohc', () =>
      wellness.recordCheckup(c.id, {
        result: 'Fit with restrictions',
        restrictions: 'No work at height',
        nextDueMonths: 6,
      }),
    );
    expect(r).toMatchObject({ status: 'completed', riskLevel: 'Medium' });
    expect(r.nextDue! > today).toBe(true);

    const end = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const prog = await as('hr', () =>
      wellness.createProgram({
        title: 'Step challenge',
        category: 'Physical fitness',
        scheduledDate: today,
        endDate: end,
        capacity: 1,
      }),
    );
    const joined = await as('emp1', () => wellness.enroll(prog.id));
    expect(joined.participants).toBe(1);
    await expect(as('emp2', () => wellness.enroll(prog.id))).rejects.toThrow(/full/);
    await expect(as('emp1', () => wellness.enroll(prog.id))).rejects.toThrow(/already enrolled/);
    const left = await as('emp1', () => wellness.withdraw(prog.id));
    expect(left.participants).toBe(0);

    const ok = await as('ohc', () =>
      wellness.recordExposure({
        exposureType: 'Noise',
        title: 'Press shop',
        value: 80,
        limit: 85,
        unit: 'dB(A)',
      }),
    );
    expect(ok).toMatchObject({ status: 'within-limit', riskLevel: 'Medium' });
    await expect(as('ohc', () => wellness.resolveExposure(ok.id, 'x'))).rejects.toThrow(
      /Only an exceeded/,
    );
    const bad = await as('ohc', () =>
      wellness.recordExposure({
        exposureType: 'Dust',
        title: 'Grinding',
        value: 12,
        limit: 10,
        unit: 'mg/m3',
      }),
    );
    expect(bad).toMatchObject({ status: 'exceeded', riskLevel: 'High' });
    const fixed = await as('ohc', () =>
      wellness.resolveExposure(bad.id, 'Local exhaust ventilation fitted'),
    );
    expect(fixed.status).toBe('resolved');

    const e = await as('ohc', () =>
      wellness.scheduleErgo({
        employeeName: 'Anu',
        title: 'Assembly bench 3',
        scheduledDate: today,
        provider: 'Physio',
      }),
    );
    await expect(
      as('ohc', () => wellness.recordErgo(e.id, { score: 65, recommendations: [] })),
    ).rejects.toThrow(/High risk/);
    const res = await as('ohc', () =>
      wellness.recordErgo(e.id, {
        score: 65,
        recommendations: ['Raise bench 10 cm', 'Anti-fatigue mat'],
      }),
    );
    expect(res).toMatchObject({ status: 'action-required', riskLevel: 'High' });
    await as('maint', () => wellness.completeRecommendation(e.id, 0));
    const fin = await as('maint', () => wellness.completeRecommendation(e.id, 1));
    expect(fin.status).toBe('completed');
    await expect(as('ohc', () => wellness.remove(fin.id))).rejects.toThrow(/kept/);
  });
});
