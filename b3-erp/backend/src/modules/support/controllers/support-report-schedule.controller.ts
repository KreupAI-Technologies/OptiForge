import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SupportReportSchedule } from '../entities/support-report-schedule.entity';
import {
  SCHEDULE_SERVER_FIELDS,
  SupportReportScheduleService,
} from '../services/support-report-schedule.service';
import { SupportReportSenderService } from '../services/support-report-sender.service';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';
@ApiTags('Support Report Schedules')
@Controller('support/report-schedules')
export class SupportReportScheduleController {
  constructor(
    private readonly service: SupportReportScheduleService,
    private readonly sender: SupportReportSenderService,
  ) {}

  @Post()
  create(
    @Headers('x-company-id') companyId: string,
    @Body(new EntityBodyPipe(SupportReportSchedule, { deny: SCHEDULE_SERVER_FIELDS })) data: Partial<SupportReportSchedule>,
  ): Promise<SupportReportSchedule> {
    return this.service.create(companyOr(companyId, 'company-1'), data);
  }

  @Get()
  findAll(
    @Headers('x-company-id') companyId: string,
    @Query('isActive') isActive?: string,
    @Query('reportType') reportType?: string,
  ): Promise<SupportReportSchedule[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), {
      isActive: isActive === undefined ? undefined : isActive === 'true',
      reportType,
    });
  }

  @Get(':id')
  findOne(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<SupportReportSchedule> {
    return this.service.findOne(companyOr(companyId, 'company-1'), id);
  }

  @Patch(':id')
  update(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SupportReportSchedule, { deny: SCHEDULE_SERVER_FIELDS })) data: Partial<SupportReportSchedule>,
  ): Promise<SupportReportSchedule> {
    return this.service.update(companyOr(companyId, 'company-1'), id, data);
  }

  /** Renders the report for the period ending now and emails it; the schedule keeps its next run. */
  @Post(':id/run')
  run(
    @Headers('x-company-id') companyId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.sender.runNow(companyOr(companyId, 'company-1'), id);
  }

  @Delete(':id')
  delete(
    @Headers('x-company-id') companyId: string,
    @Param('id') id: string,
  ): Promise<void> {
    return this.service.delete(companyOr(companyId, 'company-1'), id);
  }
}
