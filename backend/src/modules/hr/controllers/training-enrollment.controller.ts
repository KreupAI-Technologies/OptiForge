import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TrainingEnrollmentService } from '../services/training-enrollment.service';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';

import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { companyOr } from '../../../common/tenancy/tenant-context';

/** Seat, decision and outcome move only through /hr/training/* (TrainingWorkflowService). */
const WORKFLOW_OWNED = {
  deny: [
    'status',
    'score',
    'passed',
    'certification',
    'certificateId',
    'decidedBy',
    'decidedAt',
    'decisionNote',
    'completedAt',
    'attendance',
    'progress',
    'programId',
    'scheduleId',
  ],
};
@ApiTags('HR - TrainingEnrollment')
@Controller('hr/training-enrollments')
export class TrainingEnrollmentController {
  constructor(private readonly service: TrainingEnrollmentService) {}

  @Get()
  findAll(
    @Query('companyId') companyId: string,
    @Query('status') status?: string,
  ): Promise<TrainingEnrollment[]> {
    return this.service.findAll(companyOr(companyId, 'company-1'), status);
  }

  @Get(':id')
  findOne(@Param('id') id: string): Promise<TrainingEnrollment> {
    return this.service.findOne(id);
  }

  @Post()
  create(
    @Body(new EntityBodyPipe(TrainingEnrollment, WORKFLOW_OWNED))
    body: Partial<TrainingEnrollment> & { companyId: string },
  ): Promise<TrainingEnrollment> {
    return this.service.create({
      ...body,
      companyId: companyOr(body.companyId, 'company-1'),
    });
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new EntityBodyPipe(TrainingEnrollment, WORKFLOW_OWNED)) body: Partial<TrainingEnrollment>,
  ): Promise<TrainingEnrollment> {
    return this.service.update(id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string): Promise<{ success: boolean }> {
    await this.service.remove(id);
    return { success: true };
  }
}
