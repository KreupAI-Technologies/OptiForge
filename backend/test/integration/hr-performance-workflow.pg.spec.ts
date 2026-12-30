import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import {
  Employee,
  EmployeeStatus,
  EmploymentType,
} from '../../src/modules/hr/entities/employee.entity';
import { PerformanceGoal } from '../../src/modules/hr/entities/performance-goal.entity';
import {
  OverallRating,
  PerformanceReview,
  ReviewStatus,
} from '../../src/modules/hr/entities/performance-review.entity';
import { ReviewCycle } from '../../src/modules/hr/entities/review-cycle.entity';
import { PerformanceImprovementPlan } from '../../src/modules/hr/entities/performance-improvement-plan.entity';
import { PerformanceImprovementPlanService } from '../../src/modules/hr/services/performance-improvement-plan.service';
import { PerformanceWorkflowService } from '../../src/modules/hr/performance/performance-workflow.service';

/**
 * GAP-23 HR performance: launch a review cycle, self-assessment, manager review,
 * HR finalisation with weighted or calibrated rating, acknowledgement, cycle
 * close, goal progress; company isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_performance_workflow_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'it', username: 'it', isSystemAdmin: false }, fn);

describePg('HR performance workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: PerformanceWorkflowService;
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
      `INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2), ($3, 'Company B', $4)`,
      [A, A, B, B],
    );
    svc = new PerformanceWorkflowService(
      ds.getRepository(ReviewCycle),
      ds.getRepository(PerformanceReview),
      ds.getRepository(PerformanceGoal),
      ds,
    );
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('runs a cycle from launch to acknowledged, rated reviews', async () => {
    const emps = ds.getRepository(Employee);
    const mk = (code: string, first: string, status = EmployeeStatus.ACTIVE) =>
      as(() =>
        emps.save(
          emps.create({
            employeeCode: code,
            firstName: first,
            lastName: 'K',
            fullName: `${first} K`,
            employmentType: EmploymentType.FULL_TIME,
            joiningDate: '2020-01-01' as any,
            status,
            reportingManagerName: 'Asha Boss',
          }),
        ),
      );
    const ravi = await mk('E1', 'Ravi');
    await mk('E2', 'Neha');
    await mk('E3', 'Old', EmployeeStatus.RESIGNED);
    const cycles = ds.getRepository(ReviewCycle);
    const noDates = await as(() =>
      cycles
        .save(
          cycles.create({
            companyId: A,
            cycleCode: 'C0',
            cycleName: 'No dates',
            cycleType: 'annual',
            fiscalYear: '2026',
            startDate: null as any,
            endDate: null as any,
          }),
        )
        .catch(() => null),
    );
    if (noDates) await expect(as(() => svc.launch(noDates.id, {}))).rejects.toThrow(/dates/);
    const cyc = await as(() =>
      cycles.save(
        cycles.create({
          companyId: A,
          cycleCode: 'C1',
          cycleName: 'FY26 annual',
          cycleType: 'annual',
          fiscalYear: '2026',
          startDate: new Date('2026-04-01'),
          endDate: new Date('2027-03-31'),
          selfAppraisalWeightage: 20,
          managerReviewWeightage: 60,
        }),
      ),
    );

    const launched = await as(() => svc.launch(cyc.id, {}));
    expect([launched.created, launched.cycle.status]).toEqual([2, 'active']);
    expect((await as(() => svc.launch(cyc.id, {}))).created).toBe(0);
    // Concurrent relaunches create nothing twice.
    const again = await Promise.all([
      as(() => svc.launch(cyc.id, {})),
      as(() => svc.launch(cyc.id, {})),
    ]);
    expect(again.map((x) => x.created)).toEqual([0, 0]);
    const reviews = await as(() => svc.cycleReviews(cyc.id));
    const r = reviews.find((x) => x.employeeId === ravi.id)!;
    expect([r.status, r.employeeName, r.reviewerName]).toEqual([
      ReviewStatus.SELF_ASSESSMENT,
      'Ravi K',
      'Asha Boss',
    ]);
    expect(r.reviewNumber).toMatch(/^PR-\d{4}-\d{5}$/);

    await expect(
      as(() => svc.managerReview(r.id, { rating: 4, comments: 'x' }, true)),
    ).rejects.toThrow(/Self Assessment/);
    // 'it' acts as an HR officer here (no employee record behind the login).
    await expect(as(() => svc.managerReview(r.id, { rating: 4, comments: 'x' }))).rejects.toThrow(
      /Only the reviewer/,
    );
    await as(() =>
      svc.selfAssessment(r.id, { rating: 3, comments: 'Delivered the ERP rollout' }, true),
    );
    await expect(
      as(() => svc.selfAssessment(r.id, { rating: 5, comments: 'again' }, true)),
    ).rejects.toThrow(/Manager Review/);
    // The reviewed employee cannot rate themselves, whatever their login is called.
    await expect(
      TenantContext.run(
        {
          companyId: A,
          userId: 'u-ravi',
          username: 'rk.login',
          employeeId: ravi.id,
          isSystemAdmin: false,
        } as any,
        () => svc.managerReview(r.id, { rating: 5, comments: 'Great' }, true),
      ),
    ).rejects.toThrow(/cannot review yourself/);
    await as(() =>
      svc.managerReview(
        r.id,
        { rating: 4, comments: 'Solid year', strengths: ['Ownership'] },
        true,
      ),
    );
    await expect(as(() => svc.finalize(r.id, { calibratedRating: 5 }))).rejects.toThrow(
      /needs a note/,
    );
    const done = await as(() => svc.finalize(r.id, {}));
    // (3*20 + 4*60) / 80 = 3.75 -> Exceeds Expectations
    expect([done.status, Number(done.finalRating), done.overallRating]).toEqual([
      ReviewStatus.COMPLETED,
      3.75,
      OverallRating.EXCEEDS_EXPECTATIONS,
    ]);
    const ack = await as(() => svc.acknowledge(r.id, 'Agreed', true));
    expect(ack.isEmployeeAcknowledged).toBe(true);
    await expect(as(() => svc.acknowledge(r.id, undefined, true))).rejects.toThrow(/already/);

    await expect(as(() => svc.close(cyc.id))).rejects.toThrow(/still open/);
    const other = reviews.find((x) => x.id !== r.id)!;
    await expect(as(() => svc.cancel(other.id, ' '))).rejects.toThrow(/reason/);
    await as(() => svc.cancel(other.id, 'Left mid-cycle'));
    expect((await as(() => svc.close(cyc.id))).status).toBe('completed');

    const goals = ds.getRepository(PerformanceGoal);
    const g = await as(() =>
      goals.save(
        goals.create({
          companyId: A,
          recordType: 'set-goal',
          title: 'Cut scrap 10%',
          status: 'not_started',
          data: {},
        }),
      ),
    );
    await as(() => svc.goalProgress(g.id, { progress: 40 }));
    await expect(as(() => svc.goalProgress(g.id, { progress: 20 }))).rejects.toThrow(/add a note/);
    const full = await as(() => svc.goalProgress(g.id, { progress: 100, note: 'Done' }));
    expect([full.status, full.data.progress, full.data.updates.length]).toEqual([
      'completed',
      100,
      2,
    ]);
    await expect(as(() => svc.goalProgress(g.id, { progress: 90, note: 'x' }))).rejects.toThrow(
      /completed/,
    );

    await expect(
      as(() => svc.selfAssessment(r.id, { rating: 3, comments: 'x' }, true), B),
    ).rejects.toThrow(/not found/);
  });

  it('rates a review the manager writes outside a cycle, with no self rating to weigh in', async () => {
    const repo = ds.getRepository(PerformanceReview);
    const base = await as(() => repo.findOneByOrFail({ status: ReviewStatus.COMPLETED }));
    const written = await as(() =>
      repo.save(
        repo.create({
          reviewNumber: 'PR-WRITTEN-1',
          employeeId: base.employeeId,
          employeeName: base.employeeName,
          reviewType: base.reviewType,
          cycle: base.cycle,
          status: ReviewStatus.SCHEDULED,
        }),
      ),
    );
    const rated = await as(() =>
      svc.managerReview(written.id, { rating: 4, comments: 'Good' }, true),
    );
    expect([rated.status, Number(rated.managerRating)]).toEqual([ReviewStatus.HR_REVIEW, 4]);
    const final = await as(() => svc.finalize(written.id, {}));
    expect(Number(final.finalRating)).toBe(4);
  });

  it('moves a PIP only along its allowed outcomes', async () => {
    const pips = new PerformanceImprovementPlanService(
      ds.getRepository(PerformanceImprovementPlan),
    );
    await expect(
      as(() =>
        pips.create({
          companyId: A,
          employeeName: 'Ravi',
          startDate: '2026-05-01',
          endDate: '2026-04-01',
        }),
      ),
    ).rejects.toThrow(/ends before/);
    const draft = await as(() =>
      pips.create({ companyId: A, employeeName: 'Ravi', status: 'draft' }),
    );
    expect(draft.status).toBe('draft');
    await expect(as(() => pips.transition(draft.id, 'active'))).rejects.toThrow(
      /start and end dates/,
    );
    await as(() => pips.update(draft.id, { startDate: '2026-04-01', endDate: '2026-06-30' }));
    await as(() => pips.transition(draft.id, 'active'));
    await expect(as(() => pips.transition(draft.id, 'passed'))).rejects.toThrow(/review notes/);
    await as(() => pips.transition(draft.id, 'extended', 'Needs 30 more days'));
    const passed = await as(() => pips.transition(draft.id, 'passed', 'Targets met'));
    expect([passed.status, passed.outcome, passed.progress]).toEqual([
      'passed',
      'Targets met',
      100,
    ]);
    await expect(as(() => pips.transition(draft.id, 'active'))).rejects.toThrow(/cannot become/);
  });
});
