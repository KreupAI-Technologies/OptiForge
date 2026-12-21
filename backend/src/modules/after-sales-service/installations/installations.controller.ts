import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  CancelInstallationDto,
  CompleteInstallationDto,
  CreateInstallationDto,
  HandoverInstallationDto,
  InstallationProgressDto,
  ScheduleInstallationDto,
  SiteSurveyDto,
  UpdateInstallationDto,
} from '../dto/installation.dto';
import { InstallationsService } from './installations.service';

/** Equipment installations. The acting user always comes from the session. */
@Controller('after-sales/installations')
export class InstallationsController {
  constructor(private readonly service: InstallationsService) {}

  @Post()
  create(@Body() body: CreateInstallationDto) {
    return this.service.create(body);
  }

  /** status: comma separated; from/to (YYYY-MM-DD) filter the scheduled date. */
  @Get()
  findAll(
    @Query('status') status?: string,
    @Query('customerId') customerId?: string,
    @Query('search') search?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.findAll({ status, customerId, search, from, to });
  }

  @Get('statistics')
  statistics() {
    return this.service.statistics();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdateInstallationDto) {
    return this.service.update(id, body);
  }

  @Post(':id/site-survey')
  siteSurvey(@Param('id') id: string, @Body() body: SiteSurveyDto) {
    return this.service.siteSurvey(id, body);
  }

  @Post(':id/schedule')
  schedule(@Param('id') id: string, @Body() body: ScheduleInstallationDto) {
    return this.service.schedule(id, body);
  }

  @Post(':id/start')
  start(@Param('id') id: string) {
    return this.service.start(id);
  }

  @Post(':id/progress')
  progress(@Param('id') id: string, @Body() body: InstallationProgressDto) {
    return this.service.progress(id, body);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @Body() body: CompleteInstallationDto) {
    return this.service.complete(id, body);
  }

  @Post(':id/handover')
  handover(@Param('id') id: string, @Body() body: HandoverInstallationDto) {
    return this.service.handover(id, body);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() body: CancelInstallationDto) {
    return this.service.cancel(id, body);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
