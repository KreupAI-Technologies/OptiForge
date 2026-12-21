import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
export const GAP_PRIORITIES = ['High', 'Medium', 'Low'];
export const TRAINING_STATUSES = ['Planned', 'In Progress', 'Completed', 'Cancelled'];

export class AgentSkillDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  skillName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  category: string;

  @IsIn(SKILL_LEVELS)
  level: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(60)
  yearsExperience: number;

  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  certifications: string[];
}

export class AgentSkillsDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => AgentSkillDto)
  skills: AgentSkillDto[];
}

export class SkillRequirementDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  skill: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  requiredAgents: number;

  @IsOptional()
  @IsIn(SKILL_LEVELS)
  minimumLevel?: string;

  @IsOptional()
  @IsIn(GAP_PRIORITIES)
  priority?: string;
}

export class TrainingPlanDto {
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  agentIds: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  skill: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  category?: string;

  @IsOptional()
  @IsIn(SKILL_LEVELS)
  targetLevel?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string;
}

export class TrainingStatusDto {
  @IsIn(TRAINING_STATUSES)
  status: string;

  /** Certification earned, recorded on the skill when completing. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  certification?: string;
}
