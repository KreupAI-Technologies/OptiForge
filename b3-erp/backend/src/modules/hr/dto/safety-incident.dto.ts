import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ReportIncidentDto {
  @IsDateString()
  incidentDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  incidentTime?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  location: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  department?: string;

  @IsIn(['minor', 'moderate', 'serious', 'critical'])
  severity: string;

  @IsIn(['injury', 'near-miss', 'property-damage', 'fire', 'spill', 'environmental', 'other'])
  type: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  description: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  employeeInvolved?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  witnessCount?: number;

  @IsOptional()
  @IsBoolean()
  medicalAttention?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  daysLost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  immediateAction?: string;
}

export class StartInvestigationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  investigator: string;
}

export class CorrectiveActionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  action: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  owner: string;

  @IsDateString()
  dueDate: string;

  @IsOptional()
  @IsIn(['corrective', 'preventive'])
  kind?: 'corrective' | 'preventive';
}

export class RecordFindingsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  rootCause: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  daysLost?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CorrectiveActionDto)
  actions: CorrectiveActionDto[];
}

export class CompleteActionDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
