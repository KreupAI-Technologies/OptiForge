import { Controller, Get, Post, Put, Delete, Body, Param, Query } from '@nestjs/common';
import { PmResourceAllocationsService } from '../services/pm-resource-allocations.service';
import { companyOr } from '../../../common/tenancy/tenant-context';
import { AcknowledgeConflictDto, PmResourceAllocationDto } from '../dto/pm-resource-request.dto';

@Controller('project-management/resource-allocations')
export class PmResourceAllocationsController {
  constructor(private readonly service: PmResourceAllocationsService) {}

  @Get()
  findAll(
    @Query('companyId') companyId?: string,
    @Query('status') status?: string,
    @Query('projectId') projectId?: string,
  ) {
    return this.service.findAll(companyOr(companyId, 'default'), status, projectId);
  }

  /** Over-allocated resources, detected from the active allocations. */
  @Get('conflicts')
  conflicts(@Query('includeAcknowledged') includeAcknowledged?: string) {
    return this.service.conflicts(includeAcknowledged === 'true');
  }

  @Post('conflicts/acknowledge')
  async acknowledge(@Body() dto: AcknowledgeConflictDto) {
    await this.service.acknowledgeConflict(dto.allocationId, dto.otherAllocationId);
    return { acknowledged: true };
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Post()
  create(@Body() body: PmResourceAllocationDto) {
    return this.service.create(body);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() body: PmResourceAllocationDto) {
    return this.service.update(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
