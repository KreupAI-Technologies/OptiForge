import { isUUID } from 'class-validator';
import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ProjectResource } from '../entities/project-resource.entity';
import { PmResourceSkill } from '../entities/pm-resource-skill.entity';
import { User, UserStatus } from '../../it-admin/entities/user.entity';
import { Employee } from '../../hr/entities/employee.entity';
import { resourceWorkload } from './resource-workload';
import { supervisorLoad } from './supervisor-load';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
import {
  CreateProjectResourceDto,
  UpdateProjectResourceDto,
  TransferResourceDto,
  BalanceWorkloadDto,
} from '../dto/project-resource.dto';

@Injectable()
export class ProjectResourcesService {
  constructor(
    @InjectRepository(ProjectResource)
    private resourceRepository: Repository<ProjectResource>,
  ) {}

  async create(createResourceDto: CreateProjectResourceDto): Promise<ProjectResource> {
    const resource = this.resourceRepository.create(createResourceDto);
    return this.resourceRepository.save(resource);
  }

  /** The assignments, each with the name and department of its person. */
  async findAll(projectId?: string) {
    const rows = await this.resourceRepository.find({
      where: { projectId },
      order: { createdAt: 'ASC' },
    });
    const people = new Map((await this.peopleOf(rows)).map((p) => [p.id, p]));
    return rows.map((r) => ({
      ...r,
      userName: people.get(r.userId)?.name ?? null,
      department: people.get(r.userId)?.department ?? null,
    }));
  }

