import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class FileReturnDto {
  @IsDateString()
  filingDate!: string;

  @IsOptional()
  @IsString()
  challanNumber?: string;

  @IsOptional()
  @IsString()
  acknowledgmentNumber?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalPaid?: number;

  @IsOptional()
  @IsString()
  remarks?: string;
}

export class LicenseRenewalDto {
  @IsOptional()
  @IsString()
  applicationNumber?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  renewalCost?: number;

  @IsOptional()
  @IsDateString()
  submissionDeadline?: string;

  @IsOptional()
  @IsString()
  assignedTo?: string;
}

export class CompleteRenewalDto {
  @IsDateString()
  newExpiryDate!: string;

  @IsOptional()
  @IsString()
  number?: string;
}

export class ViolationActionDto {
  @IsIn([
    'verbal_warning',
    'written_warning',
    'final_warning',
    'suspension',
    'termination',
    'counselling',
  ])
  actionType!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  justification!: string;

  @IsOptional()
  @IsDateString()
  suspensionStartDate?: string;

  @IsOptional()
  @IsDateString()
  suspensionEndDate?: string;
}

export class FileGrievanceDto {
  @IsString()
  @IsNotEmpty()
  employeeName!: string;

  @IsOptional()
  @IsString()
  employeeId?: string;

  @IsOptional()
  @IsString()
  department?: string;

  @IsString()
  @IsNotEmpty()
  category!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description!: string;

  @IsIn(['critical', 'high', 'medium', 'low'])
  priority!: string;

  @IsOptional()
  isAnonymous?: boolean;
}

export class AssignDto {
  @IsString()
  @IsNotEmpty()
  assignedTo!: string;
}

export class ResolveDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  resolutionDetails!: string;
}

export class CompleteAuditDto {
  @IsInt()
  @Min(0)
  findings!: number;

  @IsInt()
  @Min(0)
  criticalFindings!: number;

  @IsNumber()
  @Min(0)
  @Max(100)
  complianceScore!: number;

  @IsOptional()
  @IsDateString()
  nextAuditDue?: string;
}

export class CompleteRegisterDto {
  @IsDateString()
  completedOn!: string;
}
