import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { LaborTrackingService } from '../services/labor-tracking.service';
import { LaborEntryEntity } from '../entities/labor-entry.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { ImportLaborRowsDto, LaborDecisionDto } from '../dto/labor-tracking.dto';
@Controller('project-management/labor-tracking')
export class LaborTrackingController {
  constructor(private readonly service: LaborTrackingService) {}

  @Get()
  findAll(@Query('companyId') companyId?: string, @Query('laborCategory') laborCategory?: string) {
    return this.service.findAll(companyOr(companyId, 'default'), laborCategory);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body(new EntityBodyPipe(LaborEntryEntity)) body: Partial<LaborEntryEntity>) {
    return this.service.create(body);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(LaborEntryEntity)) body: Partial<LaborEntryEntity>,
  ) {
    return this.service.update(id, body);
  }

  @Post('import')
  importRows(@Body() body: ImportLaborRowsDto) {
    return this.service.importRows(body.rows);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string, @Body() body: LaborDecisionDto) {
    return this.service.approve(id, body.notes);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() body: LaborDecisionDto) {
    return this.service.reject(id, body.notes ?? '');
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
