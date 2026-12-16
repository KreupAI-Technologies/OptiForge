import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee } from '../entities/employee.entity';
import { PerformanceGoal } from '../entities/performance-goal.entity';
import { PerformanceReview } from '../entities/performance-review.entity';
import { ReviewCycle } from '../entities/review-cycle.entity';
import { PerformanceWorkflowController } from './performance-workflow.controller';
import { PerformanceWorkflowService } from './performance-workflow.service';

@Module({
  imports: [TypeOrmModule.forFeature([ReviewCycle, PerformanceReview, PerformanceGoal, Employee])],
  controllers: [PerformanceWorkflowController],
  providers: [PerformanceWorkflowService],
})
export class PerformanceWorkflowModule {}
