import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmBomItemsService } from '../services/pm-bom-items.service';
import { PmBomItemEntity } from '../entities/pm-bom-item.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { LockBomDto } from '../dto/pm-execution.dto';
@Controller('project-management/bom-items')
export class PmBomItemsController {
  constructor(private readonly service: PmBomItemsService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'default'), status, projectId);
  }

  /** Verify & lock (or unlock) every BOM line of a project. */
  @Post('lock')
  lock(@Body() dto: LockBomDto) {
    return this.service.setLocked(dto.projectId, dto.locked);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(PmBomItemEntity, { deny: ['locked', 'lockedBy'] }))
    body: Partial<PmBomItemEntity>,
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmBomItemEntity, { deny: ['locked', 'lockedBy'] }))
    body: Partial<PmBomItemEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
