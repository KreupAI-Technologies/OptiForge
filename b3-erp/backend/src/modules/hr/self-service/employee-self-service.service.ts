import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { Attachment } from '../../attachments/entities/attachment.entity';
import { Attendance, AttendanceStatus } from '../entities/attendance.entity';
import { CertificateRequest } from '../entities/certificate-request.entity';
import { Employee } from '../entities/employee.entity';
import { HrDocument } from '../entities/hr-document.entity';
import { LeaveApplication } from '../entities/leave-application.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveType, LeaveTypeStatus } from '../entities/leave-type.entity';
import { SalarySlip, SalarySlipStatus } from '../entities/salary-slip.entity';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';
import { TrainingProgram } from '../entities/training-program.entity';
import { LeaveApplicationService } from '../services/leave-application.service';
import { TrainingWorkflowService } from '../training/training-workflow.service';
import { EnrolDto } from '../training/training-workflow.dto';
import {
  AddMyDocumentDto,
  ApplyMyLeaveDto,
  MyCertificateRequestDto,
  UpdateMyContactDto,
} from './employee-self-service.dto';

/** Attachment entityType for files an employee uploads to their own record. */
export const MY_DOCUMENT_ATTACHMENT_TYPE = 'hr-employee-document';
export const MY_LEAVE_ATTACHMENT_TYPE = 'hr-leave-document';

/** Payslip statuses an employee may see: the run has produced them. Drafts and held slips stay with HR. */
const VISIBLE_SLIPS = [SalarySlipStatus.GENERATED, SalarySlipStatus.SENT, SalarySlipStatus.PAID];

export interface SelfUser {
  id?: string;
  username?: string;
  employeeId?: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const iso = (d: Date | string | null | undefined) =>
  d ? new Date(d).toISOString().slice(0, 10) : null;

/**
 * Employee self-service: everything here is scoped to the employee record
 * linked to the signed-in user (the JWT's employeeId, else the employee whose
 * userId is the user). Nothing takes an employee id from the client, so an
 * employee only ever sees and changes their own records.
 */
@Injectable()
export class EmployeeSelfServiceService {
  constructor(
    @InjectRepository(Employee) private readonly employees: Repository<Employee>,
    @InjectRepository(LeaveType) private readonly leaveTypes: Repository<LeaveType>,
    @InjectRepository(LeaveBalance) private readonly balances: Repository<LeaveBalance>,
    @InjectRepository(LeaveApplication) private readonly applications: Repository<LeaveApplication>,
    @InjectRepository(SalarySlip) private readonly slips: Repository<SalarySlip>,
    @InjectRepository(Attendance) private readonly attendance: Repository<Attendance>,
    @InjectRepository(HrDocument) private readonly documents: Repository<HrDocument>,
    @InjectRepository(Attachment) private readonly attachments: Repository<Attachment>,
    @InjectRepository(CertificateRequest)
    private readonly certificates: Repository<CertificateRequest>,
    @InjectRepository(TrainingEnrollment)
    private readonly enrollments: Repository<TrainingEnrollment>,
    @InjectRepository(TrainingProgram) private readonly programs: Repository<TrainingProgram>,
    private readonly leave: LeaveApplicationService,
    private readonly training: TrainingWorkflowService,
  ) {}

  /** The employee record of the signed-in user. */
  async me(user: SelfUser): Promise<Employee> {
    let emp: Employee | null = null;
    const ref = user.employeeId?.trim();
    if (ref) {
      // The user's employee link holds the employee id or, on older accounts, the employee code.
      emp = await this.employees.findOne({
        where: UUID_RE.test(ref) ? [{ id: ref }, { employeeCode: ref }] : { employeeCode: ref },
        relations: ['department', 'designation'],
      });
    }
    if (!emp && user.id) {
      emp = await this.employees.findOne({
        where: { userId: user.id },
        relations: ['department', 'designation'],
      });
    }
    if (!emp)
      throw new NotFoundException(
        'Your sign-in is not linked to an employee record. Ask HR to link it.',
      );
    return emp;
  }

