import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Payroll, PayrollPeriod, PayrollStatus } from '../entities/payroll.entity';
import { SalarySlip, SalarySlipStatus } from '../entities/salary-slip.entity';
import { Employee, EmployeeStatus } from '../entities/employee.entity';
import { financialYearOf, PayrollTaxDeclarationService } from './payroll-tax-declaration.service';
import { Department } from '../entities/department.entity';
import { Designation } from '../entities/designation.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { LedgerPostingService } from '../../finance/posting/ledger-posting.service';
import { PostingKey } from '../../finance/posting/posting-keys';
import { TransactionType } from '../../finance/entities/general-ledger.entity';
import { ChartOfAccounts } from '../../finance/entities/chart-of-accounts.entity';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../../finance/data/default-chart-of-accounts.data';
import { PrismaService } from '../../prisma/prisma.service';
import {
  lockReservable,
  releaseReservations,
  reserve,
  settleAdvanceInstalment,
  settleBonus,
  settleLoanEmi,
  statusOf,
} from './payroll-deductions.sql';

/** Loan EMIs and advance instalments due in the payroll month, per employee. */
interface DueRecovery {
  kind: 'loan' | 'advance';
  id: string;
  reference: string;
  amount: number;
  principal: number;
  interest: number;
}

const actor = () => TenantContext.current()?.username ?? 'system';
const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Employees who are paid in a run. */
const PAYABLE_STATUSES = [
  EmployeeStatus.ACTIVE,
  EmployeeStatus.ON_PROBATION,
  EmployeeStatus.ON_LEAVE,
];

/** Ledger accounts of the standard chart a payroll posts to. */
export const PAYROLL_ACCOUNT_CODES = {
  salaryExpense: '6110', // Office Salaries
  employerContributions: '6110',
  pfPayable: '2150',
  esiPayable: '2160',
  salaryPayable: '2210',
  ptPayable: '2140', // Professional Tax Payable (2170 is Labour Welfare Fund)
  employeeAdvances: '1330', // loans and salary advances to employees
  interestIncome: '7010', // interest on employee loans
} as const;

/** Statutory rates (India) used when computing a slip. */
export const STATUTORY = {
  pfRate: 0.12,
  pfWageCeiling: 15000,
  esiEmployeeRate: 0.0075,
  esiEmployerRate: 0.0325,
  esiWageCeiling: 21000,
  ptThreshold: 15000,
  ptAmount: 200,
  standardDeduction: 75000,
};

export interface SlipFigures {
  basic: number;
  allowances: number;
  gross: number;
  pfEmployee: number;
  pfEmployer: number;
  esiEmployee: number;
  esiEmployer: number;
  professionalTax: number;
  tds: number;
  totalDeductions: number;
  net: number;
}

/** Annual income tax under the new regime slabs (with 87A rebate up to 12 lakh). */
export function annualIncomeTax(taxable: number): number {
  if (taxable <= 1200000) return 0;
  const slabs: Array<[number, number]> = [
    [400000, 0],
    [800000, 0.05],
    [1200000, 0.1],
    [1600000, 0.15],
    [2000000, 0.2],
    [2400000, 0.25],
    [Infinity, 0.3],
  ];
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of slabs) {
    if (taxable > lower) tax += (Math.min(taxable, upper) - lower) * rate;
    lower = upper;
  }
  return tax * 1.04; // health and education cess
}

/** Annual income tax under the old regime (87A rebate up to 5 lakh), with cess. */
export function annualIncomeTaxOld(taxable: number): number {
  if (taxable <= 500000) return 0;
  const slabs: Array<[number, number]> = [
    [250000, 0],
    [500000, 0.05],
    [1000000, 0.2],
    [Infinity, 0.3],
  ];
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of slabs) {
    if (taxable > lower) tax += (Math.min(taxable, upper) - lower) * rate;
    lower = upper;
  }
  return tax * 1.04;
}

/** Old regime standard deduction for salaried employees. */
export const OLD_REGIME_STANDARD_DEDUCTION = 50000;

/**
 * Monthly slip figures for a gross salary and basic. A bonus paid with the
 * month is added to gross, carries no PF / ESI, and its whole income tax is
 * deducted in the month it is paid.
 */
