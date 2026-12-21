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
import { JoinerService, STANDARD_STEPS } from '../../src/modules/hr/onboarding/joiner.service';
import {
  CandidateInterview,
  JobCandidate,
  JobOffer,
  JobRequisition,
} from '../../src/modules/hr/recruitment/recruitment.entity';
import { RecruitmentService } from '../../src/modules/hr/recruitment/recruitment.service';
import { PrismaService } from '../../src/modules/prisma/prisma.service';

/**
 * GAP-23 HR onboarding: hire starts onboarding with the offer step done;
 * pre-joining (documents verified, background check and medical with an
 * outcome) -> joining day -> joining steps -> orientation -> completed.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_onboarding_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);
const hr = <T>(fn: () => Promise<T>) => as('hr', fn);
const head = <T>(fn: () => Promise<T>) => as('head', fn);
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describePg('HR onboarding', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let prisma: PrismaService;
  let joiners: JoinerService;
  let recruitment: RecruitmentService;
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
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [
      A,
      A,
    ]);
    process.env.DATABASE_URL = url();
    prisma = new PrismaService();
    joiners = new JoinerService(prisma, ds);
    recruitment = new RecruitmentService(
      ds.getRepository(JobRequisition),
      ds.getRepository(JobCandidate),
      ds.getRepository(CandidateInterview),
      ds.getRepository(JobOffer),
      ds,
      joiners,
    );
  });

  afterAll(async () => {
    await prisma?.$disconnect();
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  const hire = async () => {
    const r = await hr(() => recruitment.createRequisition({ title: 'Welder', openings: 1 }));
    await hr(() => recruitment.submitRequisition(r.id));
    await head(() => recruitment.approveRequisition(r.id));
    const c = await hr(() =>
      recruitment.addCandidate({
        requisitionId: r.id,
        firstName: 'Ravi',
        lastName: 'S',
        email: 'ravi@x.co',
      }),
    );
    const i = await hr(() =>
      recruitment.scheduleInterview(c.id, {
        scheduledAt: new Date(Date.now() - 3600_000).toISOString(),
        interviewer: 'R',
      }),
    );
    await hr(() =>
      recruitment.recordFeedback(i.id, { rating: 4, recommendation: 'Hire', feedback: 'ok' }),
    );
    const o = await hr(() =>
      recruitment.createOffer(c.id, {
        annualCtc: 400000,
        joiningDate: inDays(14),
        expiryDate: inDays(7),
      }),
    );
    await head(() => recruitment.sendOffer(o.id));
    await hr(() => recruitment.acceptOffer(o.id));
    return hr(() => recruitment.hire(c.id, {}));
  };

  it('hire starts onboarding, which runs through its stages to completion', async () => {
    const hired = await hire();
    expect(hired.onboardingId).toBeTruthy();
    let p = await hr(() => joiners.get(hired.onboardingId!));
    expect(p).toMatchObject({
      status: 'in_progress',
      currentStage: 'pre_joining',
      offerAccepted: true,
      employeeId: hired.employeeId,
    });
    expect(p.checklistItems).toHaveLength(STANDARD_STEPS.length);
    await expect(hr(() => joiners.start({ employeeId: hired.employeeId }))).rejects.toThrow(
      /already being onboarded/,
    );

    const item = (name: string) => p.checklistItems.find((i) => i.itemName.startsWith(name))!;
    // Joining steps wait for pre-joining.
    await expect(
      hr(() => joiners.updateItem(p.id, item('ID card').id, { status: 'completed' })),
    ).rejects.toThrow(/pre-joining steps first/);
    await expect(hr(() => joiners.join(p.id, {}))).rejects.toThrow(/pre-joining steps first/);
    // Documents: the step completes itself when the mandatory ones are verified.
    await expect(
      hr(() => joiners.updateItem(p.id, item('Joining documents').id, { status: 'completed' })),
    ).rejects.toThrow(/Verify the documents/);
    for (const d of p.documents) {
      if (!d.isMandatory) continue;
      await hr(() =>
        joiners.updateDocument(p.id, d.id, {
          action: 'submit',
          documentUrl: 'https://files/x.pdf',
        }),
      );
      if (d.documentType === 'photo') {
        await expect(
          hr(() => joiners.updateDocument(p.id, d.id, { action: 'reject' })),
        ).rejects.toThrow(/why/);
        await hr(() =>
          joiners.updateDocument(p.id, d.id, { action: 'reject', rejectionReason: 'Blurred' }),
        );
        await hr(() => joiners.updateDocument(p.id, d.id, { action: 'submit' }));
      }
      p = await hr(() => joiners.updateDocument(p.id, d.id, { action: 'verify' }));
    }
    expect(p.documentsCollected).toBe(true);

    // Background check and medical need an outcome; a negative one holds the process.
    await expect(
      hr(() => joiners.updateItem(p.id, item('Background').id, { status: 'completed' })),
    ).rejects.toThrow(/outcome/);
    p = await hr(() =>
      joiners.updateItem(p.id, item('Background').id, {
        status: 'completed',
        outcome: 'discrepancy',
        remarks: 'Dates differ',
      }),
    );
    expect(p.status).toBe('on_hold');
    p = await hr(() =>
      joiners.updateItem(p.id, item('Background').id, { status: 'completed', outcome: 'clear' }),
    );
    expect(p.status).toBe('in_progress');
    p = await hr(() =>
      joiners.updateItem(p.id, item('Pre-employment').id, { status: 'completed', outcome: 'fit' }),
    );
    expect(p).toMatchObject({
      currentStage: 'joining',
      bgvCompleted: true,
      medicalCompleted: true,
    });

    await expect(
      hr(() => joiners.updateItem(p.id, item('ID card').id, { status: 'completed' })),
    ).rejects.toThrow(/joining day/);
    p = await hr(() => joiners.join(p.id, { actualJoiningDate: inDays(0) }));
    for (const n of ['First day', 'ID card', 'System access'])
      p = await hr(() => joiners.updateItem(p.id, item(n).id, { status: 'completed' }));
    await expect(
      hr(() => joiners.updateItem(p.id, item('Welcome kit').id, { status: 'skipped' })),
    ).rejects.toThrow(/why/);
    p = await hr(() =>
      joiners.updateItem(p.id, item('Welcome kit').id, {
        status: 'skipped',
        remarks: 'Remote joiner, posted later',
      }),
    );
    expect(p.currentStage).toBe('orientation');
    for (const n of [
      'HR induction',
      'Department induction',
      'Initial training',
      'Company policies',
    ]) {
      p = await hr(() => joiners.updateItem(p.id, item(n).id, { status: 'completed' }));
    }
    expect(p).toMatchObject({
      status: 'completed',
      completionPercentage: 100,
      policiesAcknowledged: true,
    });
    await expect(hr(() => joiners.cancel(p.id, 'x'))).rejects.toThrow(/completed/);
    const s = await hr(() => joiners.summary());
    expect(s.completedThisMonth).toBe(1);
  });

  it('starts onboarding for an existing employee and cancels it', async () => {
    const e = await hr(() =>
      ds.getRepository(Employee).save(
        ds.getRepository(Employee).create({
          employeeCode: 'J1',
          firstName: 'Lata',
          lastName: 'M',
          employmentType: EmploymentType.FULL_TIME,
          status: EmployeeStatus.ACTIVE,
        }),
      ),
    );
    await expect(hr(() => joiners.start({ employeeId: e.id }))).rejects.toThrow(/joining date/);
    const p = await hr(() => joiners.start({ employeeId: e.id, expectedJoiningDate: inDays(10) }));
    expect(p.offerAccepted).toBe(false);
    const c = await hr(() => joiners.cancel(p.id, 'Did not join'));
    expect(c.status).toBe('cancelled');
    await expect(
      hr(() => joiners.start({ employeeId: e.id, expectedJoiningDate: inDays(10) })),
    ).resolves.toMatchObject({ status: 'in_progress' });
  });
});
