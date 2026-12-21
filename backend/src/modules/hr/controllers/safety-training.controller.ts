import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SafetyTrainingService } from '../services/safety-training.service';
import { SafetyTraining } from '../entities/safety-training.entity';
import {
  CompleteTrainingDto,
  MeetingDto,
  MemberDto,
  MinutesDto,
  NoteDto,
  PolicyDto,
  ReasonDto,
  ReviseDto,
  ScheduleTrainingDto,
} from '../dto/safety-management.dto';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';

@ApiTags('HR - Safety Management')
@Controller('hr/safety-trainings')
export class SafetyTrainingController {
  constructor(private readonly service: SafetyTrainingService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('recordType') recordType?: string,
    @Query('status') status?: string,
  ): Promise<SafetyTraining[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), recordType, status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<SafetyTraining> {
    return this.service.findOne(id);
  }

  @Post('policies')
  createPolicy(@Body() body: PolicyDto): Promise<SafetyTraining> {
    return this.service.createPolicy(body);
  }

  @Put('policies/:id')
  updatePolicy(@Param('id') id: string, @Body() body: PolicyDto): Promise<SafetyTraining> {
    return this.service.updatePolicy(id, body);
  }

  @Post('policies/:id/publish')
  publish(@Param('id') id: string): Promise<SafetyTraining> {
    return this.service.publishPolicy(id);
  }

  @Post('policies/:id/revise')
  revise(@Param('id') id: string, @Body() body: ReviseDto): Promise<SafetyTraining> {
    return this.service.revisePolicy(id, body.changeNote);
  }

  @Post('policies/:id/acknowledge')
  acknowledge(@Param('id') id: string): Promise<SafetyTraining> {
    return this.service.acknowledgePolicy(id);
  }

  @Post(':id/retire')
  retire(@Param('id') id: string, @Body() body: ReasonDto): Promise<SafetyTraining> {
    return this.service.retire(id, body.reason);
  }

  @Post('sessions')
  scheduleTraining(@Body() body: ScheduleTrainingDto): Promise<SafetyTraining> {
    return this.service.scheduleTraining(body);
  }

  @Post('sessions/:id/complete')
  completeTraining(
    @Param('id') id: string,
    @Body() body: CompleteTrainingDto,
  ): Promise<SafetyTraining> {
    return this.service.completeTraining(id, body);
  }

  @Post('sessions/:id/cancel')
  cancelTraining(@Param('id') id: string, @Body() body: ReasonDto): Promise<SafetyTraining> {
    return this.service.cancelTraining(id, body.reason);
  }

  @Post('committee/members')
  addMember(@Body() body: MemberDto): Promise<SafetyTraining> {
    return this.service.addMember(body);
  }

  @Post('committee/members/:id/end-term')
  endTerm(@Param('id') id: string, @Body() body: ReasonDto): Promise<SafetyTraining> {
    return this.service.endTerm(id, body.reason);
  }

  @Post('committee/meetings')
  scheduleMeeting(@Body() body: MeetingDto): Promise<SafetyTraining> {
    return this.service.scheduleMeeting(body);
  }

  @Post('committee/meetings/:id/minutes')
  minutes(@Param('id') id: string, @Body() body: MinutesDto) {
    return this.service.recordMinutes(id, body);
  }

  @Post('committee/actions/:id/complete')
  completeAction(@Param('id') id: string, @Body() body: NoteDto): Promise<SafetyTraining> {
    return this.service.completeAction(id, body?.note);
  }

  /** Procedures keep the generic create / update. */
  @Post()
  create(
    @Body(new EntityBodyPipe(SafetyTraining)) body: Partial<SafetyTraining> & { companyId: string },
  ): Promise<SafetyTraining> {
    return this.service.create({ ...body, companyId: companyOr(body.companyId, 'company-1') });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(SafetyTraining)) body: Partial<SafetyTraining>,
  ): Promise<SafetyTraining> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
