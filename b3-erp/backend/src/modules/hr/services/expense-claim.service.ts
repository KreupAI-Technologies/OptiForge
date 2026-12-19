import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { nextDocumentNumber } from '../../../common/numbering/document-sequence';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { RoleStatus } from '../../it-admin/entities/role.entity';
import { UserRole, UserRoleStatus } from '../../it-admin/entities/user-role.entity';
import { ExpenseApprovalRule } from '../entities/expense-approval-rule.entity';
import { ExpenseCategory } from '../entities/expense-category.entity';
import { ExpenseClaim } from '../entities/expense-claim.entity';
import { actor, stripWorkflow, today, transition } from '../expenses/approval-flow';
import { findCategory, matchRule, orderedLevels, policyViolations } from '../expenses/expense-policy';

/**
 * Expense claims (kind expense, travel or reimbursement):
 *   draft -> pending (submitted) -> approved by someone other than the
 *   claimant -> paid; pending -> rejected with a reason -> edited and
 *   submitted again. Only drafts and rejected claims can be edited; only
 *   drafts deleted.
 *
 * Submitting checks the claim against its category's policy
 * (hr_expense_categories). When an approval rule matches the claim
 * (hr_expense_approval_rules), each level must be approved in order by a
 * holder of that level's role, and no one approves two levels.
 */
@Injectable()
export class ExpenseClaimService {
  constructor(
    @InjectRepository(ExpenseClaim)
    private readonly repo: Repository<ExpenseClaim>,
    @InjectRepository(ExpenseCategory)
    private readonly categories: Repository<ExpenseCategory>,
    @InjectRepository(ExpenseApprovalRule)
    private readonly rules: Repository<ExpenseApprovalRule>,
    private readonly dataSource: DataSource,
  ) {}

  /** Refuses a claim that breaks its category policy or its rule's justification requirement. */
  private async enforcePolicy(c: Partial<ExpenseClaim>) {
    const [categories, rules] = await Promise.all([
      this.categories.find(),
      this.rules.find({ where: { isActive: true } }),
    ]);
    const problems = policyViolations(c, findCategory(categories, c.category), today());
    const rule = matchRule(rules, c.category, Number(c.amount ?? 0));
    if (rule?.requireJustification && (c.description ?? '').trim().length < 10) {
      problems.push(`Claims under "${rule.name}" need a description that explains the expense`);
    }
    if (problems.length) throw new BadRequestException(problems.join('; '));
  }

  /** Whether the signed-in user holds this RBAC role (code or name) in the company. */
  private async holdsRole(role: string): Promise<boolean> {
    const ctx = TenantContext.current();
    if (!ctx?.userId || !ctx.companyId || !/^[0-9a-f-]{36}$/i.test(ctx.userId)) return false;
    const wanted = role.trim().toUpperCase();
    const now = new Date();
    const n = await this.dataSource
      .getRepository(UserRole)
      .createQueryBuilder('ur')
      .innerJoin('ur.role', 'r')
      .where('ur.userId = :userId', { userId: ctx.userId })
      .andWhere(`(UPPER(r.code) = :wanted OR UPPER(REPLACE(r.name, ' ', '_')) = :wanted OR UPPER(r.name) = :wanted)`, { wanted })
      .andWhere('r.status = :active', { active: RoleStatus.ACTIVE })
      .andWhere('ur.status = :urActive', { urActive: UserRoleStatus.ACTIVE })
      .andWhere('ur.revokedAt IS NULL')
      .andWhere('(ur.effectiveFrom IS NULL OR ur.effectiveFrom <= :now)', { now })
      .andWhere('(ur.effectiveUntil IS NULL OR ur.effectiveUntil > :now)', { now })
      .getCount();
    return n > 0;
  }

  /** The approval levels a claim needs (empty = one approval by anyone else). */
  async approvalPlan(c: ExpenseClaim) {
    const rules = await this.rules.find({ where: { isActive: true } });
    const rule = matchRule(rules, c.category, Number(c.amount ?? 0));
    return { rule: rule ? { id: rule.id, name: rule.name } : null, levels: orderedLevels(rule) };
  }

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
    delete (body as any).approvalLevel;
    delete (body as any).approvalTrail;
    this.check(body);
    if (submit) await this.enforcePolicy(body);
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
    await this.enforcePolicy(c);
    return transition(
      this.repo,
      id,
      ['draft', 'rejected'],
      { status: 'pending', submittedDate: today(), rejectionReason: null as any, approvalLevel: 0, approvalTrail: null },
      'Claim',
    );
  }

  /**
   * One approval. Under a matching rule this approves the next level (the
   * user must hold its role, or be a system administrator) and the claim is
   * approved after the last level; without a rule one approval completes it.
   */
  async approve(id: string) {
    const c = await this.findOne(id);
    assertNotOwnRecord(c as any);
    if (c.status !== 'pending') throw new BadRequestException(`The claim is ${c.status}; this needs it to be pending`);
    const { levels } = await this.approvalPlan(c);
    const who = actor();
    const trail = c.approvalTrail ?? [];
    const done = c.approvalLevel ?? 0;
    const level = levels[done];
    if (level) {
      if (trail.some((t) => t.by === who)) {
        throw new ForbiddenException('You already approved an earlier level of this claim; another approver must take this level');
      }
      if (!TenantContext.current()?.isSystemAdmin && !(await this.holdsRole(level.role))) {
        throw new ForbiddenException(`Level ${level.level} of this claim needs a holder of the ${level.role} role`);
      }
    }
    const nextTrail = [...trail, { level: done + 1, role: level?.role ?? null, by: who, at: new Date().toISOString() }];
    const final = !level || done + 1 >= levels.length;
    const patch: Partial<ExpenseClaim> = final
      ? { status: 'approved', approver: who, approvedDate: today(), approvalLevel: done + 1, approvalTrail: nextTrail }
      : { approvalLevel: done + 1, approvalTrail: nextTrail };
    const res = await this.repo.update({ id, status: 'pending', approvalLevel: done }, patch as any);
    if (!res.affected) throw new ConflictException('The claim changed in the meantime');
    return this.findOne(id);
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
