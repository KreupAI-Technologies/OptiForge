import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PrismaModule } from '../../prisma/prisma.module';
import { Employee } from '../entities/employee.entity';
import { JoinerController } from './joiner.controller';
import { JoinerService } from './joiner.service';

/** HR new-joiner onboarding. Imported by HrModule and RecruitmentModule. */
@Module({
  imports: [PrismaModule, TypeOrmModule.forFeature([Employee])],
  controllers: [JoinerController],
  providers: [JoinerService],
  exports: [JoinerService],
})
export class JoinerModule {}
