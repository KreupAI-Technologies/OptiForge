import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmWbsService } from '../services/pm-wbs.service';
import { companyOr } from '../../../common/tenancy/tenant-context';
import {
  DecomposeWbsNodeDto,
  ImportWbsTemplateDto,
  MoveWbsNodeDto,
  PmWbsNodeDto,
  WbsAssignDto,
  WbsDependenciesDto,
  WbsProgressDto,
} from '../dto/pm-wbs.dto';

@Controller('project-management/wbs')
export class PmWbsController {
  constructor(private readonly service: PmWbsService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'default'), status, projectId);
  }

  @Get('templates')
  templates() {
    return this.service.templates();
  }

  @Post('import-template')
  importTemplate(@Body() dto: ImportWbsTemplateDto) {
    return this.service.importTemplate(dto.templateId, dto.projectId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: PmWbsNodeDto) {
    return this.service.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: PmWbsNodeDto) {
    return this.service.update(id, body);
  }

  @Post(':id/move')
  move(@Param('id') id: string, @Body() dto: MoveWbsNodeDto) {
    return this.service.move(id, dto.parentId);
  }

  @Post(':id/decompose')
  decompose(@Param('id') id: string, @Body() dto: DecomposeWbsNodeDto) {
    return this.service.decompose(id, dto.subtasks);
  }

  @Post(':id/progress')
  progress(@Param('id') id: string, @Body() dto: WbsProgressDto) {
    return this.service.recordProgress(id, dto);
  }

  @Put(':id/dependencies')
  dependencies(@Param('id') id: string, @Body() dto: WbsDependenciesDto) {
    return this.service.setDependencies(id, dto.dependencies);
  }

  @Put(':id/assign')
  assign(@Param('id') id: string, @Body() dto: WbsAssignDto) {
    return this.service.assign(id, dto.resources);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
