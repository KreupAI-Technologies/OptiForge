import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SafetyWellnessService } from '../services/safety-wellness.service';
import { SafetyWellness } from '../entities/safety-wellness.entity';
import {
  EnrollDto,
  ErgoAssessmentDto,
  ErgoResultDto,
  ExposureDto,
  NoteDto,
  ProgramDto,
  ReasonDto,
  RecordCheckupDto,
  ResolveDto,
  ScheduleCheckupDto,
} from '../dto/safety-wellness.dto';
import { companyOr } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Safety Wellness')
@Controller('hr/safety-wellness')
export class SafetyWellnessController {
  constructor(private readonly service: SafetyWellnessService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
  ): Promise<SafetyWellness[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType, status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyWellness> {
    return this.service.findOne(id);
  }

  @Post('checkups')
  scheduleCheckup(@Body() body: ScheduleCheckupDto): Promise<SafetyWellness> {
    return this.service.scheduleCheckup(body);
  }

  @Post('checkups/:id/result')
  recordCheckup(@Param('id') id: string, @Body() body: RecordCheckupDto): Promise<SafetyWellness> {
    return this.service.recordCheckup(id, body);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() body: ReasonDto): Promise<SafetyWellness> {
    return this.service.cancel(id, body.reason);
  }

  @Post('programs')
  createProgram(@Body() body: ProgramDto): Promise<SafetyWellness> {
    return this.service.createProgram(body);
  }

  @Post('programs/:id/enroll')
  enroll(@Param('id') id: string, @Body() body: EnrollDto): Promise<SafetyWellness> {
    return this.service.enroll(id, body?.employeeName);
  }

  @Post('programs/:id/withdraw')
  withdraw(@Param('id') id: string, @Body() body: EnrollDto): Promise<SafetyWellness> {
    return this.service.withdraw(id, body?.employeeName);
  }

  @Post('programs/:id/close')
  closeProgram(@Param('id') id: string): Promise<SafetyWellness> {
    return this.service.closeProgram(id);
  }

  @Post('exposures')
  recordExposure(@Body() body: ExposureDto): Promise<SafetyWellness> {
    return this.service.recordExposure(body);
  }

  @Post('exposures/:id/resolve')
  resolveExposure(@Param('id') id: string, @Body() body: ResolveDto): Promise<SafetyWellness> {
    return this.service.resolveExposure(id, body.action);
  }

  @Post('ergonomics')
  scheduleErgo(@Body() body: ErgoAssessmentDto): Promise<SafetyWellness> {
    return this.service.scheduleErgo(body);
  }

  @Post('ergonomics/:id/result')
  recordErgo(@Param('id') id: string, @Body() body: ErgoResultDto): Promise<SafetyWellness> {
    return this.service.recordErgo(id, body);
  }

  @Post('ergonomics/:id/recommendations/:index/done')
  recommendationDone(
    @Param('id') id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() body: NoteDto,
  ): Promise<SafetyWellness> {
    return this.service.completeRecommendation(id, index, body?.note);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
