import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmResourceUtilizationService } from '../services/pm-resource-utilization.service';
import { PmResourceUtilizationEntity } from '../entities/pm-resource-utilization.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/resource-utilization')
export class PmResourceUtilizationController {
  constructor(private readonly service: PmResourceUtilizationService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string, @Query('status') status?: string) {
    return this.service.findAll(companyOr(companyId, 'default'), status);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(PmResourceUtilizationEntity))
    body: Partial<PmResourceUtilizationEntity>,
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmResourceUtilizationEntity))
    body: Partial<PmResourceUtilizationEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
