import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { MaterialConsumptionService } from '../services/material-consumption.service';
import { MaterialConsumptionEntity } from '../entities/material-consumption.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/material-consumption')
export class MaterialConsumptionController {
  constructor(private readonly service: MaterialConsumptionService) {}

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
    @Body(new EntityBodyPipe(MaterialConsumptionEntity)) body: Partial<MaterialConsumptionEntity>,
  ) {
    return this.service.create(body);
  }

  @Post('bulk')
  bulkCreate(
    @Body()
    body: { items: Partial<MaterialConsumptionEntity>[] } | Partial<MaterialConsumptionEntity>[],
  ) {
    const items = Array.isArray(body) ? body : (body?.items ?? []);
    return this.service.bulkCreate(items);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(MaterialConsumptionEntity)) body: Partial<MaterialConsumptionEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
