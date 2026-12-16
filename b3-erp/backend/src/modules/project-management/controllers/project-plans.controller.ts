import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ProjectPlanEntity } from '../entities/project-plan.entity';
import { ProjectPlansService } from '../services/project-plans.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/project-plans')
export class ProjectPlansController {
  constructor(private readonly projectPlansService: ProjectPlansService) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(ProjectPlanEntity)) data: Partial<ProjectPlanEntity>,
  ): Promise<ProjectPlanEntity> {
    return this.projectPlansService.create(companyOr(companyId, 'default'), data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('search') search?: string,
  ): Promise<ProjectPlanEntity[]> {
    return this.projectPlansService.findAll(companyOr(companyId, 'default'), {
      status,
      priority,
      search,
    });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<ProjectPlanEntity> {
    return this.projectPlansService.findOne(companyOr(companyId, 'default'), id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProjectPlanEntity)) data: Partial<ProjectPlanEntity>,
  ): Promise<ProjectPlanEntity> {
    return this.projectPlansService.update(companyOr(companyId, 'default'), id, data);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.projectPlansService.delete(companyOr(companyId, 'default'), id);
  }
}
