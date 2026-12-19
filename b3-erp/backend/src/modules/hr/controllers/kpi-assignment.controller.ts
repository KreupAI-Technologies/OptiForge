import { Type } from 'class-transformer';
import { IsNumber } from 'class-validator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { KpiAssignmentService } from '../services/kpi-assignment.service';
import { KpiAssignment } from '../entities/kpi-assignment.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
/** A measured KPI value. */
export class KpiProgressDto {
  @Type(() => Number)
  @IsNumber()
  actualValue: number;
}

@ApiTags('HR - KPI Assignments')
@Controller('hr/kpi-assignments')
export class KpiAssignmentController {
  constructor(private readonly service: KpiAssignmentService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('employeeId') employeeId?: string,
    @Query('kpiMasterId') kpiMasterId?: string,
    @Query('status') status?: string,
  ): Promise<KpiAssignment[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), {
      employeeId,
      kpiMasterId,
      status,
    });
  }

  /** Assignments with target, achievement and status. */
  @Get('tracking')
  tracking(@Query('employeeId') employeeId?: string) {
    return this.service.tracking({ employeeId: employeeId || undefined });
  }

  /** Dashboard: status counts, top performers, departments and periods. */
  @Get('summary')
  summary() {
    return this.service.summary();
  }

  @Post(':id/progress')
  recordProgress(@Param('id') id: string, @Body() body: KpiProgressDto) {
    return this.service.recordProgress(id, body.actualValue);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<KpiAssignment> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(KpiAssignment)) body: Partial<KpiAssignment> & { companyId?: string },
  ): Promise<KpiAssignment> {
    return this.service.create({ ...body, companyId: companyOr(body.companyId, 'company-1') });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(KpiAssignment)) body: Partial<KpiAssignment>,
  ): Promise<KpiAssignment> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
