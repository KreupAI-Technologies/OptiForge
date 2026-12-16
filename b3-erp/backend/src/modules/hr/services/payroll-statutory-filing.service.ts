import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { PayrollStatutoryFiling } from '../entities/payroll-statutory-filing.entity';
import { Payroll, PayrollStatus } from '../entities/payroll.entity';
import { SalarySlip } from '../entities/salary-slip.entity';
import { companyOr, TenantContext } from '../../../common/tenancy/tenant-context';

export type ReturnKind = 'pf' | 'esi' | 'pt' | 'tds';

/** Category of the filing row each return kind is kept under. */
export const RETURN_CATEGORY: Record<ReturnKind, string> = {
  pf: 'pf-returns',
  esi: 'esi-returns',
  pt: 'pt',
  tds: 'tds-challan',
};

/** Day of the following month the deposit is due. */
const DUE_DAY: Record<ReturnKind, number> = { pf: 15, esi: 15, pt: 15, tds: 7 };

/** Runs whose slips are final enough to file on. */
const FINAL_RUNS = [PayrollStatus.APPROVED, PayrollStatus.POSTED, PayrollStatus.PAID];

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v: unknown) => Number(v) || 0;
const actor = () => TenantContext.current()?.username ?? 'system';

@Injectable()
export class PayrollStatutoryFilingService {
  constructor(
    @InjectRepository(PayrollStatutoryFiling)
    private readonly repo: Repository<PayrollStatutoryFiling>,
  ) {}

