import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Employee } from '../entities/employee.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveEncashment } from '../entities/leave-encashment.entity';
import { LeaveEncashmentRule } from '../entities/leave-encashment-rule.entity';
import { LeaveType } from '../entities/leave-type.entity';
import { actor, today } from '../expenses/approval-flow';
import { matchRule, nextApproval, orderedLevels, ruleProblems } from '../expenses/expense-policy';
import { signedInUserHoldsRole } from '../expenses/role-check';
import {
  encashableDays,
  encashmentAmount,
  encashmentDivisor,
  financialYearOf,
  perDayRate,
} from '../leave/encashment-calc';

export interface EncashmentInput {
  employeeId?: string;
  leaveTypeId?: string;
  leaveTypeCode?: string;
  encashedDays?: number | string;
  remarks?: string;
  /** 'draft' keeps it unsubmitted; anything else submits it. */
  status?: string;
}

export interface EncashableLeave {
  leaveTypeId: string;
  code: string;
  name: string;
  year: number;
  available: number;
  pending: number;
  maxEncashmentDays: number | null;
  encashable: number;
  perDayRate: number;
}

const OPEN = ['draft', 'pending', 'rejected'];

/**
 * Leave encashment requests:
 *   draft -> pending (days reserved as pending in the leave balance) ->
 *   approved level by level under the matching rule (days leave the balance
 *   as encashed) -> processed (paid). Pending -> rejected (reservation
 *   released) -> edited and submitted again; draft/pending/rejected can be
 *   cancelled. Days, rate and amount are always computed here: rate =
 *   monthly basic / LEAVE_ENCASHMENT_DAYS_DIVISOR (26).
 */
@Injectable()
export class LeaveEncashmentService {
  constructor(
    @InjectRepository(LeaveEncashment)
    private readonly repo: Repository<LeaveEncashment>,
    @InjectRepository(LeaveEncashmentRule)
    private readonly rules: Repository<LeaveEncashmentRule>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(status?: string): Promise<LeaveEncashment[]> {
    const where: Record<string, any> = {};
    if (status) where.status = status === 'submitted' ? 'pending' : status;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<LeaveEncashment> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Leave encashment ${id} not found`);
    return entity;
  }

  /** Leave types the employee can encash this year, with free days and the day rate. */
  async encashable(employeeId: string): Promise<EncashableLeave[]> {
    const employee = await this.employee(this.dataSource.manager, employeeId);
    const year = new Date().getFullYear();
    const types = await this.dataSource
      .getRepository(LeaveType)
      .find({ where: { allowEncashment: true } });
    if (!types.length) return [];
    const balances = await this.dataSource.getRepository(LeaveBalance).find({
      where: { employeeId, year, leaveTypeId: In(types.map((t) => t.id)) },
    });
    const rate = perDayRate(Number(employee.basicSalary ?? 0), encashmentDivisor());
    return types.map((t) => {
      const b = balances.find((x) => x.leaveTypeId === t.id);
      const available = Number(b?.available ?? 0);
      const pending = Number(b?.pending ?? 0);
      const max = Number(t.maxEncashmentDays ?? 0) || null;
      return {
        leaveTypeId: t.id,
        code: t.code,
        name: t.name,
        year,
        available,
        pending,
        maxEncashmentDays: max,
        encashable: b ? encashableDays({ available, pending, maxEncashmentDays: max }) : 0,
        perDayRate: rate,
      };
    });
  }

  async create(input: EncashmentInput): Promise<LeaveEncashment> {
    const draft = input.status === 'draft';
    const fields = await this.compute(this.dataSource.manager, input);
    const saved = await this.repo.save(
      this.repo.create({
        ...fields,
        remarks: input.remarks ?? null,
        requestDate: today(),
        status: 'draft',
        createdBy: actor(),
        approvalLevel: 0,
      } as Partial<LeaveEncashment>),
    );
    return draft ? saved : this.submit(saved.id);
  }

  /** Edit days, leave type or remarks of a draft or rejected request (recomputed). */
  async update(id: string, input: EncashmentInput): Promise<LeaveEncashment> {
    const e = await this.findOne(id);
    if (e.status !== 'draft' && e.status !== 'rejected') {
      throw new BadRequestException(`A ${e.status} request can't be edited`);
    }
    const fields = await this.compute(this.dataSource.manager, {
      employeeId: input.employeeId ?? e.employeeId,
      leaveTypeId:
        input.leaveTypeId ?? (input.leaveTypeCode ? undefined : (e.leaveTypeId ?? undefined)),
      leaveTypeCode: input.leaveTypeCode ?? e.leaveTypeCode,
      encashedDays: input.encashedDays ?? e.encashedDays,
    });
    await this.repo.update({ id, status: In(['draft', 'rejected']) }, {
      ...fields,
      remarks: input.remarks ?? e.remarks,
    } as any);
    return this.findOne(id);
  }

