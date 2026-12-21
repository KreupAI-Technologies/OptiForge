import { nextDocumentNumber } from '../../../common/numbering';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PayrollSalaryRevision } from '../entities/payroll-salary-revision.entity';
import { Employee } from '../entities/employee.entity';
import { Department } from '../entities/department.entity';
import { Designation } from '../entities/designation.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

const actor = () => TenantContext.current()?.username ?? 'system';
const today = () => new Date().toISOString().slice(0, 10);
const round2 = (n: number) => Math.round(n * 100) / 100;
const OPEN = ['proposed', 'approved'];

/**
 * Salary revisions and increments (category 'revision'):
 * proposed (current salary read from the employee record, new gross from a
 * percentage or an amount, basic kept in proportion) -> approved by someone
 * other than the proposer -> implemented on or after the effective date,
 * which writes the new gross / basic / CTC onto the employee so the next
 * payroll run pays it, and numbers the increment letter. Proposed or
 * approved revisions can be cancelled with a reason. One open revision per
 * employee at a time.
 */

@Injectable()
export class PayrollSalaryRevisionService {
  constructor(
    @InjectRepository(PayrollSalaryRevision)
    private readonly repo: Repository<PayrollSalaryRevision>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    category?: string;
    status?: string;
    search?: string;
  }): Promise<PayrollSalaryRevision[]> {
    const qb = this.repo
      .createQueryBuilder('row')
      .where('row.companyId = :companyId', {
        companyId: companyOr(filters?.companyId, 'company-1'),
      })
      .orderBy('row.createdAt', 'DESC');

    if (filters?.category) {
      qb.andWhere('row.category = :category', { category: filters.category });
    }
    if (filters?.status) {
      qb.andWhere('row.status = :status', { status: filters.status });
    }
    if (filters?.search) {
      qb.andWhere(
        '(LOWER(row.employeeName) LIKE :search OR LOWER(row.employeeCode) LIKE :search)',
        { search: `%${filters.search.toLowerCase()}%` },
      );
    }
    return qb.getMany();
  }

  async findOne(id: string): Promise<PayrollSalaryRevision> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Salary revision ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<PayrollSalaryRevision> & { companyId?: string },
  ): Promise<PayrollSalaryRevision> {
    if ((data.category ?? 'revision') === 'revision') {
      throw new BadRequestException('Propose a salary revision instead');
    }
    const entity = this.repo.create({
      ...data,
      companyId: companyOr(data.companyId, 'company-1'),
    });
    return this.repo.save(entity);
  }

  async update(id: string, data: Partial<PayrollSalaryRevision>): Promise<PayrollSalaryRevision> {
    const entity = await this.findOne(id);
    if (entity.category === 'revision' || (data?.category ?? entity.category) === 'revision') {
      throw new BadRequestException(
        'Salary revisions change through propose, approve, cancel and implement',
      );
    }
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.category === 'revision' && entity.status === 'implemented') {
      throw new BadRequestException('An implemented revision is part of the salary history');
    }
    await this.repo.remove(entity);
  }

  // --- Workflow -------------------------------------------------------------

  async propose(body: {
    employeeId: string;
    revisionType: string;
    effectiveDate: string;
    incrementPercent?: number;
    revisedGross?: number;
    newDesignation?: string;
    reason: string;
  }): Promise<PayrollSalaryRevision> {
    const m = this.repo.manager;
    const e = await m.getRepository(Employee).findOne({ where: { id: body.employeeId } });
    if (!e) throw new NotFoundException('Employee not found');
    const current = Number(e.grossSalary) || 0;
    if (!(current > 0))
      throw new BadRequestException(`${e.employeeCode} has no gross salary to revise`);
    let revised: number;
    if (body.revisedGross != null) revised = round2(body.revisedGross);
    else if (body.incrementPercent != null)
      revised = round2(current * (1 + body.incrementPercent / 100));
    else throw new BadRequestException('Give the increment % or the new gross');
    if (revised === current)
      throw new BadRequestException('The new gross is the same as the current one');
    if (revised < current && body.revisionType !== 'correction') {
      throw new BadRequestException('Only a correction can reduce salary');
    }
    const open = await this.repo.findOne({
      where: { category: 'revision', employeeId: e.id, status: In(OPEN) },
    });
    if (open)
      throw new BadRequestException(
        `${e.employeeCode} already has an open revision effective ${open.effectiveDate}`,
      );
    const basic = Number(e.basicSalary) || round2(current * 0.5);
    const ratio = revised / current;
    const [dept, desig] = await Promise.all([
      e.departmentId
        ? m.getRepository(Department).findOne({ where: { id: e.departmentId } })
        : null,
      e.designationId
        ? m.getRepository(Designation).findOne({ where: { id: e.designationId } })
        : null,
    ]);
    return this.repo.save(
      this.repo.create({
        companyId: e.companyId ?? companyOr(undefined, 'company-1'),
        category: 'revision',
        employeeId: e.id,
        employeeCode: e.employeeCode,
        employeeName: e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim(),
        designation: (desig as any)?.title ?? (desig as any)?.name ?? null,
        department: dept?.name ?? null,
        effectiveDate: body.effectiveDate,
        currentSalary: current,
        revisedSalary: revised,
        incrementPercent: round2(((revised - current) / current) * 100),
        status: 'proposed',
        details: {
          revisionType: body.revisionType,
          reason: body.reason.trim(),
          currentBasic: basic,
          revisedBasic: round2(basic * ratio),
          currentCtc: Number(e.ctc) || round2(current * 12),
          revisedCtc: round2((Number(e.ctc) || current * 12) * ratio),
          newDesignation: body.newDesignation?.trim() || null,
          email: e.companyEmail || e.personalEmail || null,
          proposedBy: actor(),
          proposedAt: new Date().toISOString(),
        },
      } as Partial<PayrollSalaryRevision>),
    );
  }

  /** Propose the same % increase for many employees; each is checked on its own. */
  async proposeBulk(body: {
    employeeIds: string[];
    incrementPercent: number;
    effectiveDate: string;
    reason: string;
    revisionType?: string;
  }) {
    const created: PayrollSalaryRevision[] = [];
    const skipped: Array<{ employeeId: string; reason: string }> = [];
    for (const employeeId of [...new Set(body.employeeIds)]) {
      try {
        created.push(
          await this.propose({
            employeeId,
            revisionType: body.revisionType ?? 'annual',
            effectiveDate: body.effectiveDate,
            incrementPercent: body.incrementPercent,
            reason: body.reason,
          }),
        );
      } catch (err) {
        skipped.push({ employeeId, reason: err instanceof Error ? err.message : String(err) });
      }
    }
    return { created, skipped };
  }

  private async revision(id: string): Promise<PayrollSalaryRevision> {
    const r = await this.findOne(id);
    if (r.category !== 'revision') throw new BadRequestException('Not a salary revision');
    return r;
  }

  async approve(id: string): Promise<PayrollSalaryRevision> {
    const r = await this.revision(id);
    if (r.status !== 'proposed') throw new BadRequestException(`Revision is ${r.status}`);
    if (r.details?.proposedBy === actor() && process.env.ALLOW_SELF_APPROVAL !== 'true') {
      throw new BadRequestException('Whoever proposed a revision cannot approve it');
    }
    r.status = 'approved';
    r.details = { ...(r.details ?? {}), approvedBy: actor(), approvedAt: new Date().toISOString() };
    return this.repo.save(r);
  }

  async cancel(id: string, reason: string): Promise<PayrollSalaryRevision> {
    const r = await this.revision(id);
    if (!OPEN.includes(r.status))
      throw new BadRequestException(`A ${r.status} revision cannot be cancelled`);
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    r.status = 'cancelled';
    r.details = { ...(r.details ?? {}), cancelledBy: actor(), cancelReason: reason.trim() };
    return this.repo.save(r);
  }

  /** Write the new salary onto the employee from the effective date, and number the letter. */
  async implement(id: string): Promise<PayrollSalaryRevision> {
    return this.repo.manager.transaction(async (m) => {
      const repo = m.getRepository(PayrollSalaryRevision);
      const r = await repo.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!r || r.category !== 'revision') throw new NotFoundException('Salary revision not found');
      if (r.status !== 'approved')
        throw new BadRequestException('Only an approved revision can be implemented');
      if (r.effectiveDate > today())
        throw new BadRequestException(
          `Implement on or after the effective date (${r.effectiveDate})`,
        );
      const empRepo = m.getRepository(Employee);
      const e = await empRepo.findOne({ where: { id: r.employeeId } });
      if (!e) throw new NotFoundException('Employee not found');
      if (round2(Number(e.grossSalary) || 0) !== round2(Number(r.currentSalary))) {
        throw new BadRequestException(
          `${e.employeeCode}'s salary changed since this was proposed (now ${Number(e.grossSalary)}); cancel and propose again`,
        );
      }
      e.grossSalary = Number(r.revisedSalary);
      e.basicSalary = Number(r.details?.revisedBasic) || e.basicSalary;
      e.ctc = Number(r.details?.revisedCtc) || e.ctc;
      await empRepo.save(e);
      // The letter number lives in details, so the counter is keyed on a column
      // that never holds it (no seed scan hits); document_sequences keeps it gap-free
      // and safe under concurrent implementations.
      const letterNumber = await nextDocumentNumber(m, PayrollSalaryRevision, 'employeeCode', {
        format: (n) => `INC/${new Date().getFullYear()}/${String(n).padStart(4, '0')}`,
      });
      r.status = 'implemented';
      r.details = {
        ...(r.details ?? {}),
        implementedBy: actor(),
        implementedAt: new Date().toISOString(),
        letterNumber,
      };
      return repo.save(r);
    });
  }

  /** Record that the increment letter was handed over / e-mailed. */
  async markLetterSent(id: string): Promise<PayrollSalaryRevision> {
    const r = await this.revision(id);
    if (r.status !== 'implemented')
      throw new BadRequestException('A letter is issued once the revision is implemented');
    r.details = {
      ...(r.details ?? {}),
      letterSentAt: new Date().toISOString(),
      letterSentBy: actor(),
    };
    return this.repo.save(r);
  }
}
