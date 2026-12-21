import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { CertificationTracking } from '../../src/modules/hr/entities/certification-tracking.entity';
import { TrainingAttendance } from '../../src/modules/hr/entities/training-attendance.entity';
import { TrainingEnrollment } from '../../src/modules/hr/entities/training-enrollment.entity';
import { TrainingProgram } from '../../src/modules/hr/entities/training-program.entity';
import { TrainingSchedule } from '../../src/modules/hr/entities/training-schedule.entity';
import { TrainingWaitlist } from '../../src/modules/hr/entities/training-waitlist.entity';
import { TrainingWorkflowService } from '../../src/modules/hr/training/training-workflow.service';

/**
 * GAP-23 HR training: publish a program, enrol into a batch with seats and a
 * waitlist, approve/reject, record attendance and complete with a score that
 * issues a certification on a pass; company isolation.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'hr_training_workflow_it';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b2';
const as = <T>(fn: () => Promise<T>, companyId = A) =>
  TenantContext.run({ companyId, userId: 'it', username: 'it', isSystemAdmin: false }, fn);

describePg('HR training workflow', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: TrainingWorkflowService;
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
    svc = new TrainingWorkflowService(
      ds.getRepository(TrainingProgram),
      ds.getRepository(TrainingEnrollment),
      ds.getRepository(TrainingAttendance),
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

  it('runs a program from draft to certified participants', async () => {
    const programs = ds.getRepository(TrainingProgram);
    const prog = await as(() =>
      programs.save(
        programs.create({
          companyId: A,
          code: 'TRN-1',
          title: 'Forklift operation',
          duration: 16,
          capacity: 3,
          enrolled: 0,
          certification: true,
          status: 'draft',
        }),
      ),
    );
    await expect(as(() => svc.enrol(prog.id, { employeeName: 'Ravi' }))).rejects.toThrow(
      /only open on an active/,
    );
    expect((await as(() => svc.publish(prog.id))).status).toBe('active');
    const batch = await as(() =>
      ds.getRepository(TrainingSchedule).save(
        ds.getRepository(TrainingSchedule).create({
          companyId: A,
          programId: prog.id,
          title: 'Batch 1',
          startDate: '2026-01-05',
          capacity: 2,
          enrolled: 0,
          status: 'scheduled',
        }),
      ),
    );

    // The same person enrolling twice at once takes one seat, not two.
    const twice = await Promise.allSettled([
      as(() =>
        svc.enrol(prog.id, { employeeName: 'Ravi', employeeCode: 'E1', scheduleId: batch.id }),
      ),
      as(() =>
        svc.enrol(prog.id, { employeeName: 'Ravi', employeeCode: 'E1', scheduleId: batch.id }),
      ),
    ]);
    expect(twice.map((t) => t.status).sort()).toEqual(['fulfilled', 'rejected']);
    const r1 = (twice.find((t) => t.status === 'fulfilled') as PromiseFulfilledResult<any>).value;
    expect(r1.outcome).toBe('enrolled');
    expect((await as(() => programs.findOneByOrFail({ id: prog.id }))).enrolled).toBe(1);
    await expect(
      as(() => svc.enrol(prog.id, { employeeName: 'Ravi S', employeeCode: 'E1' })),
    ).rejects.toThrow(/already holds a seat/);
    const r2 = await as(() =>
      svc.enrol(prog.id, { employeeName: 'Neha', employeeCode: 'E2', scheduleId: batch.id }),
    );
    // Batch of two is full: the third joins the waitlist and the program seat is not consumed.
    const r3 = await as(() =>
      svc.enrol(prog.id, { employeeName: 'Amit', employeeCode: 'E3', scheduleId: batch.id }),
    );
    expect(r3.outcome).toBe('waitlisted');
    expect((await as(() => programs.findOneByOrFail({ id: prog.id }))).enrolled).toBe(2);

    const e1 = (r1 as any).enrollment as TrainingEnrollment;
    const e2 = (r2 as any).enrollment as TrainingEnrollment;
    await expect(
      as(() => svc.markAttendance(e1.id, { date: '2026-01-05', status: 'present' })),
    ).rejects.toThrow(/approved participants/);
    await as(() => svc.approve(e1.id));
    await expect(as(() => svc.approve(e1.id))).rejects.toThrow(/only a pending/);

    // Rejecting Neha frees the batch seat and notifies Amit.
    await expect(as(() => svc.reject(e2.id, ' '))).rejects.toThrow(/reason/);
    await as(() => svc.reject(e2.id, 'Not relevant to role'));
    const wl = await as(() =>
      ds.getRepository(TrainingWaitlist).findOneByOrFail({ employeeName: 'Amit' }),
    );
    expect(wl.status).toBe('notified');
    expect(
      (await as(() => ds.getRepository(TrainingSchedule).findOneByOrFail({ id: batch.id })))
        .enrolled,
    ).toBe(1);

    await as(() => svc.markAttendance(e1.id, { date: '2026-01-05', status: 'present' }));
    await as(() => svc.markAttendance(e1.id, { date: '2026-01-06', status: 'absent' }));
    let cur = await as(() => svc.markAttendance(e1.id, { date: '2026-01-06', status: 'late' }));
    expect([cur.status, cur.attendance]).toEqual(['in_progress', 100]);
    await expect(
      as(() => svc.markAttendance(e1.id, { date: '2099-01-01', status: 'present' })),
    ).rejects.toThrow(/future/);
    expect(await as(() => svc.attendanceFor(e1.id))).toHaveLength(2);

    await expect(as(() => svc.close(prog.id))).rejects.toThrow(/still open/);
    cur = await as(() => svc.complete(e1.id, { score: 82 }));
    expect([cur.status, cur.passed, Number(cur.score), cur.certification]).toEqual([
      'completed',
      true,
      82,
      true,
    ]);
    const cert = await as(() =>
      ds.getRepository(CertificationTracking).findOneByOrFail({ id: cur.certificateId! }),
    );
    expect([cert.name, cert.employeeName, cert.status]).toEqual([
      'Forklift operation',
      'Ravi',
      'active',
    ]);

    // A low score fails without a certificate.
    const r4 = await as(() =>
      svc.enrol(prog.id, { employeeName: 'Amit', employeeCode: 'E3', scheduleId: batch.id }),
    );
    const e4 = (r4 as any).enrollment as TrainingEnrollment;
    // Amit's waitlist entry is closed off once he holds a seat.
    expect(
      (await as(() => ds.getRepository(TrainingWaitlist).findOneByOrFail({ employeeName: 'Amit' })))
        .status,
    ).toBe('enrolled');
    await as(() => svc.approve(e4.id));
    const failed = await as(() => svc.complete(e4.id, { score: 40 }));
    expect([failed.status, failed.passed, failed.certificateId]).toEqual(['failed', false, null]);

    expect((await as(() => svc.close(prog.id))).status).toBe('completed');
    await expect(as(() => svc.approve(e1.id), B)).rejects.toThrow(/not found/);
  });

  it('tells namesakes on the waitlist apart by employee identifier', async () => {
    const programs = ds.getRepository(TrainingProgram);
    const prog = await as(() =>
      programs.save(
        programs.create({
          companyId: A,
          code: 'TRN-2',
          title: 'First aid',
          duration: 4,
          capacity: 1,
          enrolled: 0,
          status: 'active',
        }),
      ),
    );
    const sam = await as(() => svc.enrol(prog.id, { employeeName: 'Sam', employeeCode: 'E10' }));
    expect(sam.outcome).toBe('enrolled');
    expect(
      (await as(() => svc.enrol(prog.id, { employeeName: 'Kim', employeeCode: 'E11' }))).outcome,
    ).toBe('waitlisted');
    // A different Kim may queue too; the same Kim may not.
    expect(
      (await as(() => svc.enrol(prog.id, { employeeName: 'Kim', employeeCode: 'E12' }))).outcome,
    ).toBe('waitlisted');
    await expect(
      as(() => svc.enrol(prog.id, { employeeName: 'Kim', employeeCode: 'E11' })),
    ).rejects.toThrow(/already on the waitlist/);

    await as(() => svc.cancel((sam as any).enrollment.id, 'leave'));
    const got = await as(() => svc.enrol(prog.id, { employeeName: 'Kim', employeeCode: 'E12' }));
    expect(got.outcome).toBe('enrolled');
    const entries = await as(() =>
      ds.getRepository(TrainingWaitlist).find({ where: { programId: prog.id } }),
    );
    const status = Object.fromEntries(entries.map((w) => [w.employeeId, w.status]));
    expect(status).toEqual({ E11: 'notified', E12: 'enrolled' });
  });
});