  /** The people of some assignments: users by id, and employees without a login by employee code. */
  private async peopleOf(rows: Pick<ProjectResource, 'userId'>[]) {
    const ids = [...new Set(rows.map((r) => r.userId))].filter(Boolean);
    const userIds = ids.filter((id) => isUUID(id));
    const codes = ids.filter((id) => !isUUID(id));
    const manager = this.resourceRepository.manager;
    const [users, employees] = await Promise.all([
      userIds.length
        ? manager.getRepository(User).find({
            where: { id: In(userIds) },
            select: {
              id: true,
              fullName: true,
              firstName: true,
              lastName: true,
              username: true,
              department: true,
              designation: true,
            },
          })
        : [],
      codes.length
        ? manager.getRepository(Employee).find({
            where: { employeeCode: In(codes) },
            relations: { department: true, designation: true },
          })
        : [],
    ]);
    return [
      ...users.map((u) => ({
        id: u.id,
        name: u.fullName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username,
        department: u.department ?? null,
        designation: u.designation ?? null,
      })),
      ...employees.map((e) => ({
        id: e.employeeCode,
        name: e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' '),
        department: e.department?.name ?? null,
        designation: e.designation?.title ?? null,
      })),
    ];
  }

  /** Active users of the company who can be put on a project (id, name, department, designation). */
  async people() {
    const users = await this.resourceRepository.manager.getRepository(User).find({
      where: { status: UserStatus.ACTIVE },
      select: {
        id: true,
        fullName: true,
        firstName: true,
        lastName: true,
        username: true,
        department: true,
        designation: true,
      },
      order: { fullName: 'ASC' },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.fullName || [u.firstName, u.lastName].filter(Boolean).join(' ') || u.username,
      department: u.department ?? null,
      designation: u.designation ?? null,
    }));
  }

  /** Active users with how many live projects each supervises; `assigned` = supervises projectId. */
  async supervisors(projectId?: string) {
    const [people, rows] = await Promise.all([
      this.people(),
      this.resourceRepository.find({ relations: { project: true } }),
    ]);
    return supervisorLoad(
      people,
      rows.map((r) => ({
        userId: r.userId,
        projectId: r.projectId,
        role: r.role ?? null,
        projectStatus: r.project?.status ?? null,
      })),
      projectId,
    );
  }

  /**
   * Who is booked on live projects between two days (default: the next 30 days),
   * with a month-by-month demand forecast. See resource-workload.ts.
   */
  async workload(fromQ?: string, toQ?: string) {
    const today = new Date();
    const from = fromQ || localDay(today);
    const to =
      toQ || localDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30));
    if (
      !DAY.test(from) ||
      !DAY.test(to) ||
      Number.isNaN(Date.parse(from)) ||
      Number.isNaN(Date.parse(to)) ||
      from > to
    ) {
      throw new BadRequestException('from and to must be yyyy-mm-dd days with from <= to');
    }
    if (Date.parse(to) - Date.parse(from) > 731 * 86_400_000) {
      throw new BadRequestException('The window can be at most two years');
    }
    const rows = await this.resourceRepository.find({ relations: { project: true } });
    const [people, skills] = await Promise.all([
      this.peopleOf(rows),
      this.resourceRepository.manager.getRepository(PmResourceSkill).find(),
    ]);
    return resourceWorkload({
      assignments: rows.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        projectName: r.project?.name ?? null,
        projectStatus: r.project?.status ?? null,
        userId: r.userId,
        role: r.role,
        allocationPercentage: r.allocationPercentage,
        startDate: r.startDate,
        endDate: r.endDate,
        totalHoursAllocated: r.totalHoursAllocated,
        totalHoursSpent: r.totalHoursSpent,
      })),
      people,
      skills: skills.map((s) => ({
        resourceId: s.resourceId,
        // Stored as names, or as { skill, level } rows.
        skills: (Array.isArray(s.skills) ? (s.skills as unknown[]) : [])
          .map((x) => (typeof x === 'string' ? x : String((x as { skill?: string })?.skill ?? '')))
          .filter(Boolean),
      })),
      from,
      to,
      monthLabels: MONTHS,
    });
  }

  async findOne(id: string): Promise<ProjectResource> {
    const resource = await this.resourceRepository.findOne({ where: { id } });
    if (!resource) {
      throw new NotFoundException(`Resource with ID ${id} not found`);
    }
    return resource;
  }

  async update(id: string, updateResourceDto: UpdateProjectResourceDto): Promise<ProjectResource> {
    const resource = await this.findOne(id);
    Object.assign(resource, updateResourceDto);
    return this.resourceRepository.save(resource);
  }

  async remove(id: string): Promise<void> {
    const result = await this.resourceRepository.delete(id);
    if (result.affected === 0) {
      throw new NotFoundException(`Resource with ID ${id} not found`);
    }
  }

  /**
   * Transfer a resource allocation from one project to another. Locates the
   * source allocation (by allocation id, or by userId + fromProject), then
   * re-points it to the target project. Returns the updated allocation.
   */
  async transfer(dto: TransferResourceDto): Promise<ProjectResource> {
    if (!dto.toProject) {
      throw new BadRequestException('toProject is required');
    }

    let allocation: ProjectResource | null = null;
    if (dto.resourceId) {
      allocation = await this.resourceRepository.findOne({
        where: { id: dto.resourceId },
      });
    }
    if (!allocation && dto.userId && dto.fromProject) {
      allocation = await this.resourceRepository.findOne({
        where: { userId: dto.userId, projectId: dto.fromProject },
      });
    }

    if (!allocation) {
      // No existing allocation found — create one on the target project so the
      // transfer still produces a persisted allocation.
      if (!dto.userId) {
        throw new NotFoundException(
          'Source allocation not found and no userId provided to create one.',
        );
      }
      allocation = this.resourceRepository.create({
        projectId: dto.toProject,
        userId: dto.userId,
        role: dto.role,
        allocationPercentage: dto.allocation ?? 100,
      });
      return this.resourceRepository.save(allocation);
    }

    allocation.projectId = dto.toProject;
    if (dto.role) allocation.role = dto.role;
    if (dto.allocation != null) allocation.allocationPercentage = dto.allocation;
    return this.resourceRepository.save(allocation);
  }

  /**
   * Compute workload-balancing recommendations from current allocations.
   * Groups allocations by user, sums their allocation %, and flags who is
   * over- or under-utilised. Read-only — does not mutate allocations.
   */
  async balanceWorkload(dto: BalanceWorkloadDto): Promise<{
    method: string;
    department: string | null;
    recommendations: Array<{
      userId: string;
      utilization: number;
      status: string;
      recommendation: string;
    }>;
  }> {
    const where: Record<string, any> = {};
    if (dto.projectId) where.projectId = dto.projectId;
    const rows = await this.resourceRepository.find({ where });

    const byUser = new Map<string, number>();
    rows.forEach((r) => {
      const cur = byUser.get(r.userId) ?? 0;
      byUser.set(r.userId, cur + Number(r.allocationPercentage ?? 0));
    });

    const recommendations = Array.from(byUser.entries())
      .map(([userId, utilization]) => {
        let status = 'balanced';
        let recommendation = 'No change needed';
        if (utilization > 100) {
          status = 'over-allocated';
          recommendation = `Reduce by ${utilization - 100}%`;
        } else if (utilization < 60) {
          status = 'under-utilized';
          recommendation = `Can take +${100 - utilization}%`;
        }
        return { userId, utilization, status, recommendation };
      })
      .sort((a, b) => b.utilization - a.utilization);

    return {
      method: dto.method ?? 'auto',
      department: dto.department ?? null,
      recommendations,
    };
  }
}
