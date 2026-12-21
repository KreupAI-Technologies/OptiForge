import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  AddActivityDto,
  ClosePlanDto,
  CreateDevelopmentPlanDto,
  UpdateActivityDto,
  UpdateDevelopmentPlanDto,
} from './development.dto';
import { DevelopmentPlanService } from './development.service';

@ApiTags('HR - Development plans')
@Controller('hr/development-plans')
export class DevelopmentPlanController {
  constructor(private readonly service: DevelopmentPlanService) {}

  @Get()
  list() {
    return this.service.list();
  }

  /** Successors named on succession plans with readiness, gaps and their development plan. */
  @Get('readiness')
  readiness() {
    return this.service.readiness();
  }

  /** One activity type (mentoring, job_rotation, leadership_program, ...) across all plans. */
  @Get('activities')
  activities(@Query('type') type: string) {
    return this.service.activities(type);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }

  @Post()
  create(@Body() body: CreateDevelopmentPlanDto) {
    return this.service.create(body);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateDevelopmentPlanDto) {
    return this.service.update(id, body);
  }

  @Post(':id/activities')
  addActivity(@Param('id', ParseUUIDPipe) id: string, @Body() body: AddActivityDto) {
    return this.service.addActivity(id, body);
  }

  @Patch(':id/activities/:activityId')
  updateActivity(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('activityId', ParseUUIDPipe) activityId: string,
    @Body() body: UpdateActivityDto,
  ) {
    return this.service.updateActivity(id, activityId, body);
  }

  @Post(':id/close')
  close(@Param('id', ParseUUIDPipe) id: string, @Body() body: ClosePlanDto) {
    return this.service.close(id, body);
  }
}