  async submit(id: string): Promise<LeaveEncashment> {
    await this.dataSource.transaction(async (m) => {
      const e = await m.getRepository(LeaveEncashment).findOne({ where: { id } });
      if (!e) throw new NotFoundException(`Leave encashment ${id} not found`);
      if (e.status !== 'draft' && e.status !== 'rejected') {
        throw new BadRequestException(
          `Only a draft or rejected request can be submitted (this one is ${e.status})`,
        );
      }
      // Recompute against today's balance and salary.
      const fields = await this.compute(m, {
        employeeId: e.employeeId,
        leaveTypeId: e.leaveTypeId ?? undefined,
        leaveTypeCode: e.leaveTypeCode,
        encashedDays: e.encashedDays,
      });
      const b = await this.balance(m, e.employeeId, fields.leaveTypeId!, fields.balanceYear!);
      await this.transition(m, id, ['draft', 'rejected'], {
        ...fields,
        status: 'pending',
        submittedOn: today(),
        rejectionReason: null,
        approvalLevel: 0,
        approvalTrail: null,
      });
      await this.move(m, b, { pending: Number(fields.encashedDays) }, id, 'encashment requested');
    });
    return this.findOne(id);
  }

  /**
   * One approval. Under a matching rule this approves the next level (role
   * holder or system administrator; nobody approves two levels); the last
   * level approves the request and moves the days out of the balance.
   */
  async approve(id: string): Promise<LeaveEncashment> {
    const e = await this.findOne(id);
    assertNotOwnRecord(e as any);
    if (e.status !== 'pending')
      throw new BadRequestException(`The request is ${e.status}; this needs it to be pending`);
    const levels = await this.levelsFor(e);
    const who = actor();
    const trail = e.approvalTrail ?? [];
    const done = e.approvalLevel ?? 0;
    const step = nextApproval(levels, trail, done, who);
    if (step.refusal) throw new ForbiddenException(step.refusal);
    if (
      step.level &&
      !TenantContext.current()?.isSystemAdmin &&
      !(await signedInUserHoldsRole(this.dataSource, step.level.role))
    ) {
      throw new ForbiddenException(
        `Level ${step.level.level} of this request needs a holder of the ${step.level.role} role`,
      );
    }
    const nextTrail = [
      ...trail,
      { level: done + 1, role: step.level?.role ?? null, by: who, at: new Date().toISOString() },
    ];
    await this.dataSource.transaction(async (m) => {
      const res = await m.getRepository(LeaveEncashment).update(
        { id, status: 'pending', approvalLevel: done },
        step.final
          ? {
              status: 'approved',
              approvedBy: who,
              approvedOn: today(),
              approvalLevel: done + 1,
              approvalTrail: nextTrail as any,
            }
          : { approvalLevel: done + 1, approvalTrail: nextTrail as any },
      );
      if (!res.affected)
        throw new ConflictException('The request changed in the meantime; reload it');
      if (step.final) {
        const b = await this.balance(m, e.employeeId, e.leaveTypeId!, e.balanceYear!);
        const days = Number(e.encashedDays);
        if (Number(b.available) < days) {
          throw new BadRequestException(
            `Only ${b.available} day(s) are left in the balance; this needs ${days}`,
          );
        }
        await this.move(m, b, { pending: -days, encashed: days }, id, 'encashed');
      }
    });
    return this.findOne(id);
  }

