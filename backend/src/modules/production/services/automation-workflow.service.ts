import {
  Injectable,
  NotFoundException,
  BadRequestException,
  NotImplementedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { requireFields } from '../../../common/validation/require-fields';
import {
  AutomationWorkflow,
  WorkflowStatus,
  WorkflowType,
} from '../entities/automation-workflow.entity';

@Injectable()
export class AutomationWorkflowService {
  constructor(
    @InjectRepository(AutomationWorkflow)
    private readonly automationWorkflowRepository: Repository<AutomationWorkflow>,
  ) {}

  async create(createDto: Partial<AutomationWorkflow>): Promise<AutomationWorkflow> {
    requireFields(createDto, 'workflowCode');
    const existing = await this.automationWorkflowRepository.findOne({
      where: { workflowCode: createDto.workflowCode },
    });

    if (existing) {
      throw new BadRequestException(`Automation Workflow ${createDto.workflowCode} already exists`);
    }

    const workflow = this.automationWorkflowRepository.create(createDto);
    return this.automationWorkflowRepository.save(workflow);
  }

  async findAll(filters?: {
    companyId?: string;
    status?: WorkflowStatus;
    workflowType?: WorkflowType;
  }): Promise<AutomationWorkflow[]> {
    const query = this.automationWorkflowRepository.createQueryBuilder('workflow');

    if (filters?.companyId) {
      query.andWhere('workflow.companyId = :companyId', { companyId: filters.companyId });
    }

    if (filters?.status) {
      query.andWhere('workflow.status = :status', { status: filters.status });
    }

    if (filters?.workflowType) {
      query.andWhere('workflow.workflowType = :workflowType', {
        workflowType: filters.workflowType,
      });
    }

    query.orderBy('workflow.createdAt', 'DESC');
    return query.getMany();
  }

  async findOne(id: string): Promise<AutomationWorkflow> {
    const workflow = await this.automationWorkflowRepository.findOne({ where: { id } });
    if (!workflow) {
      throw new NotFoundException(`Automation Workflow with ID ${id} not found`);
    }
    return workflow;
  }

  async update(id: string, updateDto: Partial<AutomationWorkflow>): Promise<AutomationWorkflow> {
    const workflow = await this.findOne(id);
    Object.assign(workflow, updateDto);
    return this.automationWorkflowRepository.save(workflow);
  }

  async remove(id: string): Promise<void> {
    const workflow = await this.findOne(id);
    if (workflow.status === 'active') {
      throw new BadRequestException('Cannot delete active workflow');
    }
    await this.automationWorkflowRepository.remove(workflow);
  }

  async activate(id: string): Promise<AutomationWorkflow> {
    const workflow = await this.findOne(id);
    workflow.status = 'active';
    workflow.isActive = true;
    return this.automationWorkflowRepository.save(workflow);
  }

  async pause(id: string): Promise<AutomationWorkflow> {
    const workflow = await this.findOne(id);
    workflow.status = 'paused';
    return this.automationWorkflowRepository.save(workflow);
  }

  async disable(id: string): Promise<AutomationWorkflow> {
    const workflow = await this.findOne(id);
    workflow.status = 'disabled';
    workflow.isActive = false;
    return this.automationWorkflowRepository.save(workflow);
  }

  /**
   * No step runner is installed for production automation workflows: their
   * steps are free-form (stepType/action/parameters) and nothing executes
   * them. Refuse instead of recording a run that did nothing as a success.
   */
  async execute(id: string): Promise<never> {
    const workflow = await this.findOne(id);

    if (workflow.status !== 'active') {
      throw new BadRequestException('Workflow is not active');
    }

    const actions = Array.from(
      new Set((workflow.steps ?? []).map((s) => s.action).filter(Boolean)),
    );
    throw new NotImplementedException(
      `No step runner is installed, so ${workflow.workflowName} cannot run yet` +
        (actions.length ? ` (actions: ${actions.join(', ')})` : ''),
    );
  }

  async getExecutionHistory(id: string): Promise<any> {
    const workflow = await this.findOne(id);
    return {
      workflowId: workflow.id,
      workflowName: workflow.workflowName,
      executionCount: workflow.executionCount,
      successCount: workflow.successCount,
      failureCount: workflow.failureCount,
      successRate:
        workflow.executionCount > 0 ? (workflow.successCount / workflow.executionCount) * 100 : 0,
      history: workflow.executionHistory || [],
    };
  }
}