  private name(e: Employee): string {
    return e.fullName?.trim() || [e.firstName, e.lastName].filter(Boolean).join(' ');
  }

  // ─── profile ───────────────────────────────────────────────────────────────

  /** Profile without bank, tax-id or salary fields. */
  profile(e: Employee) {
    return {
      id: e.id,
      employeeCode: e.employeeCode,
      firstName: e.firstName,
      lastName: e.lastName,
      fullName: this.name(e),
      companyEmail: e.companyEmail,
      personalEmail: e.personalEmail,
      mobileNumber: e.mobileNumber,
      alternateNumber: e.alternateNumber,
      currentAddress: e.currentAddress,
      city: e.city,
      state: e.state,
      department: e.department?.name ?? null,
      designation: e.designation?.title ?? null,
      reportingManager: e.reportingManagerName ?? null,
      employmentType: e.employmentType,
      joiningDate: iso(e.joiningDate),
      workLocation: e.workLocation ?? e.branch ?? null,
      status: e.status,
      emergencyContactName: e.emergencyContactName,
      emergencyContactRelation: e.emergencyContactRelation,
      emergencyContactPhone: e.emergencyContactPhone,
    };
  }

  async getProfile(user: SelfUser) {
    return this.profile(await this.me(user));
  }

  async updateContact(user: SelfUser, dto: UpdateMyContactDto) {
    const e = await this.me(user);
    const patch: Partial<Employee> = {};
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined)
        (patch as Record<string, unknown>)[k] = typeof v === 'string' ? v.trim() || null : v;
    }
    if (Object.keys(patch).length === 0) throw new BadRequestException('Nothing to change');
    await this.employees.update({ id: e.id }, patch);
    return this.getProfile(user);
  }

  // ─── leave ─────────────────────────────────────────────────────────────────

  async getLeave(user: SelfUser) {
    const e = await this.me(user);
    const year = new Date().getFullYear();
    const [types, balances, applications] = await Promise.all([
      this.leaveTypes.find({
        where: { status: LeaveTypeStatus.ACTIVE },
        order: { displayOrder: 'ASC', name: 'ASC' },
      }),
      this.balances.find({ where: { employeeId: e.id, year } }),
      this.leave.findAll({ employeeId: e.id }),
    ]);
    const typeName = new Map(types.map((t) => [t.id, t.name]));
    return {
      year,
      types: types.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        isPaid: t.isPaid,
        allowHalfDay: t.allowHalfDay,
        requiresDocument: t.requiresDocument,
        minAdvanceNoticeDays: t.minAdvanceNoticeDays,
        color: t.color,
      })),
      balances: balances.map((b) => ({
        leaveTypeId: b.leaveTypeId,
        leaveType: typeName.get(b.leaveTypeId) ?? 'Leave',
        allocated:
          Number(b.allocated) +
          Number(b.openingBalance ?? 0) +
          Number(b.carriedForward ?? 0) +
          Number(b.earned ?? 0),
        used: Number(b.used),
        pending: Number(b.pending),
        available: Number(b.available),
        free: Math.round((Number(b.available) - Number(b.pending)) * 100) / 100,
        carriedForward: Number(b.carriedForward ?? 0),
      })),
      applications: applications.map((a) => ({
        id: a.id,
        applicationNumber: a.applicationNumber,
        leaveTypeId: a.leaveTypeId,
        leaveType: typeName.get(a.leaveTypeId) ?? 'Leave',
        fromDate: iso(a.fromDate),
        toDate: iso(a.toDate),
        totalDays: Number(a.totalDays),
        reason: a.reason,
        status: a.status,
        applicationDate: iso(a.applicationDate),
        approvedBy: a.finalApproverName ?? null,
        approvedOn: iso(a.finalApprovalDate),
        rejectionReason: a.rejectionReason ?? null,
      })),
    };
  }

  async applyLeave(user: SelfUser, dto: ApplyMyLeaveDto) {
    const e = await this.me(user);
    const { submit, attachmentIds, ...rest } = dto;
    const attachments = await this.leaveAttachments(e.id, attachmentIds ?? []);
    const created = await this.leave.create({
      ...rest,
      ...(attachments.length ? { attachments } : {}),
      employeeId: e.id,
      submit: submit !== false,
    });
    return { id: created.id, applicationNumber: created.applicationNumber, status: created.status };
  }

  private async leaveAttachments(employeeId: string, ids: string[]) {
    if (!ids.length) return [];
    const files = await this.attachments.find({ where: { id: In([...new Set(ids)]) } });
    const own = files.filter(
      (f) => f.entityType === MY_LEAVE_ATTACHMENT_TYPE && f.entityId === employeeId,
    );
    if (own.length !== new Set(ids).size) {
      throw new BadRequestException(
        `Upload supporting documents as ${MY_LEAVE_ATTACHMENT_TYPE} for your own record first`,
      );
    }
    return own.map((f) => ({
      id: f.id,
      name: f.fileName,
      url: `/api/v1/attachments/${f.id}/download`,
      uploadedAt: f.createdAt,
    }));
  }

  private async myApplication(user: SelfUser, id: string) {
    const e = await this.me(user);
    const a = await this.applications.findOne({ where: { id } });
    if (!a || a.employeeId !== e.id) throw new NotFoundException('Leave application not found');
    return a;
  }

  async submitLeave(user: SelfUser, id: string) {
    await this.myApplication(user, id);
    const a = await this.leave.submit(id);
    return { id: a.id, status: a.status };
  }

  async cancelLeave(user: SelfUser, id: string, reason?: string) {
    await this.myApplication(user, id);
    const a = await this.leave.cancel(id, reason);
    return { id: a.id, status: a.status };
  }

  // ─── payslips ──────────────────────────────────────────────────────────────

  async getPayslips(user: SelfUser) {
    const e = await this.me(user);
    return this.slips.find({
      where: { employeeId: e.id, status: In(VISIBLE_SLIPS) },
      order: { year: 'DESC', month: 'DESC' },
    });
  }

  async getPayslip(user: SelfUser, id: string) {
    const e = await this.me(user);
    const slip = await this.slips.findOne({ where: { id } });
    if (!slip || slip.employeeId !== e.id || !VISIBLE_SLIPS.includes(slip.status)) {
      throw new NotFoundException('Payslip not found');
    }
    return slip;
  }

  // ─── attendance ────────────────────────────────────────────────────────────

  /** Attendance for a calendar month (YYYY-MM, default this month) with day counts. */
  async getAttendance(user: SelfUser, month?: string) {
    const e = await this.me(user);
    const m = month && /^\d{4}-\d{2}$/.test(month) ? month : new Date().toISOString().slice(0, 7);
    const [y, mo] = m.split('-').map(Number);
    const from = new Date(Date.UTC(y, mo - 1, 1));
    const to = new Date(Date.UTC(y, mo, 0));
    const rows = await this.attendance.find({
      where: { employeeId: e.id, date: Between(from, to) },
      order: { date: 'DESC' },
    });
    const count = (...s: AttendanceStatus[]) => rows.filter((r) => s.includes(r.status)).length;
    return {
      month: m,
      records: rows.map((r) => ({
        id: r.id,
        date: iso(r.date),
        status: r.status,
        checkInTime: r.checkInTime,
        checkOutTime: r.checkOutTime,
        workingHours: Number(r.workingHours ?? 0),
        overtimeHours: Number(r.overtimeHours ?? 0),
        lateBy: Number(r.lateBy ?? 0),
        remarks: r.remarks ?? null,
      })),
      summary: {
        present: count(
          AttendanceStatus.PRESENT,
          AttendanceStatus.LATE,
          AttendanceStatus.ON_DUTY,
          AttendanceStatus.WORK_FROM_HOME,
        ),
        halfDay: count(AttendanceStatus.HALF_DAY),
        absent: count(AttendanceStatus.ABSENT),
        onLeave: count(AttendanceStatus.ON_LEAVE),
        late: count(AttendanceStatus.LATE),
        hours: Math.round(rows.reduce((s, r) => s + Number(r.workingHours ?? 0), 0) * 10) / 10,
      },
    };
  }

  // ─── documents ─────────────────────────────────────────────────────────────

  async getDocuments(user: SelfUser) {
    const e = await this.me(user);
    const rows = await this.documents.find({
      where: { employeeId: e.id, archived: false },
      order: { createdAt: 'DESC' },
    });
    return rows.map((d) => ({
      id: d.id,
      title: d.title || d.fileName || d.documentType || 'Document',
      docCategory: d.docCategory,
      documentType: d.documentType,
      documentNumber: d.documentNumber,
      expiryDate: d.expiryDate,
      uploadedOn: d.uploadedOn || iso(d.createdAt),
      status: d.status,
      fileName: d.fileName,
      fileSize: d.fileSize,
      fileUrl: d.fileUrl,
      attachmentId: (d.meta as Record<string, unknown> | null)?.attachmentId ?? null,
      verifiedBy: d.verifiedBy,
    }));
  }

  /** Files a document the employee uploaded (as an attachment) on their own record, pending HR verification. */
  async addDocument(user: SelfUser, dto: AddMyDocumentDto) {
    const e = await this.me(user);
    const file = await this.attachments.findOne({ where: { id: dto.attachmentId } });
    if (!file || file.entityType !== MY_DOCUMENT_ATTACHMENT_TYPE || file.entityId !== e.id) {
      throw new BadRequestException(
        `Upload the file as ${MY_DOCUMENT_ATTACHMENT_TYPE} for your own record first`,
      );
    }
    const doc = await this.documents.save(
      this.documents.create({
        docCategory: dto.docCategory,
        documentType: dto.documentType?.trim() || dto.docCategory,
        documentNumber: dto.documentNumber?.trim() || undefined,
        title: dto.title.trim(),
        expiryDate: dto.expiryDate ?? undefined,
        uploadedOn: new Date().toISOString().slice(0, 10),
        uploadedBy: user.username ?? this.name(e),
        status: 'pending',
        fileName: file.fileName,
        fileSize: String(file.size ?? ''),
        archived: false,
        employeeId: e.id,
        employeeName: this.name(e),
        employeeCode: e.employeeCode,
        department: e.department?.name ?? undefined,
        meta: { attachmentId: file.id, selfService: true },
      } as Partial<HrDocument>),
    );
    return (await this.getDocuments(user)).find((d) => d.id === doc.id);
  }

  // ─── certificate requests ──────────────────────────────────────────────────

  async getRequests(user: SelfUser) {
    const e = await this.me(user);
    return this.certificates.find({ where: { employeeId: e.id }, order: { createdAt: 'DESC' } });
  }

  async addRequest(user: SelfUser, dto: MyCertificateRequestDto) {
    const e = await this.me(user);
    return this.certificates.save(
      this.certificates.create({
        companyId: e.companyId ?? undefined,
        employeeId: e.id,
        recordType: dto.recordType,
        requestDate: new Date().toISOString().slice(0, 10),
        purpose: dto.purpose.trim(),
        addressedTo: dto.addressedTo?.trim() || undefined,
        includeBreakup: dto.includeBreakup ?? false,
        deliveryMode: dto.deliveryMode ?? 'email',
        status: 'pending',
        requestedBy: this.name(e),
      } as Partial<CertificateRequest>),
    );
  }

  // ─── training ──────────────────────────────────────────────────────────────

  async getTraining(user: SelfUser) {
    const e = await this.me(user);
    const [mine, open] = await Promise.all([
      this.enrollments.find({ where: { employeeId: e.id }, order: { createdAt: 'DESC' } }),
      this.programs.find({ where: { status: 'active' }, order: { title: 'ASC' } }),
    ]);
    return { enrollments: mine, programs: open };
  }

  async enrol(user: SelfUser, programId: string, scheduleId?: string) {
    const e = await this.me(user);
    const dto: EnrolDto = {
      employeeName: this.name(e),
      employeeId: e.id,
      employeeCode: e.employeeCode,
      department: e.department?.name ?? undefined,
      scheduleId,
    };
    return this.training.enrol(programId, dto);
  }
}
