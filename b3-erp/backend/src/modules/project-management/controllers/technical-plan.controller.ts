import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TechnicalPlanService } from '../services/technical-plan.service';
import {
  ConfirmDrawingPlanDto,
  CreateAccessoryItemDto,
  ShutterSpecsDto,
} from '../dto/technical-plan.dto';

@ApiTags('Project Management - Technical design')
@Controller('project-management/technical')
export class TechnicalPlanController {
  constructor(private readonly service: TechnicalPlanService) {}

  @Get(':projectId/accessories')
  accessories(@Param('projectId') projectId: string) {
    return this.service.listAccessories(projectId);
  }

  @Post(':projectId/accessories')
  addAccessory(@Param('projectId') projectId: string, @Body() dto: CreateAccessoryItemDto) {
    return this.service.addAccessory(projectId, dto);
  }

  @Delete('accessories/:id')
  removeAccessory(@Param('id') id: string) {
    return this.service.removeAccessory(id);
  }

  @Get(':projectId/shutter-specs')
  shutterSpecs(@Param('projectId') projectId: string) {
    return this.service.getShutterSpecs(projectId);
  }

  @Put(':projectId/shutter-specs')
  saveShutterSpecs(@Param('projectId') projectId: string, @Body() dto: ShutterSpecsDto) {
    return this.service.saveShutterSpecs(projectId, dto);
  }

  @Get(':projectId/drawing-plan')
  drawingPlan(@Param('projectId') projectId: string) {
    return this.service.getDrawingPlan(projectId);
  }

  @Put(':projectId/drawing-plan')
  confirmDrawingPlan(@Param('projectId') projectId: string, @Body() dto: ConfirmDrawingPlanDto) {
    return this.service.confirmDrawingPlan(projectId, dto);
  }

  @Get(':projectId/drawing-tasks')
  drawingTasks(@Param('projectId') projectId: string) {
    return this.service.drawingTasks(projectId);
  }
}
