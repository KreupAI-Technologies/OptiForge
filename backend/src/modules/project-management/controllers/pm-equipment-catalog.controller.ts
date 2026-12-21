import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmEquipmentCatalogService } from '../services/pm-equipment-catalog.service';
import { PmEquipmentCatalogEntity } from '../entities/pm-equipment-catalog.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('project-management/equipment-catalog')
export class PmEquipmentCatalogController {
  constructor(private readonly service: PmEquipmentCatalogService) {}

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
    @Body(new EntityBodyPipe(PmEquipmentCatalogEntity)) body: Partial<PmEquipmentCatalogEntity>,
  ) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(PmEquipmentCatalogEntity)) body: Partial<PmEquipmentCatalogEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