  async reject(id: string, reason: string): Promise<LeaveEncashment> {
    if (!reason?.trim()) throw new BadRequestException('Say why the request is rejected');
    const e = await this.findOne(id);
    assertNotOwnRecord(e as any);
    await this.dataSource.transaction(async (m) => {
      await this.transition(m, id, ['pending'], {
        status: 'rejected',
        rejectionReason: reason.trim(),
        approvedBy: actor(),
      });
      await this.release(m, e, 'encashment rejected');
    });
    return this.findOne(id);
  }

  async cancel(id: string): Promise<LeaveEncashment> {
    const e = await this.findOne(id);
    if (!OPEN.includes(e.status))
      throw new BadRequestException(`A ${e.status} request can't be cancelled`);
    await this.dataSource.transaction(async (m) => {
      await this.transition(m, id, OPEN, { status: 'cancelled' });
      if (e.status === 'pending') await this.release(m, e, 'encashment cancelled');
    });
    return this.findOne(id);
  }

  /** Record the payout of an approved request. */
  async process(
    id: string,
    input: { paymentMode?: string; paymentReference?: string; paymentMonth?: string },
  ) {
    if (!input.paymentMode?.trim()) throw new BadRequestException('Choose how the amount is paid');
    if (input.paymentMode !== 'payroll' && !input.paymentReference?.trim()) {
      throw new BadRequestException('Enter the payment reference');
    }
    await this.dataSource.transaction((m) =>
      this.transition(m, id, ['approved'], {
        status: 'processed',
        processedOn: today(),
        paymentMode: input.paymentMode!.trim(),
        paymentReference: input.paymentReference?.trim() || null,
        paymentMonth: input.paymentMonth?.trim() || null,
      } as any),
    );
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const e = await this.findOne(id);
    if (e.status !== 'draft')
      throw new BadRequestException('Only a draft request can be deleted; cancel it instead');
    await this.repo.remove(e);
  }

  // ---- approval rules ----------------------------------------------------

  listRules(): Promise<LeaveEncashmentRule[]> {
    return this.rules.find({ order: { minAmount: 'ASC' } });
  }

  async saveRule(
    id: string | null,
    body: Partial<LeaveEncashmentRule>,
  ): Promise<LeaveEncashmentRule> {
    const row = id ? await this.rules.findOne({ where: { id } }) : this.rules.create();
    if (!row) throw new NotFoundException(`Encashment rule ${id} not found`);
    const { id: _i, companyId: _c, createdAt: _a, updatedAt: _u, ...data } = body as any;
    const merged = { ...row, ...data };
    const problems = ruleProblems(merged);
    if (problems.length) throw new BadRequestException(problems.join('; '));
    Object.assign(row, data, { name: String(merged.name).trim(), levels: orderedLevels(merged) });
    return this.rules.save(row);
  }

