import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { Employee } from '../../hr/entities/employee.entity';
import { ExpenseClaim } from '../entities/expense-claim.entity';
import { nextDocumentNumber } from '../../../common/numbering';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { TenantContext } from '../../../common/tenancy/tenant-context';

/** Workflow fields only the transitions below may write. */
const CONTROL_FIELDS = [
  'status',
  'approvedBy',
  'approvedDate',
  'paidDate',
  'paidBy',
  'paymentReference',
  'rejectionReason',
  'claimNumber',
] as const;

function withoutControl(data: Partial<ExpenseClaim>): Partial<ExpenseClaim> {
  const out: Record<string, unknown> = { ...(data as Record<string, unknown>) };
  for (const f of CONTROL_FIELDS) delete out[f];
  delete out.id;
  return out as Partial<ExpenseClaim>;
}

function actor(): string {
  return TenantContext.current()?.username ?? 'system';
}

@Injectable()
export class ExpenseClaimService {
  constructor(
    @InjectRepository(ExpenseClaim)
    private expenseClaimRepository: Repository<ExpenseClaim>,
  ) {}

  async create(data: Partial<ExpenseClaim>): Promise<ExpenseClaim> {
    const employeeId = data.employeeId || TenantContext.current()?.employeeId;
    if (!employeeId) {
      throw new BadRequestException('Your sign-in is not linked to an employee record');
    }
    const employeeName = data.employeeName || (await this.employeeName(employeeId));
    const claimNumber = await this.generateClaimNumber();
    const claim = this.expenseClaimRepository.create({
      ...withoutControl(data),
      employeeId,
      employeeName,
      claimDate: data.claimDate ?? new Date(),
      description: data.description ?? '',
      claimNumber,
      status: 'draft',
    });
    return await this.expenseClaimRepository.save(claim);
  }

  /** By id or employee code: a sign-in may carry either. */
  private async employeeName(ref: string): Promise<string> {
    const employee = await this.expenseClaimRepository.manager
      .getRepository(Employee)
      .findOne({ where: isUUID(ref) ? { id: ref } : { employeeCode: ref } });
    // The built-in admin has an employee code without an employee record.
    if (!employee && ref === TenantContext.current()?.employeeId) return actor();
    if (!employee) throw new BadRequestException('Employee not found');
    return [employee.firstName, employee.lastName].filter(Boolean).join(' ');
  }

  async findAll(employeeId?: string, status?: string): Promise<ExpenseClaim[]> {
    const query: any = {};
    if (employeeId) query.employeeId = employeeId;
    if (status) query.status = status;

    return await this.expenseClaimRepository.find({
      where: query,
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<ExpenseClaim> {
    const claim = await this.expenseClaimRepository.findOne({ where: { id } });
    if (!claim) {
      throw new NotFoundException(`Expense claim ${id} not found`);
    }
    return claim;
  }

  private async inStatus(id: string, allowed: string[], action: string): Promise<ExpenseClaim> {
    const claim = await this.findOne(id);
    if (!allowed.includes(claim.status)) {
      throw new BadRequestException(
        `Cannot ${action} expense claim ${claim.claimNumber}: it is ${claim.status}`,
      );
    }
    return claim;
  }

  async update(id: string, data: Partial<ExpenseClaim>): Promise<ExpenseClaim> {
    await this.inStatus(id, ['draft', 'rejected'], 'edit');
    await this.expenseClaimRepository.update(id, withoutControl(data));
    return this.findOne(id);
  }

  async submit(id: string): Promise<ExpenseClaim> {
    const claim = await this.inStatus(id, ['draft', 'rejected'], 'submit');
    if (!(Number(claim.totalAmount) > 0)) {
      throw new BadRequestException('An expense claim needs an amount before it is submitted');
    }
    claim.status = 'pending';
    claim.rejectionReason = null as any;
    return await this.expenseClaimRepository.save(claim);
  }

  /** The approver comes from the session and may not approve their own claim. */
  async approve(id: string): Promise<ExpenseClaim> {
    const claim = await this.inStatus(id, ['pending'], 'approve');
    assertNotOwnRecord(claim as unknown as Record<string, unknown>);
    claim.status = 'approved';
    claim.approvedBy = actor();
    claim.approvedDate = new Date();
    return await this.expenseClaimRepository.save(claim);
  }

  async reject(id: string, reason: string): Promise<ExpenseClaim> {
    if (!reason || !reason.trim()) {
      throw new BadRequestException('Give a reason for rejecting the claim');
    }
    const claim = await this.inStatus(id, ['pending'], 'reject');
    assertNotOwnRecord(claim as unknown as Record<string, unknown>);
    claim.status = 'rejected';
    claim.rejectionReason = reason.trim();
    return await this.expenseClaimRepository.save(claim);
  }

  async processPayment(id: string, paymentRef: string): Promise<ExpenseClaim> {
    if (!paymentRef || !paymentRef.trim()) {
      throw new BadRequestException('A payment reference is required');
    }
    const claim = await this.inStatus(id, ['approved'], 'pay');
    claim.status = 'paid';
    claim.paidDate = new Date();
    claim.paidBy = actor();
    claim.paymentReference = paymentRef.trim();
    return await this.expenseClaimRepository.save(claim);
  }

  private async generateClaimNumber(): Promise<string> {
    return nextDocumentNumber(this.expenseClaimRepository, 'claimNumber', {
      format: (next) => {
        return `EXP-${new Date().getFullYear()}-${String(next).padStart(5, '0')}`;
      },
    });
  }
}
