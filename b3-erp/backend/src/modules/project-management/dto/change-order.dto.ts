import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const CHANGE_TYPES = [
  'Scope Change',
  'Design Change',
  'Material Change',
  'Schedule Change',
  'Other',
];
export const CHANGE_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'];
export const REQUESTER_ROLES = ['Client', 'Project Manager', 'Engineer', 'Site Supervisor'];

class ChangeOrderFieldsDto {
  @IsOptional()
  @IsIn(CHANGE_TYPES)
  changeType?: string;

  @IsOptional()
  @IsIn(CHANGE_PRIORITIES)
  priority?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  reason?: string;

  /** Cost added to (or, negative, taken from) the project budget on approval. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  impactOnCost?: number;

  /** Days added to (or taken from) the project end date on approval. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-3650)
  @Max(3650)
  impactOnSchedule?: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  requestedBy?: string;

  @IsOptional()
  @IsIn(REQUESTER_ROLES)
  requestedByRole?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  remarks?: string;
}

export class CreateChangeOrderDto extends ChangeOrderFieldsDto {
  /** Project id (uuid) or project code. */
  @IsString()
  @MaxLength(64)
  projectId!: string;

  @IsString()
  @MaxLength(200)
  title!: string;

  /** Submit straight away instead of saving a draft. */
  @IsOptional()
  submit?: boolean;
}

export class UpdateChangeOrderDto extends ChangeOrderFieldsDto {}

export class ChangeOrderDecisionDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  remarks?: string;
}

export class ChangeOrderImplementationDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  progress!: number;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class ChangeOrderBulkDto {
  @IsIn(['submit', 'approve', 'reject', 'delete'])
  action!: 'submit' | 'approve' | 'reject' | 'delete';

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsString({ each: true })
  ids!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  remarks?: string;
}

export class ChangeOrderNotifyDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsEmail({}, { each: true })
  recipients!: string[];

  @IsString()
  @MaxLength(200)
  subject!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  message?: string;

  @IsOptional()
  includeDetails?: boolean;
}
