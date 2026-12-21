import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SafetyIncidentService } from '../services/safety-incident.service';
import { SafetyIncident } from '../entities/safety-incident.entity';

import {
  CompleteActionDto,
  RecordFindingsDto,
  ReportIncidentDto,
  StartInvestigationDto,
} from '../dto/safety-incident.dto';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('HR - Safety Incidents')
@Controller('hr/safety-incidents')
export class SafetyIncidentController {
  constructor(private readonly service: SafetyIncidentService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ): Promise<SafetyIncident[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), status, type);
  }

  // Static route MUST be declared before the greedy ':id' param route.
  @Get('analytics/trends')
  getTrends(
    @Query('companyId') companyId: string,
    @Query('monthsBack') monthsBack?: string,
    @Query('hoursPerMonth') hoursPerMonth?: string,
  ) {
    const months = monthsBack ? parseInt(monthsBack, 10) : 6;
    const hours = hoursPerMonth ? parseInt(hoursPerMonth, 10) : undefined;
    return this.service.getTrends(
      companyOr(companyId, 'company-1'),
      Number.isFinite(months) && months > 0 ? months : 6,
      hours && Number.isFinite(hours) ? hours : undefined,
    );
  }

  // Static route MUST be declared before the greedy ':id' param route.
  @Get('analytics/breakdowns')
  getBreakdowns(@Query('companyId') companyId: string) {
    return this.service.getBreakdowns(companyOr(companyId, 'company-1'));
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyIncident> {
    return this.service.findOne(id);
  }

  /** Report an incident or near miss (numbered, reported by the signed-in user). */
  @Post()
  report(@Body() body: ReportIncidentDto): Promise<SafetyIncident> {
    return this.service.report({ ...body, companyId: companyOr(undefined, 'company-1') });
  }

  @Post(':id/investigate')
  investigate(
    @Param('id') id: string,
    @Body() body: StartInvestigationDto,
  ): Promise<SafetyIncident> {
    return this.service.startInvestigation(id, body.investigator);
  }

  @Post(':id/findings')
  findings(@Param('id') id: string, @Body() body: RecordFindingsDto): Promise<SafetyIncident> {
    return this.service.recordFindings(id, body);
  }

  @Post(':id/actions/:index/complete')
  completeAction(
    @Param('id') id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() body: CompleteActionDto,
  ): Promise<SafetyIncident> {
    return this.service.completeAction(id, index, body?.note);
  }

  @Post(':id/close')
  close(@Param('id') id: string): Promise<SafetyIncident> {
    return this.service.close(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SafetyIncident)) body: Partial<SafetyIncident>,
  ): Promise<SafetyIncident> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
