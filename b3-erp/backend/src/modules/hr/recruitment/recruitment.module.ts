import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Department } from '../entities/department.entity';
import { Designation } from '../entities/designation.entity';
import { Employee } from '../entities/employee.entity';
import { JoinerModule } from '../onboarding/joiner.module';
import { RecruitmentController } from './recruitment.controller';
import { CandidateInterview, JobCandidate, JobOffer, JobRequisition } from './recruitment.entity';
import { RecruitmentService } from './recruitment.service';

/** HR recruitment: requisitions through hire. Imported by HrModule. */
@Module({
  imports: [
    JoinerModule,
    TypeOrmModule.forFeature([
      JobRequisition,
      JobCandidate,
      CandidateInterview,
      JobOffer,
      Employee,
      Department,
      Designation,
    ]),
  ],
  controllers: [RecruitmentController],
  providers: [RecruitmentService],
  exports: [RecruitmentService],
})
export class RecruitmentModule {}
