import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Employee } from '../../src/modules/hr/entities/employee.entity';
import {
  CandidateInterview,
  JobCandidate,
  JobOffer,
  JobRequisition,
} from '../../src/modules/hr/recruitment/recruitment.entity';
import { RecruitmentService } from '../../src/modules/hr/recruitment/recruitment.service';

/**
 * GAP-23 HR recruitment: requisition approval by another user, candidate
 * pipeline, interviews with feedback, offer release and acceptance, and hire
 * creating the employee and filling the requisition.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_recruitment_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(username: string, fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: username, username, isSystemAdmin: false }, fn);
const hr = <T>(fn: () => Promise<T>) => as('hr', fn);
const head = <T>(fn: () => Promise<T>) => as('head', fn);

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describePg('HR recruitment', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: RecruitmentService;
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
    svc = new RecruitmentService(
      ds.getRepository(JobRequisition),
      ds.getRepository(JobCandidate),
      ds.getRepository(CandidateInterview),
      ds.getRepository(JobOffer),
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

  const openRequisition = async (openings = 1) => {
    const r = await hr(() =>
      svc.createRequisition({
        title: 'CNC Programmer',
        openings,
        minSalary: 400000,
        maxSalary: 700000,
      }),
    );
    await hr(() => svc.submitRequisition(r.id));
    return head(() => svc.approveRequisition(r.id));
  };

  it('runs a requisition through to a hired employee', async () => {
    const r = await hr(() => svc.createRequisition({ title: 'CNC Programmer', openings: 1 }));
    expect(r).toMatchObject({ status: 'Draft', requestedBy: 'hr', filled: 0 });
    expect(r.requisitionNumber).toMatch(/^REQ-\d{4}-0001$/);
    await expect(
      hr(() =>
        svc.addCandidate({ requisitionId: r.id, firstName: 'A', lastName: 'B', email: 'a@b.co' }),
      ),
    ).rejects.toThrow(/open requisition/);

    await hr(() => svc.submitRequisition(r.id));
    await expect(hr(() => svc.approveRequisition(r.id))).rejects.toThrow(/you raised/);
    const rejected = await head(() => svc.rejectRequisition(r.id, 'Budget not approved yet'));
    expect(rejected).toMatchObject({
      status: 'Rejected',
      rejectionReason: 'Budget not approved yet',
    });
    await hr(() => svc.submitRequisition(r.id));
    const open = await head(() => svc.approveRequisition(r.id));
    expect(open).toMatchObject({ status: 'Open', approvedBy: 'head' });
    await expect(head(() => svc.approveRequisition(r.id))).rejects.toThrow(/is Open/);

    const c = await hr(() =>
      svc.addCandidate({
        requisitionId: r.id,
        firstName: 'Meera',
        lastName: 'Nair',
        email: 'Meera@Example.com',
        skills: 'Fanuc, CAM',
      }),
    );
    expect(c).toMatchObject({ stage: 'Applied', email: 'meera@example.com' });
    await expect(
      hr(() =>
        svc.addCandidate({
          requisitionId: r.id,
          firstName: 'M',
          lastName: 'N',
          email: 'meera@example.com',
        }),
      ),
    ).rejects.toThrow(/already applied/);

    await hr(() => svc.moveCandidate(c.id, 'Screening'));
    await expect(
      hr(() =>
        svc.createOffer(c.id, {
          annualCtc: 600000,
          joiningDate: inDays(30),
          expiryDate: inDays(7),
        }),
      ),
    ).rejects.toThrow(/interview stage/);

    const past = new Date(Date.now() - 3600_000).toISOString();
    const i1 = await hr(() =>
      svc.scheduleInterview(c.id, { scheduledAt: past, interviewer: 'Ravi' }),
    );
    expect(i1).toMatchObject({ round: 1, status: 'Scheduled' });
    expect((await hr(() => svc.getCandidate(c.id))).stage).toBe('Interview');
    await expect(
      hr(() =>
        svc.createOffer(c.id, {
          annualCtc: 600000,
          joiningDate: inDays(30),
          expiryDate: inDays(7),
        }),
      ),
    ).rejects.toThrow(/recommending hire/);
    await hr(() =>
      svc.recordFeedback(i1.id, {
        rating: 4,
        recommendation: 'Hire',
        feedback: 'Strong on G-code',
      }),
    );
    const future = await hr(() =>
      svc.scheduleInterview(c.id, {
        scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
        interviewer: 'Head',
      }),
    );
    expect(future.round).toBe(2);
    await expect(
      hr(() => svc.recordFeedback(future.id, { rating: 5, recommendation: 'Hire', feedback: 'x' })),
    ).rejects.toThrow(/taken place/);
    await expect(
      hr(() =>
        svc.createOffer(c.id, {
          annualCtc: 600000,
          joiningDate: inDays(30),
          expiryDate: inDays(7),
        }),
      ),
    ).rejects.toThrow(/scheduled interviews/);
    await hr(() => svc.closeInterview(future.id, 'Cancelled'));

    await expect(
      hr(() =>
        svc.createOffer(c.id, { annualCtc: 600000, joiningDate: inDays(3), expiryDate: inDays(7) }),
      ),
    ).rejects.toThrow(/joining date/);
    const offer = await hr(() =>
      svc.createOffer(c.id, {
        annualCtc: 600000,
        joiningDate: inDays(30),
        expiryDate: inDays(7),
        probationMonths: 6,
      }),
    );
    expect(offer).toMatchObject({ status: 'Draft', positionTitle: 'CNC Programmer' });
    expect((await hr(() => svc.getCandidate(c.id))).stage).toBe('Offer');
    await expect(
      hr(() =>
        svc.createOffer(c.id, { annualCtc: 1, joiningDate: inDays(30), expiryDate: inDays(7) }),
      ),
    ).rejects.toThrow();

    await expect(hr(() => svc.sendOffer(offer.id))).rejects.toThrow(/you raised/);
    await expect(hr(() => svc.hire(c.id, {}))).rejects.toThrow(/not accepted/);
    expect(await head(() => svc.sendOffer(offer.id))).toMatchObject({
      status: 'Sent',
      sentBy: 'head',
    });
    await hr(() => svc.acceptOffer(offer.id));

    const hired = await hr(() => svc.hire(c.id, { dateOfBirth: '1995-04-02', gender: 'Female' }));
    expect(hired.requisitionStatus).toBe('Filled');
    const emp = await hr(() =>
      ds.getRepository(Employee).findOneByOrFail({ id: hired.employeeId }),
    );
    expect(emp).toMatchObject({
      firstName: 'Meera',
      lastName: 'Nair',
      personalEmail: 'meera@example.com',
      status: 'On Probation',
      companyId: A,
    });
    expect(emp.skills).toEqual(['Fanuc', 'CAM']);
    expect(Number(emp.ctc)).toBe(600000);
    expect(await hr(() => svc.getCandidate(c.id))).toMatchObject({
      stage: 'Hired',
      employeeId: emp.id,
    });
    expect(await hr(() => svc.getRequisition(r.id))).toMatchObject({ status: 'Filled', filled: 1 });
    await expect(hr(() => svc.hire(c.id, {}))).rejects.toThrow(/accepted offer/);

    // A second candidate with an accepted offer cannot be hired past the openings.
    const c2 = (await hr(() =>
      ds.getRepository(JobCandidate).save(
        ds.getRepository(JobCandidate).create({
          companyId: A,
          candidateNumber: 'CAN-X-2',
          requisitionId: r.id,
          firstName: 'Second',
          lastName: 'Person',
          email: 's@example.com',
          stage: 'Offer',
        } as any),
      ),
    )) as unknown as JobCandidate;
    await hr(() =>
      ds.getRepository(JobOffer).save(
        ds.getRepository(JobOffer).create({
          ...offer,
          id: undefined,
          offerNumber: 'OFR-X-2',
          candidateId: c2.id,
          status: 'Accepted',
        } as any),
      ),
    );
    await expect(hr(() => svc.hire(c2.id, {}))).rejects.toThrow(/already filled/);
    expect(await hr(() => svc.getRequisition(r.id))).toMatchObject({ filled: 1 });
    expect(await hr(() => svc.getCandidate(c2.id))).toMatchObject({ stage: 'Offer' });

    // Another company sees none of it.
    expect(await as('x', () => svc.listRequisitions(), B)).toEqual([]);
    const s = await hr(() => svc.summary());
    expect(s.byStage.Hired).toBe(1);
  });

  it('declined offers, withdrawals and cancelled requisitions close the pipeline', async () => {
    const r = await openRequisition(2);
    const add = (email: string) =>
      hr(() => svc.addCandidate({ requisitionId: r.id, firstName: 'C', lastName: email, email }));
    const c1 = await add('c1@x.co');
    const c2 = await add('c2@x.co');
    const c3 = await add('c3@x.co');

    const past = new Date(Date.now() - 3600_000).toISOString();
    const i = await hr(() => svc.scheduleInterview(c1.id, { scheduledAt: past, interviewer: 'R' }));
    await hr(() =>
      svc.recordFeedback(i.id, { rating: 5, recommendation: 'Strong Hire', feedback: 'ok' }),
    );
    const o = await hr(() =>
      svc.createOffer(c1.id, { annualCtc: 500000, joiningDate: inDays(20), expiryDate: inDays(5) }),
    );
    await head(() => svc.sendOffer(o.id));
    await hr(() => svc.declineOffer(o.id, 'Counter offer'));
    expect(await hr(() => svc.getCandidate(c1.id))).toMatchObject({ stage: 'Withdrawn' });

    // Withdrawing an offer sends the candidate back to Interview; they can get a new one.
    const i2 = await hr(() =>
      svc.scheduleInterview(c2.id, { scheduledAt: past, interviewer: 'R' }),
    );
    await hr(() =>
      svc.recordFeedback(i2.id, { rating: 4, recommendation: 'Hire', feedback: 'ok' }),
    );
    const o2 = await hr(() =>
      svc.createOffer(c2.id, { annualCtc: 500000, joiningDate: inDays(20), expiryDate: inDays(5) }),
    );
    await hr(() => svc.withdrawOffer(o2.id, 'Budget revised'));
    expect((await hr(() => svc.getCandidate(c2.id))).stage).toBe('Interview');
    await hr(() =>
      svc.createOffer(c2.id, { annualCtc: 450000, joiningDate: inDays(20), expiryDate: inDays(5) }),
    );

    await hr(() => svc.scheduleInterview(c3.id, { scheduledAt: inDays(2), interviewer: 'R' }));
    await head(() => svc.cancelRequisition(r.id, 'Position frozen'));
    expect(await hr(() => svc.getCandidate(c3.id))).toMatchObject({ stage: 'Rejected' });
    expect((await hr(() => svc.listInterviews({ candidateId: c3.id })))[0].status).toBe(
      'Cancelled',
    );
    // A candidate at the offer stage keeps their offer; cancel doesn't touch them.
    expect((await hr(() => svc.getCandidate(c2.id))).stage).toBe('Offer');
    await expect(hr(() => svc.deleteRequisition(r.id))).rejects.toThrow(/cancel it instead/);
  });
});