export function computeSlip(
  grossSalary: number,
  basicSalary: number,
  paidRatio = 1,
  bonus = 0,
  /** Approved old-regime declaration: verified deductions (80C, 80D, HRA ...). */
  oldRegime?: { deductions: number },
): SlipFigures {
  const gross = round2(grossSalary * paidRatio + bonus);
  const basic = round2(Math.min(basicSalary || gross * 0.5, grossSalary) * paidRatio);
  const pfWage = Math.min(basic, STATUTORY.pfWageCeiling);
  const pfEmployee = round2(pfWage * STATUTORY.pfRate);
  const pfEmployer = pfEmployee;
  const esiApplies = grossSalary > 0 && grossSalary <= STATUTORY.esiWageCeiling;
  const esiWage = gross - bonus;
  const esiEmployee = esiApplies ? Math.ceil(esiWage * STATUTORY.esiEmployeeRate) : 0;
  const esiEmployer = esiApplies ? Math.ceil(esiWage * STATUTORY.esiEmployerRate) : 0;
  const professionalTax = grossSalary > STATUTORY.ptThreshold ? STATUTORY.ptAmount : 0;
  const taxFn = oldRegime ? annualIncomeTaxOld : annualIncomeTax;
  const taxable = oldRegime
    ? Math.max(
        0,
        grossSalary * 12 - OLD_REGIME_STANDARD_DEDUCTION - Math.max(0, oldRegime.deductions),
      )
    : Math.max(0, grossSalary * 12 - STATUTORY.standardDeduction);
  const tds = round2(
    (taxFn(taxable) / 12) * paidRatio + (bonus > 0 ? taxFn(taxable + bonus) - taxFn(taxable) : 0),
  );
  const totalDeductions = round2(pfEmployee + esiEmployee + professionalTax + tds);
  return {
    basic,
    allowances: round2(gross - bonus - basic),
    gross,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    professionalTax,
    tds,
    totalDeductions,
    net: round2(gross - totalDeductions),
  };
}

/**
 * Payroll runs: Draft -> Processed (slips computed) -> Verified -> Approved
 * (by someone other than who raised or processed it) -> Posted (salary
 * journal in finance) -> Paid (payment journal, slips paid). A processed or
 * verified run can be sent back to draft, which discards its slips.
 */
