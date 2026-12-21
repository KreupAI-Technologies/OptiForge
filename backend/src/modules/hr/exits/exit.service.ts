import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Prisma } from '@prisma/client';
import { DataSource, In } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumberPrisma } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { PrismaService } from '../../prisma/prisma.service';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveType } from '../entities/leave-type.entity';

const actor = () => TenantContext.current()?.username ?? 'system';
const companyId = () => TenantContext.current()?.companyId ?? '';
const DAY = 86_400_000;
const dateOnly = (d: Date | string) =>
  new Date(`${String(d instanceof Date ? d.toISOString() : d).slice(0, 10)}T00:00:00Z`);
const daysBetween = (a: Date, b: Date) =>
  Math.round((dateOnly(b).getTime() - dateOnly(a).getTime()) / DAY);
const round2 = (n: number) => Math.round(n * 100) / 100;

export const EXIT_DEPARTMENTS = ['IT', 'HR', 'Finance', 'Admin', 'Manager'] as const;
export type ExitDepartment = (typeof EXIT_DEPARTMENTS)[number];
const DEPT_FIELD: Record<ExitDepartment, 'it' | 'hr' | 'finance' | 'admin' | 'manager'> = {
  IT: 'it',
  HR: 'hr',
  Finance: 'finance',
  Admin: 'admin',
  Manager: 'manager',
};

/** Checklist every exit starts with; departments can add items. */
export const STANDARD_CLEARANCE: Array<{ department: ExitDepartment; itemName: string }> = [
  { department: 'IT', itemName: 'Laptop and devices returned' },
  { department: 'IT', itemName: 'Email and system access revoked' },
  { department: 'HR', itemName: 'ID and access cards returned' },
  { department: 'HR', itemName: 'Personnel file closed' },
  { department: 'Finance', itemName: 'Salary advances and loans settled' },
  { department: 'Finance', itemName: 'Expense claims closed' },
  { department: 'Admin', itemName: 'Keys, locker and stationery returned' },
  { department: 'Manager', itemName: 'Work handed over' },
];

export const EXIT_DOCUMENT_TYPES = {
  relieving_letter: 'Relieving Letter',
  experience_certificate: 'Experience Certificate',
  service_certificate: 'Service Certificate',
} as const;
export type ExitDocumentType = keyof typeof EXIT_DOCUMENT_TYPES;

/** Statuses of a live exit (resigned and not yet gone, withdrawn or rejected). */
const LIVE = ['submitted', 'accepted', 'early_release_requested'];

export interface SubmitResignationInput {
  employeeId: string;
  resignationDate?: string;
  requestedLastDay?: string;
  noticePeriodDays?: number;
  resignationReason: string;
  reasonDetails?: string;
  resignationLetterUrl?: string;
}

export interface SettlementInput {
  salaryDays?: number;
  leaveEncashDays?: number;
  bonus?: number;
  otherEarnings?: number;
  loanRecovery?: number;
  advanceRecovery?: number;
  taxDeduction?: number;
  otherDeductions?: number;
  waiveNoticeRecovery?: boolean;
  remarks?: string;
}

/**
 * Employee exit: resignation -> acceptance (another user) -> clearance by
 * IT, HR, Finance, Admin and the manager -> exit interview -> full & final
 * settlement (calculated, approved by another user, paid) -> exit documents
 * -> exit, which marks the employee resigned.
 *
 * Status changes go through updateMany on the expected status, so two people
 * acting on the same exit can't both succeed.
 */
