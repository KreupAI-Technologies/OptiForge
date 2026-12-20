import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ACTIVITY_STATUSES, ACTIVITY_TYPES } from './development-view';

export class SkillGapDto {
  @IsString()
  @MaxLength(120)
  skill!: string;

  @IsInt()
  @Min(0)
  @Max(5)
  currentLevel!: number;

  @IsInt()
  @Min(1)
  @Max(5)
  requiredLevel!: number;
}

class PlanFieldsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetRole?: string;

  @IsOptional()
  @IsUUID()
  successionPlanId?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  targetDate?: string;

  @IsOptional()
  @IsUUID()
  mentorEmployeeId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budget?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  objectives?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SkillGapDto)
  skillGaps?: SkillGapDto[];
}

/** POST hr/development-plans */
export class CreateDevelopmentPlanDto extends PlanFieldsDto {
  @IsUUID()
  employeeId!: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  targetDate!: string;
}

/** PATCH hr/development-plans/:id */
export class UpdateDevelopmentPlanDto extends PlanFieldsDto {}

/** POST hr/development-plans/:id/activities */
export class AddActivityDto {
  @IsString()
  @MaxLength(200)
  title!: string;

  @IsIn(ACTIVITY_TYPES as unknown as string[])
  type!: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  host?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

/** PATCH hr/development-plans/:id/activities/:activityId */
export class UpdateActivityDto {
  @IsOptional()
  @IsIn(ACTIVITY_STATUSES as unknown as string[])
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cost?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  host?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

/** POST hr/development-plans/:id/close */
export class ClosePlanDto {
  @IsIn(['completed', 'cancelled'])
  outcome!: 'completed' | 'cancelled';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
