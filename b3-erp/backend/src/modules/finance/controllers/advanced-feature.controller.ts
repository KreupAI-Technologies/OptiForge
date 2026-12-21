import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { AdvancedFeatureService } from '../services/advanced-feature.service';
import { AdvancedFeature } from '../entities/advanced-feature.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@Controller('finance/advanced-features')
export class AdvancedFeatureController {
  constructor(private readonly service: AdvancedFeatureService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string) {
    return this.service.findAll(companyOr(companyId, 'default'));
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(AdvancedFeature)) body: Partial<AdvancedFeature>) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(AdvancedFeature)) body: Partial<AdvancedFeature>,
  ) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
