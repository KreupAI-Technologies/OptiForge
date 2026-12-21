import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmScheduleService } from '../services/pm-schedule.service';
import { PmScheduleTaskEntity } from '../entities/pm-schedule-task.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/schedule')
export class PmScheduleController {
  constructor(private readonly service: PmScheduleService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string, @Query('status') status?: string) {
    return this.service.findAll(companyOr(companyId, 'default'), status);
  }

  // Phase-level rollup derived from schedule tasks.
  // Declared before ':id' so 'phases' is not captured as an id param.
  @Get('phases')
  getPhases(@Query('companyId') companyId?: string) {
    return this.service.getPhases(companyOr(companyId, 'default'));
  }

  /** Workflow report: phases vs baseline, bottlenecks, throughput, assignee load. */
  @Get('workflow-report')
  workflowReport(@Query('months') months?: string) {
    return this.service.workflowReport(months ? Number(months) : 6);
  }

  /** Planned-vs-current comparison against the saved baseline. */
  @Get('baseline')
  baseline() {
    return this.service.baselineVariance();
  }

  @Post('baseline')
  saveBaseline() {
    return this.service.saveBaseline();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(PmScheduleTaskEntity)) body: Partial<PmScheduleTaskEntity>) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmScheduleTaskEntity)) body: Partial<PmScheduleTaskEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
