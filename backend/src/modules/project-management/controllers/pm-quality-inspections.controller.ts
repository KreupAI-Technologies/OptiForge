import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmQualityInspectionsService } from '../services/pm-quality-inspections.service';
import { PmQualityInspectionEntity } from '../entities/pm-quality-inspection.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { CorrectiveActionDto } from '../dto/pm-execution.dto';
@Controller('project-management/quality-inspection')
export class PmQualityInspectionsController {
  constructor(private readonly service: PmQualityInspectionsService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'default'), status, projectId);
  }

  /** Raise a corrective action (an open site issue on the project). */
  @Post(':id/corrective-actions')
  addCorrectiveAction(@Param('id') id: string, @Body() dto: CorrectiveActionDto) {
    return this.service.addCorrectiveAction(id, dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(PmQualityInspectionEntity, { deny: ['inspectionNumber'] }))
    body: Partial<PmQualityInspectionEntity>,
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmQualityInspectionEntity, { deny: ['inspectionNumber'] }))
    body: Partial<PmQualityInspectionEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
