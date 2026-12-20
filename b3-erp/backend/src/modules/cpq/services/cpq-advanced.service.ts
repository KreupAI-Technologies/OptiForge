import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { assertNotOwnRecord } from '../../../common/approvals/segregation-of-duties';
import { ruleProblem } from './approval-matrix';

/** Strips server-owned fields from a client patch. */
function editable<T>(data: Partial<T>): Partial<T> {
  const { id: _i, companyId: _c, createdAt: _a, updatedAt: _u, createdBy: _b, ...rest } =
    data as Partial<T> & Record<string, unknown>;
  return rest as Partial<T>;
}
import {
  CPQApprovalMatrixRule,
  CPQPricingVersion,
} from '../entities/cpq-advanced.entity';

@Injectable()
export class CPQPricingVersionService {
  constructor(
    @InjectRepository(CPQPricingVersion)
    private pricingVersionRepository: Repository<CPQPricingVersion>,
  ) {}

  async create(
    companyId: string,
    data: Partial<CPQPricingVersion>,
  ): Promise<CPQPricingVersion> {
    const entity = this.pricingVersionRepository.create({
      ...editable(data),
      // A new version always starts as a draft; it goes live through activate().
      status: data.status === 'scheduled' ? 'scheduled' : 'draft',
      approvedBy: undefined,
      approvedAt: undefined,
      activatedAt: undefined,
      companyId,
      createdBy: TenantContext.current()?.username ?? undefined,
    });
    return this.pricingVersionRepository.save(entity);
  }

  /**
   * Make a version the live price book: draft / scheduled / superseded /
   * archived -> active, and the previously active version -> superseded.
   * Activating someone else's version only (segregation of duties).
   */
  async activate(companyId: string, id: string): Promise<CPQPricingVersion> {
    const version = await this.findOne(companyId, id);
    assertNotOwnRecord(version as unknown as Record<string, unknown>);
    const now = new Date();
    const actor = TenantContext.current()?.username ?? null;
    return this.pricingVersionRepository.manager.transaction(async (em) => {
      const repo = em.getRepository(CPQPricingVersion);
      const result = await repo.update(
        { id, companyId, status: In(['draft', 'scheduled', 'superseded', 'archived']) },
        { status: 'active', activatedAt: now, approvedAt: now, approvedBy: actor as string },
      );
      if (!result.affected) {
        throw new ConflictException(`Version ${version.version} is already ${version.status}`);
      }
      await repo.update(
        { companyId, status: 'active', id: Not(id) },
        { status: 'superseded' },
      );
      return repo.findOneOrFail({ where: { id, companyId } });
    });
  }

  /** Any version that is not live can be archived. */
  async archive(companyId: string, id: string): Promise<CPQPricingVersion> {
    const version = await this.findOne(companyId, id);
    const result = await this.pricingVersionRepository.update(
      { id, companyId, status: In(['draft', 'scheduled', 'superseded']) },
      { status: 'archived' },
    );
    if (!result.affected) {
      throw new ConflictException(
        version.status === 'active'
          ? 'The active version cannot be archived; activate another version first'
          : `Version ${version.version} is already ${version.status}`,
      );
    }
    return this.findOne(companyId, id);
  }

  async findAll(companyId: string): Promise<CPQPricingVersion[]> {
    return this.pricingVersionRepository.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(companyId: string, id: string): Promise<CPQPricingVersion> {
    const entity = await this.pricingVersionRepository.findOne({
      where: { id, companyId },
    });
    if (!entity) {
      throw new NotFoundException(`Pricing version with ID ${id} not found`);
    }
    return entity;
  }
}

@Injectable()
export class CPQApprovalMatrixService {
  constructor(
    @InjectRepository(CPQApprovalMatrixRule)
    private approvalMatrixRepository: Repository<CPQApprovalMatrixRule>,
  ) {}

  async create(
    companyId: string,
    data: Partial<CPQApprovalMatrixRule>,
  ): Promise<CPQApprovalMatrixRule> {
    const entity = this.approvalMatrixRepository.create({ ...editable(data), companyId });
    this.check(entity);
    return this.approvalMatrixRepository.save(entity);
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<CPQApprovalMatrixRule>,
  ): Promise<CPQApprovalMatrixRule> {
    const entity = await this.findOne(companyId, id);
    Object.assign(entity, editable(data));
    this.check(entity);
    return this.approvalMatrixRepository.save(entity);
  }

  private check(rule: CPQApprovalMatrixRule): void {
    const problem = ruleProblem(rule);
    if (problem) throw new BadRequestException(problem);
    rule.requiredApprovers = rule.requiredApprovers.map((a) => ({ role: a.role.trim(), count: Number(a.count) }));
  }

  async remove(companyId: string, id: string): Promise<void> {
    const entity = await this.findOne(companyId, id);
    await this.approvalMatrixRepository.remove(entity);
  }

  async findAll(companyId: string): Promise<CPQApprovalMatrixRule[]> {
    return this.approvalMatrixRepository.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(
    companyId: string,
    id: string,
  ): Promise<CPQApprovalMatrixRule> {
    const entity = await this.approvalMatrixRepository.findOne({
      where: { id, companyId },
    });
    if (!entity) {
      throw new NotFoundException(`Approval matrix rule with ID ${id} not found`);
    }
    return entity;
  }
}
