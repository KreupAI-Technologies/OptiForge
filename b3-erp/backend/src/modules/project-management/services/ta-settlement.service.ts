import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { ExpenseClaim } from '../../hr/entities/expense-claim.entity';
import { ExpenseClaimService } from '../../hr/services/expense-claim.service';
import { Project } from '../../project/entities/project.entity';

export interface ProjectTravelClaim {
  id: string;
  claimNumber: string;
  projectId: string;
  date: string;
  amount: number;
  description: string;
  status: 'Draft' | 'Pending' | 'Approved' | 'Rejected' | 'Paid';
  employeeName: string;
  rejectionReason?: string;
}

const STATUS: Record<string, ProjectTravelClaim['status']> = {
  draft: 'Draft',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  paid: 'Paid',
};

export function toTravelClaim(c: ExpenseClaim): ProjectTravelClaim {
  return {
    id: c.id,
    claimNumber: c.claimNumber,
    projectId: c.projectId ?? '',
    date: c.billDate || c.submittedDate || new Date(c.createdAt).toISOString().slice(0, 10),
    amount: Number(c.amount) || 0,
    description: c.description ?? '',
    status: STATUS[c.status] ?? 'Pending',
    employeeName: c.employeeName ?? '',
    rejectionReason: c.rejectionReason || undefined,
  };
}

/**
 * Travel allowance claims of field engineers against a project. Each one is
 * an HR travel expense claim (kind 'travel') carrying the project, so it goes
 * through the same submit -> approve (by someone else) -> pay flow, and
 * approved claims count as project cost (ProjectFinancialsService).
 */
@Injectable()
export class TASettlementService {
  constructor(
    @InjectRepository(Project)
    private projectRepository: Repository<Project>,
    private readonly moduleRef: ModuleRef,
  ) {}

  private claims(): ExpenseClaimService {
    return this.moduleRef.get(ExpenseClaimService, { strict: false });
  }

  private async project(projectId: string): Promise<Project> {
    if (!projectId) throw new BadRequestException('Choose the project the claim is for');
    const project = await this.projectRepository.findOne({ where: { id: projectId } });
    if (!project) throw new NotFoundException(`Project ${projectId} not found`);
    return project;
  }

  /** A claim by the signed-in engineer, submitted for approval. */
  async createClaim(input: {
    projectId: string;
    amount: number;
    description: string;
    date?: string;
  }): Promise<ProjectTravelClaim> {
    const project = await this.project(input.projectId);
    const me = TenantContext.current();
    const claim = await this.claims().create({
      companyId: me?.companyId ?? (project as any).companyId,
      kind: 'travel',
      claimType: 'Project travel',
      category: 'Travel',
      projectId: project.id,
      destination: project.location,
      amount: Number(input.amount),
      description: input.description?.trim() || `Travel for ${project.name}`,
      billDate: input.date || new Date().toISOString().slice(0, 10),
      employeeName: me?.username ?? '',
      employeeId: me?.employeeId ?? undefined,
      employeeCode: me?.employeeId ?? undefined,
      status: 'pending',
    } as any);
    return toTravelClaim(claim);
  }

  async listClaims(projectId?: string): Promise<ProjectTravelClaim[]> {
    const companyId = TenantContext.current()?.companyId as string;
    const rows = await this.claims().findAll(companyId, { kind: 'travel', projectId });
    return rows.filter((c) => !!c.projectId).map(toTravelClaim);
  }

  async approveClaim(claimId: string): Promise<ProjectTravelClaim> {
    return toTravelClaim(await this.claims().approve(claimId));
  }

  async rejectClaim(claimId: string, reason: string): Promise<ProjectTravelClaim> {
    return toTravelClaim(await this.claims().reject(claimId, reason));
  }
}
