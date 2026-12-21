import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { Project } from '../../project/entities/project.entity';
import { PmAccessoryItem } from '../entities/pm-accessory-item.entity';
import {
  DrawingPlanDoc,
  PmTechnicalPlan,
  ShutterSpecsDoc,
} from '../entities/pm-technical-plan.entity';
import { ProjectTask } from '../entities/project-task.entity';
import {
  ConfirmDrawingPlanDto,
  CreateAccessoryItemDto,
  ShutterSpecsDto,
} from '../dto/technical-plan.dto';
import { drawingPlanDates } from './drawing-plan';

/** Name of the project task the confirmed drawing plan schedules. */
export const DRAWING_TASK_NAME = 'Production drawings';

const actor = () => {
  const ctx = TenantContext.current();
  return ctx?.username ?? ctx?.userId ?? null;
};

/** Accessories list, shutter specs and the production-drawing plan of a project. */
@Injectable()
export class TechnicalPlanService {
  constructor(
    @InjectRepository(PmTechnicalPlan) private readonly plans: Repository<PmTechnicalPlan>,
    @InjectRepository(PmAccessoryItem) private readonly accessories: Repository<PmAccessoryItem>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(ProjectTask) private readonly tasks: Repository<ProjectTask>,
  ) {}

  private async project(projectId: string): Promise<Project> {
    const project = await this.projects.findOne({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  private async plan(projectId: string): Promise<PmTechnicalPlan> {
    await this.project(projectId);
    return (
      (await this.plans.findOne({ where: { projectId } })) ??
      this.plans.create({ projectId, shutterSpecs: null, drawingPlan: null, drawingTaskId: null })
    );
  }

  listAccessories(projectId: string) {
    return this.accessories.find({
      where: { projectId },
      order: { category: 'ASC', createdAt: 'ASC' },
    });
  }

  async addAccessory(projectId: string, dto: CreateAccessoryItemDto) {
    await this.project(projectId);
    return this.accessories.save(
      this.accessories.create({
        projectId,
        category: dto.category.trim(),
        name: dto.name.trim(),
        quantity: dto.quantity,
        unit: dto.unit?.trim() || 'pcs',
        notes: dto.notes?.trim() || null,
      }),
    );
  }

  async removeAccessory(id: string) {
    const row = await this.accessories.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Accessory not found');
    await this.accessories.remove(row);
    return { success: true };
  }

  async getShutterSpecs(projectId: string): Promise<ShutterSpecsDoc | null> {
    await this.project(projectId);
    return (await this.plans.findOne({ where: { projectId } }))?.shutterSpecs ?? null;
  }

  async saveShutterSpecs(projectId: string, dto: ShutterSpecsDto): Promise<ShutterSpecsDoc> {
    const plan = await this.plan(projectId);
    plan.shutterSpecs = {
      glass: { ...dto.glass },
      wood: { ...dto.wood },
      stone: { ...dto.stone },
      metal: { ...dto.metal },
    };
    plan.updatedBy = actor();
    return (await this.plans.save(plan)).shutterSpecs!;
  }

  async getDrawingPlan(projectId: string): Promise<DrawingPlanDoc | null> {
    await this.project(projectId);
    return (await this.plans.findOne({ where: { projectId } }))?.drawingPlan ?? null;
  }

  /**
   * Confirm the drawing plan: dates are computed here (drawingPlanDates) and
   * the project task "Production drawings" is created or rescheduled, so the
   * plan shows up on the project schedule.
   */
  async confirmDrawingPlan(projectId: string, dto: ConfirmDrawingPlanDto): Promise<DrawingPlanDoc> {
    if (Number.isNaN(Date.parse(dto.startDate)))
      throw new BadRequestException('startDate is not a valid day');
    const plan = await this.plan(projectId);
    const { estimatedDays, completionDate } = drawingPlanDates(
      dto.complexity,
      dto.resources,
      dto.startDate,
    );
    return this.plans.manager.transaction(async (em) => {
      const taskRepo = em.getRepository(ProjectTask);
      let task = plan.drawingTaskId
        ? await taskRepo.findOne({ where: { id: plan.drawingTaskId } })
        : null;
      if (!task)
        task = taskRepo.create({
          projectId,
          name: DRAWING_TASK_NAME,
          status: 'not_started',
          progress: 0,
        });
      task.description = `${dto.complexity} complexity, ${dto.resources} designer(s), ${estimatedDays} working days`;
      task.startDate = dto.startDate as unknown as Date;
      task.endDate = completionDate as unknown as Date;
      task.targetCompletion = completionDate as unknown as Date;
      task.plannedDuration = estimatedDays;
      task.estimatedHours = estimatedDays * 8 * dto.resources;
      task = await taskRepo.save(task);

      plan.drawingTaskId = task.id;
      plan.drawingPlan = {
        complexity: dto.complexity,
        resources: dto.resources,
        startDate: dto.startDate,
        estimatedDays,
        completionDate,
        confirmedBy: actor(),
        confirmedAt: new Date().toISOString(),
      };
      plan.updatedBy = actor();
      return (await em.getRepository(PmTechnicalPlan).save(plan)).drawingPlan!;
    });
  }

  /** Drawing/design work on the project schedule (tasks named for drawings, designs, renders or layouts). */
  async drawingTasks(projectId: string) {
    await this.project(projectId);
    const rows = await this.tasks.find({
      where: { projectId },
      order: { startDate: 'ASC', createdAt: 'ASC' },
    });
    return rows.filter((t) =>
      /drawing|design|render|layout/i.test(`${t.name} ${t.description ?? ''}`),
    );
  }
}