  async findAll(filters?: {
    companyId?: string;
    category?: string;
    status?: string;
    search?: string;
  }): Promise<PayrollStatutoryFiling[]> {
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

  /**
   * Aggregate statutory filings into a report grouped by category, backing the
   * HR Compliance > Reports > Statutory Reports section. Reads real filing rows;
   * returns empty groups when no data exists (honest empty state).
   */
  async summary(companyId?: string): Promise<{
    companyId: string;
    totalFilings: number;
    totalAmount: number;
    byCategory: Array<{
      category: string;
      count: number;
      totalAmount: number;
      pending: number;
      filed: number;
      paid: number;
    }>;
    generatedAt: string;
  }> {
    const cid = companyOr(companyId, 'company-1');
    const rows = await this.repo.find({ where: { companyId: cid } });

    const groups = new Map<
      string,
      { count: number; totalAmount: number; pending: number; filed: number; paid: number }
    >();
    let totalAmount = 0;

    for (const row of rows) {
      const key = row.category || 'uncategorized';
      const amount = Number(row.amount) || 0;
      totalAmount += amount;
      const g =
        groups.get(key) || { count: 0, totalAmount: 0, pending: 0, filed: 0, paid: 0 };
      g.count += 1;
      g.totalAmount += amount;
      if (row.status === 'filed') g.filed += 1;
      else if (row.status === 'paid') g.paid += 1;
      else g.pending += 1;
      groups.set(key, g);
    }

    return {
      companyId: cid,
      totalFilings: rows.length,
      totalAmount,
      byCategory: Array.from(groups.entries()).map(([category, g]) => ({
        category,
        ...g,
      })),
      generatedAt: new Date().toISOString(),
    };
  }

  async findOne(id: string): Promise<PayrollStatutoryFiling> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Statutory filing ${id} not found`);
    return entity;
  }

  async create(
    data: Partial<PayrollStatutoryFiling> & { companyId?: string },
  ): Promise<PayrollStatutoryFiling> {
    const entity = this.repo.create({
      ...data,
      companyId: companyOr(data.companyId, 'company-1'),
    });
    return this.repo.save(entity);
  }

  async update(
    id: string,
    data: Partial<PayrollStatutoryFiling>,
  ): Promise<PayrollStatutoryFiling> {
    const entity = await this.findOne(id);
    Object.assign(entity, data);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status === 'filed') {
      throw new BadRequestException('A filed return cannot be deleted');
    }
    await this.repo.remove(entity);
  }

  /**
   * Prepare the monthly PF / ESI / PT return or TDS challan from the slips of
   * the month's approved (or later) payroll runs. Re-generating replaces a
   * return that has not been filed yet.
   */
  async generateReturn(kind: ReturnKind, month: number, year: number): Promise<PayrollStatutoryFiling> {
    if (!RETURN_CATEGORY[kind]) throw new BadRequestException(`Unknown return ${kind}`);
    if (!(month >= 1 && month <= 12) || !(year > 2000)) throw new BadRequestException('Give a valid month and year');
    const period = `${year}-${String(month).padStart(2, '0')}`;
    const category = RETURN_CATEGORY[kind];
    const manager = this.repo.manager;
    const runs = await manager.find(Payroll, { where: { month, year, status: In(FINAL_RUNS) } });
    if (!runs.length) {
      throw new BadRequestException(`No approved payroll for ${period}; approve the run first`);
    }
    const slips = await manager.find(SalarySlip, { where: { payrollId: In(runs.map((r) => r.id)) } });
    const lines = slips
      .map((s) => {
        const basic = num((s.earnings ?? []).find((e) => /basic/i.test(e.component))?.amount);
        switch (kind) {
          case 'pf':
            return {
              employeeCode: s.employeeCode,
              employeeName: s.employeeName,
              uan: s.pfNumber,
              wage: Math.min(basic, 15000),
              employeeShare: num(s.pfEmployeeContribution),
              employerShare: num(s.pfEmployerContribution),
            };
          case 'esi':
            return {
              employeeCode: s.employeeCode,
              employeeName: s.employeeName,
              esiNumber: s.esiNumber,
              wage: num(s.grossSalary),
              employeeShare: num(s.esiEmployeeContribution),
              employerShare: num(s.esiEmployerContribution),
            };
          case 'pt':
            return {
              employeeCode: s.employeeCode,
              employeeName: s.employeeName,
              wage: num(s.grossSalary),
              employeeShare: num(s.professionalTax),
              employerShare: 0,
            };
          case 'tds':
            return {
              employeeCode: s.employeeCode,
              employeeName: s.employeeName,
              pan: s.panNumber,
              wage: num(s.grossSalary),
              employeeShare: num(s.tds),
              employerShare: 0,
            };
        }
      })
      .filter((l) => l.employeeShare > 0 || l.employerShare > 0);
    const employeeShare = r2(lines.reduce((t, l) => t + l.employeeShare, 0));
    const employerShare = r2(lines.reduce((t, l) => t + l.employerShare, 0));
    const due = new Date(Date.UTC(year, month, DUE_DAY[kind]));

    const existing = await this.repo.findOne({ where: { category, period, employeeId: IsNull() } });
    if (existing?.status === 'filed') {
      throw new ConflictException(`The ${kind.toUpperCase()} return for ${period} is already filed`);
    }
    const row = existing ?? this.repo.create({ category, period, companyId: companyOr(undefined, 'company-1') });
    Object.assign(row, {
      employeeName: `${kind.toUpperCase()} return ${period}`,
      amount: r2(employeeShare + employerShare),
      status: 'generated',
      details: {
        kind,
        month,
        year,
        payrolls: runs.map((r) => r.payrollNumber),
        employees: lines.length,
        wages: r2(lines.reduce((t, l) => t + l.wage, 0)),
        employeeShare,
        employerShare,
        dueDate: due.toISOString().slice(0, 10),
        generatedBy: actor(),
        generatedAt: new Date().toISOString(),
        lines,
      },
    });
    return this.repo.save(row);
  }

  /** Record the deposit / filing of a generated return. */
  async fileReturn(
    id: string,
    body: { challanNumber: string; paidOn: string; acknowledgementNumber?: string },
  ): Promise<PayrollStatutoryFiling> {
    const row = await this.findOne(id);
    if (!Object.values(RETURN_CATEGORY).includes(row.category) || row.employeeId) {
      throw new BadRequestException('Only a generated return can be filed');
    }
    if (row.status !== 'generated') {
      throw new BadRequestException(`This return is ${row.status}`);
    }
    if (!body?.challanNumber?.trim()) throw new BadRequestException('Give the challan number');
    const details = (row.details ?? {}) as Record<string, any>;
    const paidOn = String(body.paidOn).slice(0, 10);
    row.status = 'filed';
    row.details = {
      ...details,
      challanNumber: body.challanNumber.trim(),
      acknowledgementNumber: body.acknowledgementNumber?.trim() || null,
      paidOn,
      late: details.dueDate ? paidOn > details.dueDate : false,
      filedBy: actor(),
      filedAt: new Date().toISOString(),
    };
    return this.repo.save(row);
  }
}
