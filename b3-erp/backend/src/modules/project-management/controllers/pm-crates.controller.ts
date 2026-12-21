import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmCratesService } from '../services/pm-crates.service';
import { PmCrateEntity } from '../entities/pm-crate.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/crates')
export class PmCratesController {
  constructor(private readonly service: PmCratesService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'default'), status, projectId);
  }

  @Post(':id/seal')
  seal(@Param('id') id: string) {
    return this.service.seal(id);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(PmCrateEntity)) body: Partial<PmCrateEntity>) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmCrateEntity)) body: Partial<PmCrateEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
