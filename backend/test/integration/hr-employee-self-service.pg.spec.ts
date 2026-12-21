import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { installTenantQueryFilter, TenantSubscriber } from '../../src/common/tenancy';
import { TenantContext } from '../../src/common/tenancy/tenant-context';
import { ENTITIES_GLOB, MIGRATIONS_GLOB, MIGRATIONS_TABLE } from '../../src/database/data-source';
import { Attachment } from '../../src/modules/attachments/entities/attachment.entity';
import { Attendance, AttendanceStatus } from '../../src/modules/hr/entities/attendance.entity';
import { CertificateRequest } from '../../src/modules/hr/entities/certificate-request.entity';
import {
  Employee,
  EmployeeStatus,
  EmploymentType,
} from '../../src/modules/hr/entities/employee.entity';
import { HrDocument } from '../../src/modules/hr/entities/hr-document.entity';
import { LeaveApplication } from '../../src/modules/hr/entities/leave-application.entity';
import { LeaveBalance } from '../../src/modules/hr/entities/leave-balance.entity';
import { LeaveType } from '../../src/modules/hr/entities/leave-type.entity';
import { Payroll, PayrollStatus } from '../../src/modules/hr/entities/payroll.entity';
import { SalarySlip, SalarySlipStatus } from '../../src/modules/hr/entities/salary-slip.entity';
import { TrainingAttendance } from '../../src/modules/hr/entities/training-attendance.entity';
import { TrainingEnrollment } from '../../src/modules/hr/entities/training-enrollment.entity';
import { TrainingProgram } from '../../src/modules/hr/entities/training-program.entity';
import {
  EmployeeSelfServiceService,
  MY_DOCUMENT_ATTACHMENT_TYPE,
} from '../../src/modules/hr/self-service/employee-self-service.service';
import { LeaveApplicationService } from '../../src/modules/hr/services/leave-application.service';
import { TrainingWorkflowService } from '../../src/modules/hr/training/training-workflow.service';

/**
 * Employee self-service (hr/me): every read and write is scoped to the
 * employee linked to the signed-in user; payslips are visible only once the
 * run produced them; no bank or salary fields in the profile.
 */
const baseUrl = process.env.TENANT_TEST_DATABASE_URL;
const describePg = baseUrl ? describe : describe.skip;
const DB = 'aftersales_ess_test';
const A = '00000000-0000-4000-8000-0000000000a1';
const as = <T>(username: string, fn: () => Promise<T>) =>
  TenantContext.run({ companyId: A, userId: username, username, isSystemAdmin: false }, fn);

const monday = (weeks: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7 * weeks + ((8 - d.getUTCDay()) % 7 || 7));
  return d.toISOString().slice(0, 10);
};

