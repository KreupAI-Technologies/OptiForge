import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComplianceAudit } from '../entities/compliance-audit.entity';
import { ComplianceLicense } from '../entities/compliance-license.entity';
import { ComplianceRegister } from '../entities/compliance-register.entity';
import { ComplianceReturn } from '../entities/compliance-return.entity';
import { DisciplinaryAction } from '../entities/disciplinary-action.entity';
import { HrGrievance } from '../entities/hr-grievance.entity';
import { PolicyViolation } from '../entities/policy-violation.entity';
import { ComplianceWorkflowController } from './compliance-workflow.controller';
import { ComplianceWorkflowService } from './compliance-workflow.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ComplianceReturn,
      ComplianceLicense,
      PolicyViolation,
      DisciplinaryAction,
      HrGrievance,
      ComplianceAudit,
      ComplianceRegister,
    ]),
  ],
  controllers: [ComplianceWorkflowController],
  providers: [ComplianceWorkflowService],
})
export class ComplianceWorkflowModule {}