@Injectable()
export class ExitService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  // ---------------------------------------------------------------- helpers

  private async employee(id: string) {
    const e = await this.ds
      .getRepository(Employee)
      .findOne({ where: { id }, relations: ['department', 'designation'] });
    if (!e) throw new NotFoundException('Employee not found');
    return e;
  }

  private async resignation(id: string) {
    const r = await this.prisma.resignationRequest.findFirst({ where: { id, isActive: true } });
    if (!r) throw new NotFoundException('Resignation not found');
    return r;
  }

  private async moveResignation(
    id: string,
    from: string[],
    data: Prisma.ResignationRequestUpdateManyMutationInput,
  ) {
    const res = await this.prisma.resignationRequest.updateMany({
      where: { id, status: { in: from }, isActive: true },
      data,
    });
    if (!res.count) {
      const r = await this.resignation(id);
      throw new ConflictException(
        `The resignation is ${r.status.replace(/_/g, ' ')}; this needs it to be ${from.join(' or ').replace(/_/g, ' ')}`,
      );
    }
  }

  private async clearanceOf(resignationId: string) {
    const c = await this.prisma.exitClearance.findFirst({
      where: { resignationId, isActive: true },
      include: {
        clearanceItems: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
        assetReturns: { where: { isActive: true } },
      },
    });
    if (!c) throw new BadRequestException('Clearance starts once the resignation is accepted');
    return c;
  }

  // ----------------------------------------------------------- resignations

  async list(filters: { status?: string; stage?: string; search?: string }) {
    const statuses = filters.status
      ?.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const rows = await this.prisma.resignationRequest.findMany({
      where: {
        isActive: true,
        ...(statuses?.length ? { status: { in: statuses } } : {}),
        ...(filters.search
          ? {
              OR: [
                { employeeName: { contains: filters.search, mode: 'insensitive' } },
                { employeeCode: { contains: filters.search, mode: 'insensitive' } },
                { resignationNumber: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        clearance: true,
        exitInterview: true,
        settlement: true,
        exitDocuments: { where: { isActive: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    const out = rows.map((r) => this.withStage(r));
    return filters.stage ? out.filter((r) => filters.stage!.split(',').includes(r.stage)) : out;
  }

  /** Where the exit stands, for the boards. */
  private withStage<
    T extends {
      status: string;
      clearance?: any;
      settlement?: any;
      approvedLastDay?: Date | null;
      requestedLastDay: Date;
    },
  >(r: T) {
    let stage: string = r.status;
    if (r.status === 'accepted') {
      if (r.clearance?.status !== 'completed') stage = 'clearance';
      else if (r.settlement?.status !== 'paid') stage = 'settlement';
      else stage = 'ready_to_exit';
    }
    const lastDay = r.approvedLastDay ?? r.requestedLastDay;
    return {
      ...r,
      stage,
      lastWorkingDay: lastDay,
      daysToLastDay: daysBetween(new Date(), lastDay),
    };
  }

  async detail(id: string) {
    const r = await this.prisma.resignationRequest.findFirst({
      where: { id, isActive: true },
      include: {
        clearance: {
          include: {
            clearanceItems: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
            assetReturns: { where: { isActive: true }, orderBy: { createdAt: 'asc' } },
          },
        },
        exitInterview: true,
        settlement: true,
        exitDocuments: { where: { isActive: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!r) throw new NotFoundException('Resignation not found');
    return this.withStage(r);
  }

  async submit(input: SubmitResignationInput) {
    const e = await this.employee(input.employeeId);
    if (
      ![EmployeeStatus.ACTIVE, EmployeeStatus.ON_PROBATION, EmployeeStatus.ON_LEAVE].includes(
        e.status,
      )
    ) {
      throw new BadRequestException(`${e.fullName ?? e.employeeCode} is ${e.status}`);
    }
    const live = await this.prisma.resignationRequest.findFirst({
      where: { employeeId: e.id, status: { in: LIVE }, isActive: true },
    });
    if (live)
      throw new ConflictException(
        `${e.fullName ?? e.employeeCode} already has resignation ${live.resignationNumber} in progress`,
      );
    const resignationDate = dateOnly(input.resignationDate ?? new Date());
    const notice = input.noticePeriodDays ?? (e.status === EmployeeStatus.ON_PROBATION ? 15 : 30);
    const requestedLastDay = input.requestedLastDay
      ? dateOnly(input.requestedLastDay)
      : new Date(resignationDate.getTime() + notice * DAY);
    if (requestedLastDay < resignationDate)
      throw new BadRequestException('The last working day cannot be before the resignation date');
    const resignationNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'ResignationRequest',
      'resignationNumber',
      {
        prefix: 'RES-',
        width: 5,
      },
    );
    const created = await this.prisma.resignationRequest.create({
      data: {
        resignationNumber,
        employeeId: e.id,
        employeeName: e.fullName ?? `${e.firstName} ${e.lastName}`,
        employeeCode: e.employeeCode,
        departmentId: e.departmentId,
        designationId: e.designationId,
        reportingManagerId: e.reportingManagerId,
        resignationDate,
        requestedLastDay,
        noticePeriodDays: notice,
        resignationReason: input.resignationReason,
        reasonDetails: input.reasonDetails,
        resignationLetterUrl: input.resignationLetterUrl,
        status: 'submitted',
        companyId: companyId(),
      },
    });
    return this.detail(created.id);
  }

  /**
   * Accept (someone other than the employee): fixes the last working day and
   * starts the clearance with the standard checklist.
   */
  async accept(id: string, input: { approvedLastDay?: string; comments?: string }) {
    const r = await this.resignation(id);
    assertNotOwnRecord(r as any);
    const lastDay = dateOnly(input.approvedLastDay ?? r.requestedLastDay);
    if (lastDay < dateOnly(r.resignationDate))
      throw new BadRequestException('The last working day cannot be before the resignation date');
    const served = daysBetween(r.resignationDate, lastDay);
    const clearanceNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'ExitClearance',
      'clearanceNumber',
      {
        prefix: 'CLR-',
        width: 5,
      },
    );
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.resignationRequest.updateMany({
        where: { id, status: 'submitted', isActive: true },
        data: {
          status: 'accepted',
          approvedLastDay: lastDay,
          noticePeriodServed: Math.max(0, served),
          shortfallDays: Math.max(0, r.noticePeriodDays - served),
          hrApprovalDate: new Date(),
          hrApprovedBy: actor(),
          hrComments: input.comments,
        },
      });
      if (!res.count)
        throw new ConflictException(
          `The resignation is ${r.status.replace(/_/g, ' ')}; only a submitted one can be accepted`,
        );
      const clearance = await tx.exitClearance.create({
        data: {
          clearanceNumber,
          resignationId: id,
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          lastWorkingDay: lastDay,
          status: 'in_progress',
          companyId: companyId(),
        },
      });
      await tx.clearanceItem.createMany({
        data: STANDARD_CLEARANCE.map((it, n) => ({
          clearanceId: clearance.id,
          department: it.department,
          itemName: it.itemName,
          sortOrder: n,
          companyId: companyId(),
        })),
      });
    });
    return this.detail(id);
  }

  async reject(id: string, comments: string) {
    const r = await this.resignation(id);
    assertNotOwnRecord(r as any);
    await this.moveResignation(id, ['submitted'], {
      status: 'rejected',
      hrComments: comments,
      hrApprovalDate: new Date(),
    });
    return this.detail(id);
  }

  /** Withdrawn before the exit is final; an open clearance is closed. */
  async withdraw(id: string, reason?: string) {
    const r = await this.detail(id);
    if (r.settlement && ['approved', 'paid'].includes(r.settlement.status)) {
      throw new BadRequestException(
        'The settlement is already approved; the resignation can no longer be withdrawn',
      );
    }
    await this.moveResignation(id, LIVE, {
      status: 'withdrawn',
      reasonDetails:
        [r.reasonDetails, reason && `Withdrawn: ${reason}`].filter(Boolean).join('\n') || null,
    });
    await this.prisma.exitClearance.updateMany({
      where: { resignationId: id },
      data: { status: 'on_hold' },
    });
    await this.prisma.exitInterview.updateMany({
      where: { resignationId: id, status: 'scheduled' },
      data: { status: 'cancelled' },
    });
    return this.detail(id);
  }

  /** A settlement that is approved or paid is locked; a calculated one must be recalculated. */
  private async settlementChanged(id: string, what: string) {
    const s = await this.prisma.fullFinalSettlement.findFirst({ where: { resignationId: id } });
    if (s && ['approved', 'paid'].includes(s.status)) {
      throw new BadRequestException(
        `The settlement is already ${s.status}; ${what} can no longer change`,
      );
    }
    if (s?.status === 'pending_approval') {
      await this.prisma.fullFinalSettlement.updateMany({
        where: { id: s.id, status: 'pending_approval' },
        data: { status: 'pending' },
      });
    }
  }

  async requestEarlyRelease(id: string, input: { earlyReleaseDate: string; reason: string }) {
    const r = await this.resignation(id);
    const s = await this.prisma.fullFinalSettlement.findFirst({ where: { resignationId: id } });
    if (s && ['approved', 'paid'].includes(s.status)) {
      throw new BadRequestException(
        `The settlement is already ${s.status}; the last working day can no longer change`,
      );
    }
    const date = dateOnly(input.earlyReleaseDate);
    const current = r.approvedLastDay ?? r.requestedLastDay;
    if (date >= dateOnly(current))
      throw new BadRequestException('Early release must be before the current last working day');
    if (date < dateOnly(r.resignationDate))
      throw new BadRequestException('Early release cannot be before the resignation date');
    await this.moveResignation(id, ['accepted'], {
      status: 'early_release_requested',
      earlyReleaseRequested: true,
      earlyReleaseDate: date,
      earlyReleaseReason: input.reason,
      earlyReleaseApproved: null,
    });
    return this.detail(id);
  }

  /** Approve (waives the notice shortfall for the new date) or deny an early release. */
  async decideEarlyRelease(id: string, approve: boolean) {
    const r = await this.resignation(id);
    assertNotOwnRecord(r as any);
    const data: Prisma.ResignationRequestUpdateManyMutationInput = {
      status: 'accepted',
      earlyReleaseApproved: approve,
      earlyReleaseApprovedBy: actor(),
    };
    if (approve && r.earlyReleaseDate) {
      const served = daysBetween(r.resignationDate, r.earlyReleaseDate);
      data.approvedLastDay = r.earlyReleaseDate;
      data.noticePeriodServed = Math.max(0, served);
      data.shortfallDays = Math.max(0, r.noticePeriodDays - served);
    }
    if (approve && r.earlyReleaseDate) {
      // The settlement was worked out on the old date: re-open it for recalculation.
      await this.settlementChanged(id, 'the last working day');
    }
    await this.moveResignation(id, ['early_release_requested'], data);
    if (approve && r.earlyReleaseDate) {
      await this.prisma.exitClearance.updateMany({
        where: { resignationId: id },
        data: { lastWorkingDay: r.earlyReleaseDate },
      });
    }
    return this.detail(id);
  }

  // -------------------------------------------------------------- clearance

  async addClearanceItem(
    id: string,
    input: {
      department: ExitDepartment;
      itemName: string;
      description?: string;
      isMandatory?: boolean;
    },
  ) {
    const c = await this.clearanceOf(id);
    if (c.status === 'completed') throw new BadRequestException('Clearance is complete');
    if (c[`${DEPT_FIELD[input.department]}Clearance` as const]) {
      throw new BadRequestException(`${input.department} has already signed off`);
    }
    await this.prisma.clearanceItem.create({
      data: {
        clearanceId: c.id,
        department: input.department,
        itemName: input.itemName,
        description: input.description,
        isMandatory: input.isMandatory ?? true,
        sortOrder: c.clearanceItems.length,
        companyId: companyId(),
      },
    });
    return this.detail(id);
  }

  async updateClearanceItem(
    id: string,
    itemId: string,
    input: { status: 'pending' | 'completed' | 'not_applicable'; remarks?: string },
  ) {
    const c = await this.clearanceOf(id);
    const item = c.clearanceItems.find((i) => i.id === itemId);
    if (!item) throw new NotFoundException('Clearance item not found');
    if (c[`${DEPT_FIELD[item.department as ExitDepartment]}Clearance` as const]) {
      throw new BadRequestException(`${item.department} has already signed off`);
    }
    if (input.status === 'not_applicable' && item.isMandatory && !input.remarks?.trim()) {
      throw new BadRequestException('Say why a mandatory item does not apply');
    }
    await this.prisma.clearanceItem.update({
      where: { id: itemId },
      data: {
        status: input.status,
        remarks: input.remarks ?? item.remarks,
        completedAt: input.status === 'pending' ? null : new Date(),
        completedBy: input.status === 'pending' ? null : actor(),
      },
    });
    return this.detail(id);
  }

  async addAssetReturn(
    id: string,
    input: { assetType: string; assetName: string; assetTag?: string; serialNumber?: string },
  ) {
    const c = await this.clearanceOf(id);
    if (c.itClearance) throw new BadRequestException('IT has already signed off');
    await this.prisma.assetReturn.create({
      data: { clearanceId: c.id, ...input, companyId: companyId() },
    });
    return this.detail(id);
  }

  /** Returned (in good or damaged condition) or not returned, with any amount to recover. */
  async recordAssetReturn(
    id: string,
    assetId: string,
    input: {
      status: 'returned' | 'damaged' | 'not_returned';
      condition?: string;
      recoveryAmount?: number;
      remarks?: string;
    },
  ) {
    const c = await this.clearanceOf(id);
    const a = c.assetReturns.find((x) => x.id === assetId);
    if (!a) throw new NotFoundException('Asset not found on this clearance');
    if (c.itClearance) throw new BadRequestException('IT has already signed off');
    if (input.status !== 'returned' && !(input.recoveryAmount! >= 0)) {
      throw new BadRequestException(
        'Enter the amount to recover for a damaged or missing asset (0 to write it off)',
      );
    }
    // The recovery feeds the settlement: a calculated one has to be recalculated.
    await this.settlementChanged(id, 'asset recoveries');
    await this.prisma.assetReturn.update({
      where: { id: assetId },
      data: {
        status: input.status,
        condition:
          input.condition ??
          (input.status === 'returned'
            ? 'good'
            : input.status === 'damaged'
              ? 'damaged'
              : 'missing'),
        returnedAt: input.status === 'not_returned' ? null : new Date(),
        receivedBy: input.status === 'not_returned' ? null : actor(),
        recoveryAmount: input.status === 'returned' ? 0 : input.recoveryAmount,
        remarks: input.remarks,
      },
    });
    return this.detail(id);
  }

  /** A department signs off once its mandatory items are done (IT: every asset accounted for). */
  async signOff(id: string, department: ExitDepartment, remarks?: string) {
    const c = await this.clearanceOf(id);
    const f = DEPT_FIELD[department];
    const open = c.clearanceItems.filter(
      (i) => i.department === department && i.isMandatory && i.status === 'pending',
    );
    if (open.length)
      throw new BadRequestException(
        `${department} still has open items: ${open.map((i) => i.itemName).join(', ')}`,
      );
    if (department === 'IT' && c.assetReturns.some((a) => a.status === 'pending')) {
      throw new BadRequestException(
        'Record every asset as returned, damaged or not returned first',
      );
    }
    const res = await this.prisma.exitClearance.updateMany({
      where: { id: c.id, [`${f}Clearance`]: false, status: 'in_progress' },
      data: {
        [`${f}Clearance`]: true,
        [`${f}ClearedAt`]: new Date(),
        [`${f}ClearedBy`]: actor(),
        [`${f}Remarks`]: remarks,
      },
    });
    if (!res.count) throw new ConflictException(`${department} has already signed off`);
    const after = await this.prisma.exitClearance.findUniqueOrThrow({ where: { id: c.id } });
    if (EXIT_DEPARTMENTS.every((d) => (after as any)[`${DEPT_FIELD[d]}Clearance`])) {
      await this.prisma.exitClearance.update({
        where: { id: c.id },
        data: { status: 'completed', allClearedAt: new Date(), finalApprovalBy: actor() },
      });
    }
    return this.detail(id);
  }

  // --------------------------------------------------------- exit interview

  async scheduleInterview(id: string, input: { scheduledDate: string; interviewerName?: string }) {
    const r = await this.resignation(id);
    if (!['accepted', 'early_release_requested'].includes(r.status))
      throw new BadRequestException('Schedule the exit interview after acceptance');
    const existing = await this.prisma.exitInterview.findFirst({ where: { resignationId: id } });
    if (existing?.status === 'completed')
      throw new BadRequestException('The exit interview is already done');
    if (existing) {
      await this.prisma.exitInterview.update({
        where: { id: existing.id },
        data: {
          scheduledDate: new Date(input.scheduledDate),
          interviewerName: input.interviewerName,
          status: 'scheduled',
        },
      });
    } else {
      const interviewNumber = await nextDocumentNumberPrisma(
        this.prisma,
        'ExitInterview',
        'interviewNumber',
        { prefix: 'EXI-', width: 5 },
      );
      await this.prisma.exitInterview.create({
        data: {
          interviewNumber,
          resignationId: id,
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          scheduledDate: new Date(input.scheduledDate),
          interviewerName: input.interviewerName ?? actor(),
          companyId: companyId(),
        },
      });
    }
    return this.detail(id);
  }

  async recordInterview(id: string, input: Record<string, any>) {
    const res = await this.prisma.exitInterview.updateMany({
      where: { resignationId: id, status: 'scheduled' },
      data: { ...input, status: 'completed', actualDate: new Date() },
    });
    if (!res.count) throw new BadRequestException('Schedule the exit interview first');
    return this.detail(id);
  }

  async closeInterview(id: string, status: 'no_show' | 'cancelled') {
    const res = await this.prisma.exitInterview.updateMany({
      where: { resignationId: id, status: 'scheduled' },
      data: { status },
    });
    if (!res.count) throw new BadRequestException('No scheduled exit interview');
    return this.detail(id);
  }

  // ------------------------------------------------------------- settlement

  /**
   * Work out the full & final settlement from the employee's pay, encashable
   * leave, service length and clearance recoveries; the inputs cover what
   * isn't on file (bonus, loans, advances, tax).
   *
   *   salary due     = monthly gross / days in the month x days worked in the last month
   *   leave          = basic / 26 x encashable leave days
   *   gratuity       = basic x 15 / 26 x completed years (a part year over 6 months counts),
   *                    only from 5 years of service, capped at 20 lakh
   *   notice         = monthly gross / 30 x shortfall days, unless waived
   */
  async calculateSettlement(id: string, input: SettlementInput) {
    const r = await this.resignation(id);
    if (r.status !== 'accepted')
      throw new BadRequestException('The settlement is worked out for an accepted resignation');
    const existing = await this.prisma.fullFinalSettlement.findFirst({
      where: { resignationId: id },
    });
    if (existing && !['pending', 'pending_approval'].includes(existing.status)) {
      throw new BadRequestException(
        `The settlement is ${existing.status}; it can no longer be recalculated`,
      );
    }
    const e = await this.employee(r.employeeId);
    const lastDay = dateOnly(r.approvedLastDay ?? r.requestedLastDay);
    const gross = Number(e.grossSalary) || (Number(e.ctc) ? Number(e.ctc) / 12 : 0);
    const basic = Number(e.basicSalary) || round2(gross * 0.4);
    if (!gross)
      throw new BadRequestException(
        `${r.employeeName} has no salary on file; set it on the employee record first`,
      );

    const daysInMonth = new Date(
      Date.UTC(lastDay.getUTCFullYear(), lastDay.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const salaryDays = input.salaryDays ?? lastDay.getUTCDate();
    const salaryDue = round2((gross / daysInMonth) * salaryDays);

    let leaveDays = input.leaveEncashDays;
    let leaveBalance = 0;
    if (leaveDays === undefined) {
      const balances = await this.ds
        .getRepository(LeaveBalance)
        .find({ where: { employeeId: e.id, year: lastDay.getUTCFullYear() } });
      const types = balances.length
        ? await this.ds
            .getRepository(LeaveType)
            .find({ where: { id: In(balances.map((b) => b.leaveTypeId)) } })
        : [];
      leaveDays = 0;
      for (const b of balances) {
        const t = types.find((x) => x.id === b.leaveTypeId);
        const avail = Math.max(0, Number(b.available) || 0);
        leaveBalance += avail;
        if (t?.allowEncashment)
          leaveDays += t.maxEncashmentDays ? Math.min(avail, Number(t.maxEncashmentDays)) : avail;
      }
    }
    const leaveEncashment = round2((basic / 26) * leaveDays);

    const joined = e.joiningDate ? dateOnly(e.joiningDate) : null;
    const serviceYears = joined ? (lastDay.getTime() - joined.getTime()) / (365.25 * DAY) : 0;
    const countedYears = Math.floor(serviceYears) + (serviceYears % 1 > 0.5 ? 1 : 0);
    const gratuity =
      serviceYears >= 4.65 ? Math.min(2_000_000, round2(basic * (15 / 26) * countedYears)) : 0;

    const shortfall = r.shortfallDays ?? 0;
    const waived = input.waiveNoticeRecovery ?? r.earlyReleaseApproved === true;
    const noticePeriodRecovery = waived ? 0 : round2((gross / 30) * shortfall);

    const clearance = await this.prisma.exitClearance.findFirst({
      where: { resignationId: id },
      include: { assetReturns: true },
    });
    const assetRecovery = round2(
      (clearance?.assetReturns ?? []).reduce((s, a) => s + Number(a.recoveryAmount ?? 0), 0),
    );

    const bonus = input.bonus ?? 0;
    const otherEarnings = input.otherEarnings ?? 0;
    const loanRecovery = input.loanRecovery ?? 0;
    const advanceRecovery = input.advanceRecovery ?? 0;
    const taxDeduction = input.taxDeduction ?? 0;
    const otherDeductions = input.otherDeductions ?? 0;
    const totalEarnings = round2(salaryDue + leaveEncashment + gratuity + bonus + otherEarnings);
    const totalDeductions = round2(
      noticePeriodRecovery +
        loanRecovery +
        advanceRecovery +
        assetRecovery +
        taxDeduction +
        otherDeductions,
    );

    const data = {
      lastWorkingDay: lastDay,
      salaryDue,
      leaveBalance: Math.round(leaveBalance),
      leaveEncashDays: Math.round(leaveDays),
      leaveEncashment,
      gratuity,
      gratuityYears: round2(serviceYears),
      bonus,
      otherEarnings,
      totalEarnings,
      noticePeriodRecovery,
      shortfallDays: shortfall,
      loanRecovery,
      advanceRecovery,
      assetRecovery,
      taxDeduction,
      otherDeductions,
      totalDeductions,
      netPayable: round2(totalEarnings - totalDeductions),
      status: 'pending_approval',
      calculatedAt: new Date(),
      calculatedBy: actor(),
      remarks: input.remarks,
      otherEarningsDetails: {
        salaryDays,
        daysInMonth,
        monthlyGross: gross,
        monthlyBasic: basic,
        noticeWaived: waived,
      } as any,
    };
    if (existing) {
      const res = await this.prisma.fullFinalSettlement.updateMany({
        where: { id: existing.id, status: { in: ['pending', 'pending_approval'] } },
        data,
      });
      if (!res.count) throw new ConflictException('The settlement moved on in the meantime');
    } else {
      const settlementNumber = await nextDocumentNumberPrisma(
        this.prisma,
        'FullFinalSettlement',
        'settlementNumber',
        {
          prefix: 'FNF-',
          width: 5,
        },
      );
      await this.prisma.fullFinalSettlement.create({
        data: {
          ...data,
          settlementNumber,
          resignationId: id,
          employeeId: r.employeeId,
          employeeName: r.employeeName,
          employeeCode: r.employeeCode,
          companyId: companyId(),
        },
      });
    }
    return this.detail(id);
  }

  async approveSettlement(id: string) {
    const s = await this.prisma.fullFinalSettlement.findFirst({ where: { resignationId: id } });
    if (!s) throw new BadRequestException('Calculate the settlement first');
    if (s.calculatedBy && s.calculatedBy === actor()) {
      throw new BadRequestException('Another user must approve a settlement you calculated');
    }
    assertNotOwnRecord(s as any);
    await this.assertRecoveriesFinal(id, Number(s.assetRecovery ?? 0));
    const res = await this.prisma.fullFinalSettlement.updateMany({
      where: { id: s.id, status: 'pending_approval' },
      data: { status: 'approved', approvedAt: new Date(), approvedBy: actor() },
    });
    if (!res.count) throw new ConflictException(`The settlement is ${s.status.replace(/_/g, ' ')}`);
    return this.detail(id);
  }

  /**
   * Asset recoveries are final once IT has signed off; the settlement must
   * carry exactly what was recorded.
   */
  private async assertRecoveriesFinal(id: string, settled: number) {
    const c = await this.prisma.exitClearance.findFirst({
      where: { resignationId: id },
      include: { assetReturns: true },
    });
    if (c && !c.itClearance)
      throw new BadRequestException(
        'IT must sign off the asset returns before the settlement is approved',
      );
    const recorded = round2(
      (c?.assetReturns ?? []).reduce((sum, a) => sum + Number(a.recoveryAmount ?? 0), 0),
    );
    if (Math.abs(recorded - round2(settled)) > 0.005) {
      throw new BadRequestException(
        `Asset recoveries changed to ${recorded}; recalculate the settlement`,
      );
    }
  }

  /** Pay once the clearance is complete. */
  async paySettlement(
    id: string,
    input: { paymentDate?: string; paymentMode: string; paymentReference: string },
  ) {
    const clearance = await this.prisma.exitClearance.findFirst({ where: { resignationId: id } });
    if (clearance?.status !== 'completed')
      throw new BadRequestException('Complete the clearance before paying the settlement');
    const s = await this.prisma.fullFinalSettlement.findFirst({ where: { resignationId: id } });
    if (!s) throw new BadRequestException('Calculate the settlement first');
    await this.assertRecoveriesFinal(id, Number(s.assetRecovery ?? 0));
    const res = await this.prisma.fullFinalSettlement.updateMany({
      where: { id: s.id, status: 'approved' },
      data: {
        status: 'paid',
        paymentDate: input.paymentDate ? new Date(input.paymentDate) : new Date(),
        paymentMode: input.paymentMode,
        paymentReference: input.paymentReference,
      },
    });
    if (!res.count)
      throw new ConflictException(
        `Only an approved settlement can be paid (this one is ${s.status.replace(/_/g, ' ')})`,
      );
    return this.detail(id);
  }

  // -------------------------------------------------------------- documents

  /**
   * Issue an exit document. The relieving letter needs the clearance complete
   * and the settlement paid; the certificates need the last day reached.
   */
  async generateDocument(id: string, type: ExitDocumentType) {
    const r = await this.detail(id);
    if (!['accepted', 'exited'].includes(r.status))
      throw new BadRequestException('Exit documents are issued for an accepted resignation');
    if (
      type === 'relieving_letter' &&
      (r.clearance?.status !== 'completed' || r.settlement?.status !== 'paid')
    ) {
      throw new BadRequestException(
        'The relieving letter needs the clearance complete and the settlement paid',
      );
    }
    if (dateOnly(r.lastWorkingDay) > dateOnly(new Date())) {
      throw new BadRequestException('Exit documents are issued from the last working day');
    }
    if (r.exitDocuments.some((d) => d.documentType === type))
      throw new ConflictException(`${EXIT_DOCUMENT_TYPES[type]} was already issued`);
    const documentNumber = await nextDocumentNumberPrisma(
      this.prisma,
      'ExitDocument',
      'documentNumber',
      { prefix: 'EXD-', width: 5 },
    );
    await this.prisma.exitDocument.create({
      data: {
        documentNumber,
        resignationId: id,
        employeeId: r.employeeId,
        employeeName: r.employeeName,
        documentType: type,
        documentName: EXIT_DOCUMENT_TYPES[type],
        status: 'generated',
        generatedAt: new Date(),
        generatedBy: actor(),
        companyId: companyId(),
      },
    });
    return this.detail(id);
  }

  async deliverDocument(
    id: string,
    docId: string,
    input: { deliveryMode: string; trackingNumber?: string; deliveryAddress?: string },
  ) {
    const res = await this.prisma.exitDocument.updateMany({
      where: { id: docId, resignationId: id, status: 'generated' },
      data: { status: 'delivered', deliveredAt: new Date(), ...input },
    });
    if (!res.count)
      throw new BadRequestException('Only a generated document can be marked delivered');
    return this.detail(id);
  }

  /** Data for printing a document. */
  async documentData(id: string, docId: string) {
    const r = await this.detail(id);
    const doc = r.exitDocuments.find((d) => d.id === docId);
    if (!doc) throw new NotFoundException('Document not found');
    const e = await this.employee(r.employeeId);
    return {
      document: doc,
      employee: {
        name: r.employeeName,
        code: r.employeeCode,
        designation: (e.designation as any)?.title ?? null,
        department: (e.department as any)?.name ?? null,
        joiningDate: e.joiningDate,
      },
      lastWorkingDay: r.lastWorkingDay,
      resignationDate: r.resignationDate,
    };
  }

  // ------------------------------------------------------------------- exit

  /** Close the exit: clearance done and settlement paid; the employee is marked resigned. */
  async complete(id: string) {
    const r = await this.detail(id);
    if (r.status !== 'accepted')
      throw new BadRequestException(`The resignation is ${r.status.replace(/_/g, ' ')}`);
    if (r.clearance?.status !== 'completed')
      throw new BadRequestException('The clearance is not complete');
    if (r.settlement?.status !== 'paid')
      throw new BadRequestException('The settlement is not paid');
    if (dateOnly(r.lastWorkingDay) > dateOnly(new Date())) {
      throw new BadRequestException('The exit is completed from the last working day');
    }
    await this.moveResignation(id, ['accepted'], { status: 'exited' });
    await this.ds.getRepository(Employee).update(
      { id: r.employeeId },
      {
        status: EmployeeStatus.RESIGNED,
        lastWorkingDay: r.lastWorkingDay as any,
        relievingDate: r.lastWorkingDay as any,
        exitReason: r.resignationReason,
        exitNotes: r.reasonDetails ?? undefined,
      },
    );
    return this.detail(id);
  }

  async summary() {
    const rows = await this.list({});
    const count = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
    return {
      pendingAcceptance: count((r) => r.status === 'submitted'),
      earlyReleaseRequests: count((r) => r.status === 'early_release_requested'),
      inClearance: count((r) => r.stage === 'clearance'),
      settlementPending: count((r) => r.stage === 'settlement'),
      readyToExit: count((r) => r.stage === 'ready_to_exit'),
      exitedThisYear: count(
        (r) =>
          r.status === 'exited' && new Date(r.updatedAt).getFullYear() === new Date().getFullYear(),
      ),
      leavingIn30Days: count(
        (r) =>
          ['accepted', 'early_release_requested'].includes(r.status) &&
          r.daysToLastDay >= 0 &&
          r.daysToLastDay <= 30,
      ),
    };
  }
}
