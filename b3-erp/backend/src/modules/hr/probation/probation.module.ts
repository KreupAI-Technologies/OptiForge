import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee } from '../entities/employee.entity';
import { ProbationReview } from '../entities/probation-review.entity';
import { ProbationController } from './probation.controller';
import { ProbationService } from './probation.service';

@Module({
  imports: [TypeOrmModule.forFeature([ProbationReview, Employee])],
  controllers: [ProbationController],
  providers: [ProbationService],
})
export class ProbationModule {}
