import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PrismaModule } from '../../prisma/prisma.module';
import { Employee } from '../entities/employee.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveType } from '../entities/leave-type.entity';
import { ExitController } from './exit.controller';
import { ExitService } from './exit.service';

/** HR employee exits. Imported by HrModule. */
@Module({
  imports: [PrismaModule, TypeOrmModule.forFeature([Employee, LeaveBalance, LeaveType])],
  controllers: [ExitController],
  providers: [ExitService],
  exports: [ExitService],
})
export class ExitModule {}