@Injectable()
export class PayrollService {
  constructor(
    @InjectRepository(Payroll)
    private readonly repository: Repository<Payroll>,
    @InjectRepository(SalarySlip)
    private readonly salarySlipRepository: Repository<SalarySlip>,
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    private readonly dataSource: DataSource,
    @Optional() private readonly ledger?: LedgerPostingService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  /** Read the run under a row lock, so status checks and transitions serialize. */
  private async lockPayroll(manager: EntityManager, id: string): Promise<Payroll> {
    const payroll = await manager.findOne(Payroll, {
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!payroll) throw new NotFoundException(`Payroll with ID ${id} not found`);
    return payroll;
  }

  /**
   * EMIs and advance instalments due by the end of the period and not yet
   * recovered or reserved by another run's slip, keyed by employee id. An
   * instalment skipped in an earlier month (net pay too low, employee not in
   * that run) stays pending and is picked up by the next run.
   */
  private async dueRecoveries(end: Date): Promise<Map<string, DueRecovery[]>> {
    const out = new Map<string, DueRecovery[]>();
    if (!this.prisma) return out;
    const add = (employeeId: string, r: DueRecovery) =>
      out.set(employeeId, [...(out.get(employeeId) ?? []), r]);
    const emis = await this.prisma.loanRepayment.findMany({
      where: {
        status: 'Pending',
        payslipId: null,
        dueDate: { lte: end },
        loan: { status: { in: ['Disbursed', 'Active'] } },
      },
      include: { loan: true },
      orderBy: { dueDate: 'asc' },
    });
    for (const e of emis) {
      add(e.loan.employeeId, {
        kind: 'loan',
        id: e.id,
        reference: `${e.loan.loanNumber} EMI ${e.emiNumber}`,
        amount: round2(e.emiAmount),
        principal: round2(e.principalAmount),
        interest: round2(e.emiAmount - e.principalAmount),
      });
    }
    const instalments = await this.prisma.advanceRecovery.findMany({
      where: {
        status: 'Pending',
        payslipId: null,
        dueDate: { lte: end },
        advance: { status: { in: ['Disbursed', 'Repaying'] } },
      },
      include: { advance: true },
      orderBy: { dueDate: 'asc' },
    });
    for (const r of instalments) {
      add(r.advance.employeeId, {
        kind: 'advance',
        id: r.id,
        reference: `${r.advance.advanceNumber} instalment ${r.installmentNumber}`,
        amount: round2(r.amount),
        principal: round2(r.amount),
        interest: 0,
      });
    }
    return out;
  }

  /** Approved bonuses not yet on a payslip, keyed by employee id. */
  private async approvedBonuses(): Promise<
    Map<string, Array<{ id: string; amount: number; reference: string }>>
  > {
    const out = new Map<string, Array<{ id: string; amount: number; reference: string }>>();
    if (!this.prisma) return out;
    const rows = await this.prisma.bonusCalculation.findMany({
      where: { status: 'Approved', payslipId: null },
      include: { bonusType: true },
    });
    for (const b of rows) {
      out.set(b.employeeId, [
        ...(out.get(b.employeeId) ?? []),
        {
          id: b.id,
          amount: round2(b.finalAmount),
          reference: `${b.bonusType.name} ${b.financialYear}${b.period ? ` ${b.period}` : ''}`,
        },
      ]);
    }
    return out;
  }

  async create(createDto: any): Promise<any> {
    const month = Number(createDto.month);
    const year = Number(createDto.year);
    if (!(month >= 1 && month <= 12)) throw new BadRequestException('Month must be 1 to 12');
    const period = createDto.period ?? PayrollPeriod.MONTHLY;
    const query = this.repository
      .createQueryBuilder('p')
      .where('p.period = :period', { period })
      .andWhere('p.status <> :cancelled', { cancelled: PayrollStatus.CANCELLED });
    if (period === PayrollPeriod.MONTHLY) {
      query.andWhere('p.month = :month AND p.year = :year', { month, year });
    } else {
      // Weekly, biweekly and semi-monthly runs repeat within a month: only a
      // run whose pay period overlaps this one is a duplicate.
      const start = String(createDto.startDate ?? '').slice(0, 10);
      const end = String(createDto.endDate ?? '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || start > end) {
        throw new BadRequestException('Give the start and end dates of the pay period');
      }
      query.andWhere('p.startDate <= :end AND p.endDate >= :start', { start, end });
    }
    const clash = await query.getOne();
    if (clash) {
      throw new ConflictException(
        period === PayrollPeriod.MONTHLY
          ? `A payroll for ${month}/${year} already exists (${clash.payrollNumber})`
          : `A ${period.toLowerCase()} payroll covering these dates already exists (${clash.payrollNumber})`,
      );
    }
    const payrollNumber = await this.generatePayrollNumber();
    const entity = this.repository.create({
      ...createDto,
      month,
      year,
      payrollNumber,
      status: PayrollStatus.DRAFT,
      createdBy: actor(),
    });
    return await this.repository.save(entity);
  }

  async findAll(filters?: any): Promise<any[]> {
    const query = this.repository.createQueryBuilder('entity');
    if (filters?.month) query.andWhere('entity.month = :month', { month: filters.month });
    if (filters?.year) query.andWhere('entity.year = :year', { year: filters.year });
    if (filters?.status) {
      query.andWhere('entity.status IN (:...status)', {
        status: String(filters.status).split(','),
      });
    }
    query.orderBy('entity.year', 'DESC').addOrderBy('entity.month', 'DESC');
    return await query.getMany();
  }

  async findOne(id: string): Promise<any> {
    const entity = await this.repository.findOne({ where: { id } });
    if (!entity) {
      throw new NotFoundException(`Payroll with ID ${id} not found`);
    }
    return entity;
  }

  async slips(id: string): Promise<SalarySlip[]> {
    await this.findOne(id);
    return this.salarySlipRepository.find({
      where: { payrollId: id },
      order: { employeeName: 'ASC' },
    });
  }

  async update(id: string, updateDto: any): Promise<any> {
    const entity = await this.findOne(id);
    if (entity.status !== PayrollStatus.DRAFT) {
      throw new BadRequestException('Only a draft payroll can be edited');
    }
    const { status, payrollNumber, approvedBy, postedBy, paidBy, ...rest } = updateDto ?? {};
    Object.assign(entity, rest, { updatedBy: actor() });
    return await this.repository.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== PayrollStatus.DRAFT) {
      throw new BadRequestException('Only draft payrolls can be deleted');
    }
    await this.repository.remove(entity);
  }

  /** Compute a slip for every payable employee in scope. */
  async processPayroll(id: string): Promise<any> {
    const draft = await this.findOne(id);
    if (draft.status !== PayrollStatus.DRAFT) {
      throw new BadRequestException('Only draft payrolls can be processed');
    }

    const end = new Date(`${String(draft.endDate).slice(0, 10)}T23:59:59.999Z`);
    const candidateRecoveries = await this.dueRecoveries(end);
    const candidateBonuses = await this.approvedBonuses();

    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (payroll.status !== PayrollStatus.DRAFT) {
        throw new BadRequestException('Only draft payrolls can be processed');
      }
      // Lock the instalments and bonuses this run would take; any that another run
      // reserved meanwhile drop out, and a concurrent run waits for this one.
      const all = <T extends { id: string }>(m: Map<string, T[]>) => [...m.values()].flat();
      const recoveryRows = all(candidateRecoveries);
      const [freeLoans, freeAdvances, freeBonuses] = await Promise.all([
        lockReservable(
          manager,
          'loan',
          recoveryRows.filter((r) => r.kind === 'loan').map((r) => r.id),
        ),
        lockReservable(
          manager,
          'advance',
          recoveryRows.filter((r) => r.kind === 'advance').map((r) => r.id),
        ),
        lockReservable(
          manager,
          'bonus',
          all(candidateBonuses).map((b) => b.id),
        ),
      ]);
      const recoveries = new Map(
        [...candidateRecoveries].map(([k, v]) => [
          k,
          v.filter((r) => (r.kind === 'loan' ? freeLoans : freeAdvances).has(r.id)),
        ]),
      );
      const bonuses = new Map(
        [...candidateBonuses].map(([k, v]) => [k, v.filter((b) => freeBonuses.has(b.id))]),
      );

      const where: any = { status: In(PAYABLE_STATUSES) };
      let employees = await manager.find(Employee, { where });
      const depts = (payroll.includedDepartments ?? []).filter(Boolean);
      if (depts.length) employees = employees.filter((e) => depts.includes(String(e.departmentId)));
      const excluded = new Set((payroll.excludedEmployees ?? []).filter(Boolean));
      employees = employees.filter((e) => !excluded.has(e.id) && !excluded.has(e.employeeCode));
      const unpaid = employees.filter((e) => !(Number(e.grossSalary) > 0));
      employees = employees.filter((e) => Number(e.grossSalary) > 0);
      if (!employees.length) {
        throw new BadRequestException(
          'No employee in scope has a salary set; set gross salary on the employee records first',
        );
      }

      const deptNames = new Map(
        (await manager.find(Department)).map((d) => [d.id, d.name] as [string, string]),
      );
      const desigNames = new Map(
        (await manager.find(Designation)).map(
          (d: any) => [d.id, d.title ?? d.name] as [string, string],
        ),
      );

      // Approved old-regime investment declarations for the payroll's financial year.
      const declarations = await PayrollTaxDeclarationService.approvedDeductions(
        manager,
        financialYearOf(Number(payroll.year), Number(payroll.month)),
      );
      const totals = {
        gross: 0,
        deductions: 0,
        net: 0,
        employer: 0,
        pf: 0,
        esi: 0,
        pt: 0,
        tds: 0,
        basic: 0,
        recovered: 0,
      };
      for (const e of employees) {
        const due = bonuses.get(e.id) ?? [];
        const bonusTotal = round2(due.reduce((t, b) => t + b.amount, 0));
        const declared = declarations.get(e.id);
        const f = computeSlip(
          Number(e.grossSalary),
          Number(e.basicSalary ?? 0),
          1,
          bonusTotal,
          declared !== undefined ? { deductions: declared } : undefined,
        );
        // Recover what is due, as long as the net pay stays positive; the rest waits.
        const taken: DueRecovery[] = [];
        let net = f.net;
        for (const r of recoveries.get(e.id) ?? []) {
          if (r.amount <= net) {
            taken.push(r);
            net = round2(net - r.amount);
          }
        }
        const loanTotal = round2(
          taken.filter((r) => r.kind === 'loan').reduce((t, r) => t + r.amount, 0),
        );
        const advanceTotal = round2(
          taken.filter((r) => r.kind === 'advance').reduce((t, r) => t + r.amount, 0),
        );
        const slip = manager.create(SalarySlip, {
          slipNumber: await this.generateSlipNumber(manager),
          payrollId: payroll.id,
          employeeId: e.id,
          employeeCode: e.employeeCode,
          employeeName: e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim(),
          designation: desigNames.get(String(e.designationId)) ?? '',
          department: deptNames.get(String(e.departmentId)) ?? '',
          joiningDate: e.joiningDate ?? undefined,
          bankAccount: e.accountNumber ?? null,
          panNumber: e.panNumber ?? null,
          pfNumber: e.uanNumber || e.pfNumber || null,
          esiNumber: e.esiNumber ?? null,
          month: payroll.month,
          year: payroll.year,
          paymentDate: payroll.paymentDate,
          workingDays: 30,
          presentDays: 30,
          absentDays: 0,
          leaveDays: 0,
          paidDays: 30,
          lopDays: 0,
          overtimeHours: 0,
          earnings: [
            { component: 'Basic Salary', amount: f.basic, isTaxable: true },
            { component: 'Allowances', amount: f.allowances, isTaxable: true },
            ...(bonusTotal ? [{ component: 'Bonus', amount: bonusTotal, isTaxable: true }] : []),
          ],
          bonus: bonusTotal,
          grossSalary: f.gross,
          deductions: [
            { component: 'Provident Fund', amount: f.pfEmployee },
            { component: 'ESI', amount: f.esiEmployee },
            { component: 'Professional Tax', amount: f.professionalTax },
            { component: 'TDS', amount: f.tds },
            { component: 'Loan EMI', amount: loanTotal },
            { component: 'Salary advance recovery', amount: advanceTotal },
          ].filter((d) => d.amount > 0),
          totalDeductions: round2(f.totalDeductions + loanTotal + advanceTotal),
          netSalary: net,
          loan: loanTotal,
          advance: advanceTotal,
          metadata: taken.length || due.length ? { recoveries: taken, bonuses: due } : null,
          pfEmployeeContribution: f.pfEmployee,
          pfEmployerContribution: f.pfEmployer,
          esiEmployeeContribution: f.esiEmployee,
          esiEmployerContribution: f.esiEmployer,
          professionalTax: f.professionalTax,
          tds: f.tds,
          paymentMode: e.paymentMode || 'Bank Transfer',
          status: SalarySlipStatus.GENERATED,
          createdBy: actor(),
        } as Partial<SalarySlip>);
        await manager.save(SalarySlip, slip);
        // Reserve what the slip pays or withholds, with the slip itself.
        for (const [table, rowId] of [
          ...taken.map((r) => [r.kind, r.id] as const),
          ...due.map((b) => ['bonus', b.id] as const),
        ]) {
          if (!(await reserve(manager, table, rowId, slip.id))) {
            throw new ConflictException(
              'Another payroll run took a loan, advance or bonus of this run; process it again',
            );
          }
        }
        totals.gross += f.gross;
        totals.basic += f.basic;
        totals.deductions += f.totalDeductions + loanTotal + advanceTotal;
        totals.net += net;
        totals.recovered += loanTotal + advanceTotal;
        totals.employer += f.pfEmployer + f.esiEmployer;
        totals.pf += f.pfEmployee;
        totals.esi += f.esiEmployee;
        totals.pt += f.professionalTax;
        totals.tds += f.tds;
      }

      payroll.totalEmployees = employees.length + unpaid.length;
      payroll.processedEmployees = employees.length;
      payroll.totalGrossSalary = round2(totals.gross);
      payroll.totalDeductions = round2(totals.deductions);
      payroll.totalNetSalary = round2(totals.net);
      payroll.totalEmployerContributions = round2(totals.employer);
      payroll.totalCTC = round2(totals.gross + totals.employer);
      payroll.summary = {
        ...(payroll.summary ?? {}),
        basic: round2(totals.basic),
        pf: round2(totals.pf),
        esi: round2(totals.esi),
        professionalTax: round2(totals.pt),
        tds: round2(totals.tds),
        loansAndAdvances: round2(totals.recovered),
        skippedWithoutSalary: unpaid.map((e) => e.employeeCode),
      } as any;
      payroll.status = PayrollStatus.PROCESSED;
      payroll.processedAt = new Date();
      payroll.processedBy = actor();
      return await manager.save(Payroll, payroll);
    });
  }

  async verify(id: string, remarks?: string): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (payroll.status !== PayrollStatus.PROCESSED) {
        throw new BadRequestException('Only a processed payroll can be verified');
      }
      payroll.status = PayrollStatus.VERIFIED;
      payroll.verifiedBy = actor();
      payroll.verifiedAt = new Date();
      if (remarks) payroll.remarks = remarks;
      return manager.save(Payroll, payroll);
    });
  }

  /** Back to draft with a reason; the computed slips are discarded. */
  async sendBack(id: string, reason: string): Promise<any> {
    if (!reason?.trim()) throw new BadRequestException('Give a reason');
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (![PayrollStatus.PROCESSED, PayrollStatus.VERIFIED].includes(payroll.status)) {
        throw new BadRequestException('Only a processed or verified payroll can be sent back');
      }
      const slips = await manager.find(SalarySlip, {
        where: { payrollId: payroll.id },
        select: ['id'],
      });
      await releaseReservations(
        manager,
        slips.map((s) => s.id),
      );
      await manager.delete(SalarySlip, { payrollId: payroll.id });
      Object.assign(payroll, {
        status: PayrollStatus.DRAFT,
        remarks: `Sent back by ${actor()}: ${reason.trim()}`,
        processedEmployees: 0,
        totalGrossSalary: 0,
        totalDeductions: 0,
        totalNetSalary: 0,
        totalEmployerContributions: 0,
        totalCTC: 0,
        processedAt: null,
        processedBy: null,
        verifiedAt: null,
        verifiedBy: null,
      });
      return manager.save(Payroll, payroll);
    });
  }

  async approvePayroll(id: string): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (payroll.status !== PayrollStatus.VERIFIED) {
        throw new BadRequestException('Only a verified payroll can be approved');
      }
      assertNotOwnRecord({ createdBy: payroll.processedBy });
      payroll.status = PayrollStatus.APPROVED;
      payroll.approvedBy = actor();
      payroll.approvedAt = new Date();
      return manager.save(Payroll, payroll);
    });
  }

  /**
   * Cancel a run that is not posted. The status is checked under the row
   * lock that posting also takes, so a run cannot be both cancelled and posted.
   */
  async cancel(id: string, reason: string): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (
        [PayrollStatus.POSTED, PayrollStatus.PAID, PayrollStatus.CANCELLED].includes(payroll.status)
      ) {
        throw new BadRequestException(
          `A ${payroll.status.toLowerCase()} payroll cannot be cancelled`,
        );
      }
      const slips = await manager.find(SalarySlip, {
        where: { payrollId: payroll.id },
        select: ['id'],
      });
      await releaseReservations(
        manager,
        slips.map((s) => s.id),
      );
      await manager.update(
        SalarySlip,
        { payrollId: payroll.id },
        { status: SalarySlipStatus.CANCELLED },
      );
      payroll.status = PayrollStatus.CANCELLED;
      payroll.remarks = `Cancelled by ${actor()}${reason ? `: ${reason}` : ''}`;
      return manager.save(Payroll, payroll);
    });
  }

  /**
   * Accrue the payroll in the ledger: Dr salary expense (gross + employer
   * contributions), Cr PF / ESI / PT / TDS payable and net salary payable.
   * The net pay posted is kept on the run; the payment must match it.
   */
  async postToGL(id: string): Promise<any> {
    if (!this.ledger) throw new BadRequestException('Finance posting is not available');
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (payroll.status !== PayrollStatus.APPROVED) {
        throw new BadRequestException('Only approved payrolls can be posted');
      }
      const slips = await manager.find(SalarySlip, { where: { payrollId: payroll.id } });
      const sum = (f: (s: SalarySlip) => number) =>
        round2(slips.reduce((t, s) => t + (Number(f(s)) || 0), 0));
      const gross = sum((s) => s.grossSalary);
      const pf = sum((s) => Number(s.pfEmployeeContribution) + Number(s.pfEmployerContribution));
      const esi = sum((s) => Number(s.esiEmployeeContribution) + Number(s.esiEmployerContribution));
      const employer = sum(
        (s) => Number(s.pfEmployerContribution) + Number(s.esiEmployerContribution),
      );
      const pt = sum((s) => s.professionalTax);
      const tds = sum((s) => s.tds);
      const net = sum((s) => s.netSalary);
      const taken = slips.flatMap((s) => ((s.metadata as any)?.recoveries ?? []) as DueRecovery[]);
      const recoveredPrincipal = round2(taken.reduce((t, r) => t + r.principal, 0));
      const recoveredInterest = round2(taken.reduce((t, r) => t + r.interest, 0));
      const other = round2(
        gross + employer - pf - esi - pt - tds - net - recoveredPrincipal - recoveredInterest,
      );
      const acct = (code: string) => this.account(manager, code);
      const ref = payroll.payrollNumber;
      const journal = await this.ledger!.post(manager, {
        sourceType: 'Payroll',
        sourceId: payroll.id,
        reference: ref,
        date: new Date(payroll.endDate),
        description: `Payroll ${ref} for ${payroll.month}/${payroll.year}`,
        transactionType: TransactionType.PAYROLL,
        postedBy: actor(),
        lines: [
          {
            accountId: await acct(PAYROLL_ACCOUNT_CODES.salaryExpense),
            debit: gross,
            description: 'Gross salaries',
          },
          {
            accountId: await acct(PAYROLL_ACCOUNT_CODES.employerContributions),
            debit: employer,
            description: 'Employer PF and ESI',
          },
          {
            accountId: await acct(PAYROLL_ACCOUNT_CODES.pfPayable),
            credit: pf,
            description: 'Provident fund payable',
          },
          {
            accountId: await acct(PAYROLL_ACCOUNT_CODES.esiPayable),
            credit: esi,
            description: 'ESI payable',
          },
          {
            accountId: await acct(PAYROLL_ACCOUNT_CODES.ptPayable),
            credit: pt,
            description: 'Professional tax payable',
          },
          { key: PostingKey.TDS_PAYABLE, credit: tds, description: 'TDS on salaries payable' },
          ...(recoveredPrincipal
            ? [
                {
                  accountId: await acct(PAYROLL_ACCOUNT_CODES.employeeAdvances),
                  credit: recoveredPrincipal,
                  description: 'Loans and advances recovered',
                },
              ]
            : []),
          ...(recoveredInterest
            ? [
                {
                  accountId: await acct(PAYROLL_ACCOUNT_CODES.interestIncome),
                  credit: recoveredInterest,
                  description: 'Interest on employee loans',
                },
              ]
            : []),
          {
            accountId: await acct(PAYROLL_ACCOUNT_CODES.salaryPayable),
            credit: round2(net + other),
            description: 'Net salaries payable',
          },
        ],
      });
      payroll.status = PayrollStatus.POSTED;
      payroll.isPosted = true;
      payroll.postedBy = actor();
      payroll.postedAt = new Date();
      payroll.journalEntryId = journal.id;
      payroll.summary = {
        ...(payroll.summary ?? {}),
        postedNetPayable: net,
        postedSlips: slips.length,
      } as any;
      return manager.save(Payroll, payroll);
    });
  }

  /**
   * Pay the net salaries: Dr salary payable, Cr bank; every slip is paid. The
   * loan EMIs, advance instalments and bonuses on the slips are settled in
   * the same transaction, so the withholding and the lending records cannot
   * disagree.
   */
  async markAsPaid(id: string, paymentRef: string, bankTransactionId?: string): Promise<any> {
    if (!paymentRef?.trim()) throw new BadRequestException('Give the payment reference');
    if (!this.ledger) throw new BadRequestException('Finance posting is not available');
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (payroll.status !== PayrollStatus.POSTED) {
        throw new BadRequestException('Only posted payrolls can be marked as paid');
      }
      const slips = await manager.find(SalarySlip, { where: { payrollId: payroll.id } });
      const net = round2(slips.reduce((t, s) => t + Number(s.netSalary || 0), 0));
      const posted = (payroll.summary as any)?.postedNetPayable;
      if (
        posted !== undefined &&
        (round2(posted) !== net || (payroll.summary as any)?.postedSlips !== slips.length)
      ) {
        throw new BadRequestException(
          `The slips no longer match the posted payroll (net ${net} against ${round2(posted)} posted); they cannot be paid`,
        );
      }
      const journal = await this.ledger!.post(manager, {
        sourceType: 'PayrollPayment',
        sourceId: payroll.id,
        reference: paymentRef.trim(),
        date: new Date(payroll.paymentDate),
        description: `Salary payment for ${payroll.payrollNumber}`,
        transactionType: TransactionType.PAYMENT,
        postedBy: actor(),
        lines: [
          {
            accountId: await this.account(manager, PAYROLL_ACCOUNT_CODES.salaryPayable),
            debit: net,
            description: 'Net salaries paid',
          },
          { key: PostingKey.BANK, credit: net, description: 'Salary transfer' },
        ],
      });
      const now = new Date();
      await manager.update(
        SalarySlip,
        { payrollId: payroll.id },
        {
          status: SalarySlipStatus.PAID,
          isPaid: true,
          paidAt: now,
          paymentReferenceNumber: paymentRef.trim(),
        },
      );
      const unsettled = await this.settleDeductions(manager, slips);
      payroll.status = PayrollStatus.PAID;
      payroll.isPaid = true;
      payroll.paidBy = actor();
      payroll.paidAt = now;
      payroll.paymentReferenceNumber = paymentRef.trim();
      payroll.bankTransactionId = bankTransactionId || journal.journalNumber;
      payroll.metadata = {
        ...(payroll.metadata ?? {}),
        recoveryErrors: unsettled.length ? unsettled : undefined,
      };
      return manager.save(Payroll, payroll);
    });
  }

  /**
   * Settle again the loan EMIs, advance instalments and bonuses of a paid run
   * (for runs paid before settlement became part of the payment, or after an
   * instalment was put right by hand). Idempotent.
   */
  async settleRecoveries(id: string): Promise<any> {
    return this.dataSource.transaction(async (manager) => {
      const payroll = await this.lockPayroll(manager, id);
      if (payroll.status !== PayrollStatus.PAID) {
        throw new BadRequestException('Only a paid payroll has recoveries to settle');
      }
      const slips = await manager.find(SalarySlip, { where: { payrollId: payroll.id } });
      const unsettled = await this.settleDeductions(manager, slips);
      payroll.metadata = {
        ...(payroll.metadata ?? {}),
        recoveryErrors: unsettled.length ? unsettled : undefined,
      };
      return manager.save(Payroll, payroll);
    });
  }

  /**
   * Mark the EMIs and instalments withheld, and the bonuses paid, by these
   * slips. Returns what could not be settled (for example an instalment
   * waived after the run was processed); already settled rows are skipped.
   */
  private async settleDeductions(manager: EntityManager, slips: SalarySlip[]): Promise<string[]> {
    const unsettled: string[] = [];
    for (const slip of slips) {
      for (const r of ((slip.metadata as any)?.recoveries ?? []) as DueRecovery[]) {
        const done =
          r.kind === 'loan'
            ? await settleLoanEmi(manager, r.id, slip.id)
            : await settleAdvanceInstalment(manager, r.id, slip.id);
        if (!done) {
          const status = await statusOf(manager, r.kind, r.id);
          if (status !== 'Deducted' && status !== 'Paid')
            unsettled.push(`${r.reference}: ${status ?? 'not found'}`);
        }
      }
      for (const b of ((slip.metadata as any)?.bonuses ?? []) as Array<{
        id: string;
        reference: string;
      }>) {
        if (!(await settleBonus(manager, b.id, slip.id))) {
          const status = await statusOf(manager, 'bonus', b.id);
          if (status !== 'Paid') unsettled.push(`${b.reference}: ${status ?? 'not found'}`);
        }
      }
    }
    return unsettled;
  }

  async generatePayAdvice(id: string): Promise<any> {
    const payroll = await this.findOne(id);
    const slips = await this.slips(id);
    return {
      payrollNumber: payroll.payrollNumber,
      month: payroll.month,
      year: payroll.year,
      paymentDate: payroll.paymentDate,
      totalEmployees: slips.length,
      totalAmount: round2(slips.reduce((t, s) => t + Number(s.netSalary || 0), 0)),
      lines: slips.map((s) => ({
        employeeCode: s.employeeCode,
        employeeName: s.employeeName,
        bankAccount: s.bankAccount,
        paymentMode: s.paymentMode,
        amount: Number(s.netSalary),
      })),
    };
  }

  /** Ledger account by code in the caller's company; added from the standard chart if missing. */
  private async account(manager: EntityManager, code: string): Promise<string> {
    const existing = await manager.findOne(ChartOfAccounts, { where: { accountCode: code } });
    if (existing) {
      if (!existing.allowPosting || !existing.isActive) {
        throw new BadRequestException(
          `Account ${code} (${existing.accountName}) does not allow posting`,
        );
      }
      return existing.id;
    }
    const template = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.accountCode === code);
    if (!template) throw new BadRequestException(`No account ${code} in the chart of accounts`);
    const parent = template.parentAccountCode
      ? await manager.findOne(ChartOfAccounts, {
          where: { accountCode: template.parentAccountCode },
        })
      : null;
    const created = await manager.save(
      manager.create(ChartOfAccounts, {
        accountCode: template.accountCode,
        accountName: template.accountName,
        accountType: template.accountType,
        accountSubType: template.accountSubType,
        normalBalance: template.normalBalance,
        description: template.description,
        parentAccountId: parent?.id,
        level: template.level,
        allowPosting: true,
        isSystemAccount: template.isSystemAccount,
        isActive: true,
        openingBalance: 0,
        currentBalance: 0,
      } as Partial<ChartOfAccounts>),
    );
    return created.id;
  }

  private async generatePayrollNumber(): Promise<string> {
    const year = new Date().getFullYear();
    return nextDocumentNumber(this.repository, 'payrollNumber', {
      format: (next) => `PAY-${year}-${String(next).padStart(6, '0')}`,
    });
  }

  private async generateSlipNumber(manager: EntityManager): Promise<string> {
    const year = new Date().getFullYear();
    return nextDocumentNumber(manager.getRepository(SalarySlip), 'slipNumber', {
      format: (next) => `SLIP-${year}-${String(next).padStart(6, '0')}`,
    });
  }
}