  async removeRule(id: string): Promise<void> {
    const row = await this.rules.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Encashment rule ${id} not found`);
    await this.rules.remove(row);
  }

  /** The rule and levels a request needs (empty levels = one approval by someone else). */
  async approvalPlan(id: string) {
    const e = await this.findOne(id);
    const rules = await this.rules.find({ where: { isActive: true } });
    const rule = matchRule(
      rules.map((r) => ({ ...r, category: null, requireJustification: false })),
      null,
      Number(e.grossAmount ?? 0),
    );
    return {
      rule: rule ? { id: rule.id, name: rule.name } : null,
      levels: orderedLevels(rule),
      done: e.approvalLevel ?? 0,
    };
  }

  // ---- internals -----------------------------------------------------------

  private async levelsFor(e: LeaveEncashment) {
    const rules = await this.rules.find({ where: { isActive: true } });
    const rule = matchRule(
      rules.map((r) => ({ ...r, category: null, requireJustification: false })),
      null,
      Number(e.grossAmount ?? 0),
    );
    return orderedLevels(rule);
  }

  private async employee(m: EntityManager, id?: string): Promise<Employee> {
    if (!id) throw new BadRequestException('Choose the employee');
    const emp = await m.getRepository(Employee).findOne({ where: { id } });
    if (!emp) throw new BadRequestException('Unknown employee');
    return emp;
  }

  /** Validated, computed fields of a request (employee, leave type, days, rate, amounts). */
  private async compute(
    m: EntityManager,
    input: EncashmentInput,
  ): Promise<Partial<LeaveEncashment>> {
    const emp = await this.employee(m, input.employeeId);
    const typeRepo = m.getRepository(LeaveType);
    const type = input.leaveTypeId
      ? await typeRepo.findOne({ where: { id: input.leaveTypeId } })
      : input.leaveTypeCode
        ? await typeRepo.findOne({ where: { code: input.leaveTypeCode } })
        : null;
    if (!type) throw new BadRequestException('Choose the leave type to encash');
    if (!type.allowEncashment) throw new BadRequestException(`${type.name} can't be encashed`);
    const days = Number(input.encashedDays);
    if (!(days > 0)) throw new BadRequestException('Enter the number of days to encash');
    if (Math.round(days * 2) !== days * 2)
      throw new BadRequestException('Days can be whole or half days only');
    const year = new Date().getFullYear();
    const b = await m
      .getRepository(LeaveBalance)
      .findOne({ where: { employeeId: emp.id, leaveTypeId: type.id, year } });
    if (!b)
      throw new BadRequestException(
        `${emp.fullName || emp.employeeCode} has no ${type.name} balance for ${year}`,
      );
    const max = Number(type.maxEncashmentDays ?? 0) || null;
    const free = encashableDays({
      available: Number(b.available),
      pending: Number(b.pending),
      maxEncashmentDays: max,
    });
    if (days > free)
      throw new BadRequestException(
        `Only ${free} day(s) of ${type.name} can be encashed; this asks for ${days}`,
      );
    const rate = perDayRate(Number(emp.basicSalary ?? 0), encashmentDivisor());
    if (!(rate > 0))
      throw new BadRequestException(
        `Set ${emp.fullName || emp.employeeCode}'s basic salary first; encashment is paid on basic`,
      );
    const gross = encashmentAmount(days, rate);
    return {
      employeeId: emp.id,
      employeeName:
        emp.fullName ||
        [emp.firstName, (emp as any).lastName].filter(Boolean).join(' ') ||
        emp.employeeCode,
      leaveTypeId: type.id,
      leaveType: type.name,
      leaveTypeCode: type.code,
      balanceYear: year,
      financialYear: financialYearOf(new Date()),
      encashedDays: days,
      perDayRate: rate,
      grossAmount: gross,
      tdsDeducted: 0,
      netAmount: gross,
    };
  }

  private async balance(
    m: EntityManager,
    employeeId: string,
    leaveTypeId: string,
    year: number,
  ): Promise<LeaveBalance> {
    const b = await m.getRepository(LeaveBalance).findOne({
      where: { employeeId, leaveTypeId, year },
      lock: { mode: 'pessimistic_write' },
    });
    if (!b) throw new BadRequestException(`No leave balance for ${year}`);
    return b;
  }

  private async release(m: EntityManager, e: LeaveEncashment, what: string) {
    if (!e.leaveTypeId || !e.balanceYear) return;
    const b = await m.getRepository(LeaveBalance).findOne({
      where: { employeeId: e.employeeId, leaveTypeId: e.leaveTypeId, year: e.balanceYear },
      lock: { mode: 'pessimistic_write' },
    });
    if (b) await this.move(m, b, { pending: -Number(e.encashedDays) }, e.id, what);
  }

  private async move(
    m: EntityManager,
    b: LeaveBalance,
    change: { pending?: number; encashed?: number },
    refId: string,
    what: string,
  ) {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    b.pending = Math.max(0, r2(Number(b.pending) + (change.pending ?? 0)));
    b.encashed = r2(Number(b.encashed ?? 0) + (change.encashed ?? 0));
    b.available = r2(Number(b.available) - (change.encashed ?? 0));
    b.history = [
      ...(b.history ?? []),
      {
        date: new Date(),
        type: what,
        days: Math.abs(change.encashed ?? change.pending ?? 0),
        reason: 'Leave encashment',
        referenceId: refId,
      },
    ];
    await m.getRepository(LeaveBalance).save(b);
  }

  private async transition(
    m: EntityManager,
    id: string,
    from: string[],
    patch: Record<string, unknown>,
  ) {
    const res = await m
      .getRepository(LeaveEncashment)
      .update({ id, status: In(from) }, patch as any);
    if (!res.affected)
      throw new ConflictException('The request changed in the meantime; reload it');
  }
}
