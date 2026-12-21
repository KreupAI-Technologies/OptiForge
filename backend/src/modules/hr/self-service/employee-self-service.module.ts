import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attachment } from '../../attachments/entities/attachment.entity';
import { Attendance } from '../entities/attendance.entity';
import { CertificateRequest } from '../entities/certificate-request.entity';
import { Employee } from '../entities/employee.entity';
import { HrDocument } from '../entities/hr-document.entity';
import { HrGrievance } from '../entities/hr-grievance.entity';
import { PoshComplaint } from '../entities/posh-complaint.entity';
import { LeaveApplication } from '../entities/leave-application.entity';
import { LeaveBalance } from '../entities/leave-balance.entity';
import { LeaveType } from '../entities/leave-type.entity';
import { SalarySlip } from '../entities/salary-slip.entity';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';
import { TrainingProgram } from '../entities/training-program.entity';
import { LeaveApplicationService } from '../services/leave-application.service';
import { TrainingWorkflowModule } from '../training/training-workflow.module';
import { EmployeeSelfServiceController } from './employee-self-service.controller';
import { EmployeeSelfServiceService } from './employee-self-service.service';
import { MyConcernsService } from './my-concerns.service';

/** Employee self-service (hr/me): the signed-in employee's own profile, leave, payslips, attendance, documents, requests, training, grievances and POSH complaints. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Employee,
      LeaveType,
      LeaveBalance,
      LeaveApplication,
      SalarySlip,
      Attendance,
      HrDocument,
      Attachment,
      CertificateRequest,
      TrainingEnrollment,
      TrainingProgram,
      HrGrievance,
      PoshComplaint,
    ]),
    TrainingWorkflowModule,
  ],
  controllers: [EmployeeSelfServiceController],
  providers: [EmployeeSelfServiceService, LeaveApplicationService, MyConcernsService],
})
export class EmployeeSelfServiceModule {}
