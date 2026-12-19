import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { ExpenseClaim } from '../entities/expense-claim.entity';
import { actor, stripWorkflow, today, transition } from '../expenses/approval-flow';

/**
 * Expense claims (kind expense, travel or reimbursement):
 *   draft -> pending (submitted) -> approved by someone other than the
 *   claimant -> paid; pending -> rejected with a reason -> edited and
 *   submitted again. Only drafts and rejected claims can be edited; only
 *   drafts deleted.
 */
@Injectable()
export class ExpenseClaimService {
  constructor(
    @InjectRepository(ExpenseClaim)
    private readonly repo: Repository<ExpenseClaim>,
  ) {}

  async findAll(
    companyId: string,
    filters?: { kind?: string; status?: string; projectId?: string },
  ): Promise<ExpenseClaim[]> {
    const where: Record<string, any> = { companyId };
    if (filters?.kind) where.kind = filters.kind;
    if (filters?.status) where.status = filters.status;
    if (filters?.projectId) where.projectId = filters.projectId;
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<ExpenseClaim> {
    const entity = await this.repo.findOne({ where: { id } });
    if (!entity) throw new NotFoundException(`Expense claim ${id} not found`);
    return entity;
  }

  private check(c: Partial<ExpenseClaim>) {
    if (!(Number(c.amount) > 0)) throw new BadRequestException('The claim amount must be more than zero');
    if (!c.employeeName?.trim()) throw new BadRequestException('Name the employee the claim is for');
  }

  /** New claim: saved as a draft, or submitted straight away when status is pending. */
  async create(data: Partial<ExpenseClaim> & { companyId: string }): Promise<ExpenseClaim> {
    const submit = data.status !== 'draft';
    const body = stripWorkflow(data);
    this.check(body);
    const kind = body.kind || 'expense';
    const claimNumber =
      body.claimNumber ||
      (await nextDocumentNumber(this.repo, 'claimNumber', {
        prefix: `${kind === 'travel' ? 'TEC' : 'EXP'}-${new Date().getFullYear()}-`,
        width: 5,
      }));
    return this.repo.save(
      this.repo.create({
        ...body,
        kind,
        claimNumber,
        companyId: data.companyId,
        status: submit ? 'pending' : 'draft',
        submittedDate: submit ? today() : undefined,
        createdBy: actor(),
      }),
    );
  }

  async update(id: string, data: Partial<ExpenseClaim>): Promise<ExpenseClaim> {
    const entity = await this.findOne(id);
    if (!['draft', 'rejected'].includes(entity.status)) {
      throw new BadRequestException(`A ${entity.status} claim can't be edited`);
    }
    Object.assign(entity, stripWorkflow(data));
    this.check(entity);
    return this.repo.save(entity);
  }

  async remove(id: string): Promise<void> {
    const entity = await this.findOne(id);
    if (entity.status !== 'draft') throw new BadRequestException('Only a draft claim can be deleted');
    await this.repo.remove(entity);
  }

  async submit(id: string) {
    const c = await this.findOne(id);
    this.check(c);
    return transition(this.repo, id, ['draft', 'rejected'], { status: 'pending', submittedDate: today(), rejectionReason: null as any }, 'Claim');
  }

  async approve(id: string) {
    return transition(this.repo, id, ['pending'], { status: 'approved', approver: actor(), approvedDate: today() }, 'Claim', true);
  }

  async reject(id: string, reason: string) {
    if (!reason?.trim()) throw new BadRequestException('Say why the claim is rejected');
    return transition(this.repo, id, ['pending'], { status: 'rejected', rejectionReason: reason.trim(), approver: actor() }, 'Claim', true);
  }

  async pay(id: string, input: { paymentMethod: string; paymentReference: string; paidDate?: string }) {
    if (!input.paymentReference?.trim()) throw new BadRequestException('Enter the payment reference');
    const c = await this.findOne(id);
    return transition(
      this.repo,
      id,
      ['approved'],
      {
        status: 'paid',
        paidDate: input.paidDate || today(),
        paymentMethod: input.paymentMethod,
        paymentReference: input.paymentReference.trim(),
        netPayable: c.netPayable ?? Number(c.amount) - Number(c.advanceAmount ?? 0),
      },
      'Claim',
    );
  }
}
