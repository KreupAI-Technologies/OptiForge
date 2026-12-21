import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CertificationTracking } from '../entities/certification-tracking.entity';
import { TrainingAttendance } from '../entities/training-attendance.entity';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';
import { TrainingProgram } from '../entities/training-program.entity';
import { TrainingSchedule } from '../entities/training-schedule.entity';
import { TrainingWaitlist } from '../entities/training-waitlist.entity';
import { TrainingWorkflowController } from './training-workflow.controller';
import { TrainingInsightsController } from './training-insights.controller';
import { TrainingWorkflowService } from './training-workflow.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TrainingProgram,
      TrainingSchedule,
      TrainingEnrollment,
      TrainingAttendance,
      TrainingWaitlist,
      CertificationTracking,
    ]),
  ],
  controllers: [TrainingWorkflowController, TrainingInsightsController],
  providers: [TrainingWorkflowService],
  exports: [TrainingWorkflowService],
})
export class TrainingWorkflowModule {}
