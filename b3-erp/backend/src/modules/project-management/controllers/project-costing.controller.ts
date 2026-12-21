import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { ProjectCostingService } from '../services/project-costing.service';
import { ProjectCostEntity } from '../entities/project-cost.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import {
  CostApprovalDecisionDto,
  CostApprovalRequestDto,
  CostEntryDto,
} from '../dto/project-cost.dto';
@Controller('project-management/project-costing')
export class ProjectCostingController {
  constructor(private readonly service: ProjectCostingService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string, @Query('status') status?: string) {
    return this.service.findAll(companyOr(companyId, 'default'), status);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(ProjectCostEntity)) body: Partial<ProjectCostEntity>) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(ProjectCostEntity)) body: Partial<ProjectCostEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }

  @Post(':id/entries')
  addEntry(@Param('id') id: string, @Body() body: CostEntryDto) {
    return this.service.addEntry(id, body);
  }

  @Post(':id/approval')
  requestApproval(@Param('id') id: string, @Body() body: CostApprovalRequestDto) {
    return this.service.requestApproval(id, body);
  }

  @Post(':id/approval/decision')
  decide(@Param('id') id: string, @Body() body: CostApprovalDecisionDto) {
    return this.service.decide(id, body);
  }
}
