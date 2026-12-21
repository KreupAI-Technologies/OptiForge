import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export const CHANGE_TYPES = ['standard', 'normal', 'emergency'];
export const LEVELS = ['low', 'medium', 'high'];
export const RCA_METHODS = [
  '5 Whys',
  'Fishbone Diagram',
  'Fault Tree Analysis',
  'Pareto Analysis',
  'Timeline Analysis',
];
export const SEVERITIES = ['low', 'medium', 'high', 'critical'];

export class ChangeFieldsDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  justification?: string;

  @IsOptional()
  @IsIn(CHANGE_TYPES)
  changeType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @IsIn(LEVELS)
  riskLevel?: string;

  @IsOptional()
  @IsIn(LEVELS)
  impact?: string;

  @IsOptional()
  @IsDateString()
  plannedStartDate?: string;

  @IsOptional()
  @IsDateString()
  plannedEndDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  requestedBy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedGroup?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedTo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  changeManager?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  implementationPlan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  backoutPlan?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  testPlan?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  affectedCIs?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(60)
  relatedProblemId?: string;
}

/** title and description are required on create (checked by the service). */
export class CreateChangeDto extends ChangeFieldsDto {
  /** Submit for approval straight away instead of saving a draft. */
  @IsOptional()
  @IsBoolean()
  submit?: boolean;
}

export class ItilNotesDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class ItilReasonDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  reason: string;
}

export class CompleteChangeDto {
  @IsBoolean()
  successful: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class ItilNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(4000)
  content: string;
}

export class StartRcaDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  analyst: string;

  @IsIn(RCA_METHODS)
  method: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignedGroup?: string;
}

export class RootCauseDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(8000)
  rootCause: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  workaround?: string;

  /** Also publish a known-error record with the workaround. */
  @IsOptional()
  @IsBoolean()
  documentKnownError?: boolean;

  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: string;
}

export class NotifyIncidentDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  message?: string;
}
