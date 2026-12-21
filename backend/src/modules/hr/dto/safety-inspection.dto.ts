import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ScheduleInspectionDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsIn([
    'Internal',
    'Regulatory',
    'Compliance',
    'Fire',
    'Electrical',
    'Machine guarding',
    'Housekeeping',
    'Other',
  ])
  auditType: string;
  @IsString() @IsNotEmpty() @MaxLength(200) area: string;
  @IsOptional() @IsString() @MaxLength(100) department?: string;
  @IsString() @IsNotEmpty() @MaxLength(200) auditor: string;
  @IsDateString() scheduledDate: string;
  @IsOptional()
  @IsIn(['One-off', 'Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'])
  frequency?: string;
  @IsOptional() @IsIn(['Low', 'Medium', 'High', 'Critical']) priority?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class FindingInputDto {
  @IsString() @IsNotEmpty() @MaxLength(300) title: string;
  @IsIn(['Low', 'Medium', 'High', 'Critical']) severity: string;
  @IsString() @IsNotEmpty() @MaxLength(200) assignedTo: string;
  @IsDateString() dueDate: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
}

export class CompleteInspectionDto {
  @Type(() => Number) @IsNumber() @Min(0) @Max(100) score: number;
  @IsOptional() @IsDateString() completedDate?: string;
  @IsOptional() @IsString() @MaxLength(2000) remarks?: string;
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FindingInputDto)
  findings?: FindingInputDto[];
}

export class CancelInspectionDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) reason: string;
}

export class ResolveFindingDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) correction: string;
}

export class VerifyFindingDto {
  @IsBoolean() accepted: boolean;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