describePg('HR employee self-service', () => {
  jest.setTimeout(300_000);
  let admin: DataSource;
  let ds: DataSource;
  let svc: EmployeeSelfServiceService;
  let meera: Employee;
  let ravi: Employee;
  const meeraUser = { id: 'u-meera', username: 'meera', employeeId: null as string | null };
  const raviUser = { id: 'u-ravi', username: 'ravi', employeeId: null as string | null };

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
      extra: { max: 8 },
    });
    await ds.initialize();
    await ds.runMigrations({ transaction: 'each' });
    await ds.query(`INSERT INTO core_companies (id, name, "taxId") VALUES ($1, 'Company A', $2)`, [
      A,
      A,
    ]);

    const leave = new LeaveApplicationService(
      ds.getRepository(LeaveApplication),
      ds.getRepository(LeaveBalance),
      ds.getRepository(LeaveType),
      ds,
    );
    const training = new TrainingWorkflowService(
      ds.getRepository(TrainingProgram),
      ds.getRepository(TrainingEnrollment),
      ds.getRepository(TrainingAttendance),
      ds,
    );
    svc = new EmployeeSelfServiceService(
      ds.getRepository(Employee),
      ds.getRepository(LeaveType),
      ds.getRepository(LeaveBalance),
      ds.getRepository(LeaveApplication),
      ds.getRepository(SalarySlip),
      ds.getRepository(Attendance),
      ds.getRepository(HrDocument),
      ds.getRepository(Attachment),
      ds.getRepository(CertificateRequest),
      ds.getRepository(TrainingEnrollment),
      ds.getRepository(TrainingProgram),
      leave,
      training,
    );

    await as('hr', async () => {
      const emps = ds.getRepository(Employee);
      const base = {
        employmentType: EmploymentType.FULL_TIME,
        joiningDate: '2020-01-01' as any,
        status: EmployeeStatus.ACTIVE,
      };
      meera = await emps.save(
        emps.create({
          ...base,
          employeeCode: 'E1',
          firstName: 'Meera',
          lastName: 'Nair',
          fullName: 'Meera Nair',
          userId: 'u-meera',
          accountNumber: '12345678',
          basicSalary: 50000,
        }),
      );
      ravi = await emps.save(
        emps.create({
          ...base,
          employeeCode: 'E2',
          firstName: 'Ravi',
          lastName: 'Iyer',
          fullName: 'Ravi Iyer',
        }),
      );
      raviUser.employeeId = ravi.id;

      const cl = await ds
        .getRepository(LeaveType)
        .save(
          ds
            .getRepository(LeaveType)
            .create({ code: 'CL', name: 'Casual Leave', maxDaysPerYear: 12 }),
        );
      for (const e of [meera, ravi]) {
        for (const year of [new Date().getFullYear(), new Date().getFullYear() + 1]) {
          await ds.getRepository(LeaveBalance).save(
            ds.getRepository(LeaveBalance).create({
              employeeId: e.id,
              leaveTypeId: cl.id,
              year,
              allocated: 12,
              available: 12,
            }),
          );
        }
      }

      const payrolls = ds.getRepository(Payroll);
      const mk = (n: number, status: PayrollStatus) =>
        payrolls.save(
          payrolls.create({
            payrollNumber: `PR-${n}`,
            title: `Run ${n}`,
            month: n,
            year: 2026,
            startDate: `2026-0${n}-01` as any,
            endDate: `2026-0${n}-28` as any,
            paymentDate: `2026-0${n}-28` as any,
            status,
          }),
        );
      const paid = await mk(1, PayrollStatus.PROCESSED);
      const draft = await mk(2, PayrollStatus.DRAFT);
      const slip = (p: Payroll, e: Employee, status: SalarySlipStatus) =>
        ds.getRepository(SalarySlip).save(
          ds.getRepository(SalarySlip).create({
            slipNumber: `SS-${p.month}-${e.employeeCode}`,
            payrollId: p.id,
            employeeId: e.id,
            employeeCode: e.employeeCode,
            employeeName: e.fullName!,
            month: p.month,
            year: 2026,
            paymentDate: p.paymentDate,
            earnings: [],
            grossSalary: 60000,
            deductions: [],
            netSalary: 52000,
            status,
          } as Partial<SalarySlip>),
        );
      await slip(paid, meera, SalarySlipStatus.PAID);
      await slip(draft, meera, SalarySlipStatus.DRAFT);
      await slip(paid, ravi, SalarySlipStatus.PAID);

      await ds.getRepository(Attendance).save([
        ds.getRepository(Attendance).create({
          employeeId: meera.id,
          date: new Date() as any,
          status: AttendanceStatus.PRESENT,
          workingHours: 8,
        }),
        ds.getRepository(Attendance).create({
          employeeId: ravi.id,
          date: new Date() as any,
          status: AttendanceStatus.ABSENT,
        }),
      ]);
    });
  });

  afterAll(async () => {
    await ds?.destroy();
    if (admin?.isInitialized) {
      await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
      await admin.destroy();
    }
  });

  it('finds the employee by the JWT employeeId or the linked user, without bank or salary fields', async () => {
    const p = await as('meera', () => svc.getProfile(meeraUser));
    expect(p).toMatchObject({ employeeCode: 'E1', fullName: 'Meera Nair' });
    expect(p).not.toHaveProperty('accountNumber');
    expect(p).not.toHaveProperty('basicSalary');
    expect((await as('ravi', () => svc.getProfile(raviUser))).employeeCode).toBe('E2');
    await expect(
      as('x', () => svc.getProfile({ id: 'nobody', username: 'x' })),
    ).rejects.toBeInstanceOf(NotFoundException);

    const updated = await as('meera', () =>
      svc.updateContact(meeraUser, { mobileNumber: ' 9876543210 ' }),
    );
    expect(updated.mobileNumber).toBe('9876543210');
  });

  it('applies and cancels only the employee’s own leave', async () => {
    const leave = await as('meera', () => svc.getLeave(meeraUser));
    expect(leave.balances).toHaveLength(1);
    const typeId = leave.types[0].id;
    const mon = monday(3);
    const applied = await as('meera', () =>
      svc.applyLeave(meeraUser, {
        leaveTypeId: typeId,
        fromDate: mon,
        toDate: mon,
        reason: 'Family function',
      }),
    );
    expect(applied.status).toBe('Submitted');

    const mine = await as('meera', () => svc.getLeave(meeraUser));
    expect(mine.applications.map((a) => a.id)).toEqual([applied.id]);
    expect((await as('ravi', () => svc.getLeave(raviUser))).applications).toHaveLength(0);

    await expect(as('ravi', () => svc.cancelLeave(raviUser, applied.id))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(
      (await as('meera', () => svc.cancelLeave(meeraUser, applied.id, 'Plans changed'))).status,
    ).toBe('Cancelled');
  });

  it('shows only produced payslips and the employee’s own attendance', async () => {
    const slips = await as('meera', () => svc.getPayslips(meeraUser));
    expect(slips.map((s) => s.month)).toEqual([1]);
    const raviSlip = (await as('ravi', () => svc.getPayslips(raviUser)))[0];
    await expect(as('meera', () => svc.getPayslip(meeraUser, raviSlip.id))).rejects.toBeInstanceOf(
      NotFoundException,
    );

    const att = await as('meera', () => svc.getAttendance(meeraUser));
    expect(att.records).toHaveLength(1);
    expect(att.summary).toMatchObject({ present: 1, absent: 0, hours: 8 });
  });

  it('files own documents and certificate requests', async () => {
    const att = await as('meera', () =>
      ds.getRepository(Attachment).save(
        ds.getRepository(Attachment).create({
          entityType: MY_DOCUMENT_ATTACHMENT_TYPE,
          entityId: meera.id,
          fileName: 'degree.pdf',
          mimeType: 'application/pdf',
          size: 1200,
          storageKey: 'k1',
        }),
      ),
    );
    await expect(
      as('ravi', () =>
        svc.addDocument(raviUser, {
          title: 'Degree',
          docCategory: 'education',
          attachmentId: att.id,
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const doc = await as('meera', () =>
      svc.addDocument(meeraUser, {
        title: 'Degree',
        docCategory: 'education',
        attachmentId: att.id,
      }),
    );
    expect(doc).toMatchObject({ title: 'Degree', status: 'pending', attachmentId: att.id });
    expect(await as('ravi', () => svc.getDocuments(raviUser))).toHaveLength(0);

    await as('meera', () =>
      svc.addRequest(meeraUser, { recordType: 'employment', purpose: 'Visa application' }),
    );
    expect(await as('meera', () => svc.getRequests(meeraUser))).toHaveLength(1);
    expect(await as('ravi', () => svc.getRequests(raviUser))).toHaveLength(0);
  });

  it('enrols the employee on an active training program', async () => {
    const program = await as('hr', () =>
      ds.getRepository(TrainingProgram).save(
        ds.getRepository(TrainingProgram).create({
          companyId: A,
          code: 'TP1',
          title: 'Food safety',
          duration: 8,
          status: 'active',
          capacity: 10,
        }),
      ),
    );
    const res = await as('meera', () => svc.enrol(meeraUser, program.id));
    expect(res.outcome).toBe('enrolled');
    const t = await as('meera', () => svc.getTraining(meeraUser));
    expect(t.enrollments.map((e) => e.programTitle)).toEqual(['Food safety']);
    expect((await as('ravi', () => svc.getTraining(raviUser))).enrollments).toHaveLength(0);
  });
});
