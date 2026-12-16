import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export const WBS_TYPES = ['Phase', 'Activity', 'Task', 'Deliverable', 'Milestone'] as const;
export const WBS_STATUSES = ['Not Started', 'In Progress', 'Completed', 'On Hold'] as const;

export class PmWbsNodeDto {
  @IsString()
  @IsOptional()
  code?: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsIn(WBS_TYPES as unknown as string[])
  @IsOptional()
  type?: string;

  @IsString()
  @IsOptional()
  parentId?: string | null;

  @IsString()
  @IsOptional()
  projectId?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  progress?: number;

  @IsIn(WBS_STATUSES as unknown as string[])
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  startDate?: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  estimatedHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  actualHours?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  budget?: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  actualCost?: number;

  @IsString()
  @IsOptional()
  description?: string;
}

export class MoveWbsNodeDto {
  /** New parent; empty moves the node to the top level. */
  @IsString()
  @IsOptional()
  parentId?: string | null;
}

class SubtaskDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  hours?: number;
}

export class DecomposeWbsNodeDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SubtaskDto)
  subtasks: SubtaskDto[];
}

export class WbsProgressDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  progress: number;

  @IsNumber()
  @Min(0)
  @IsOptional()
  actualHours?: number;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class WbsDependenciesDto {
  @IsArray()
  @IsString({ each: true })
  dependencies: string[];
}

export class WbsAssignDto {
  @IsArray()
  @IsString({ each: true })
  resources: string[];
}

export class ImportWbsTemplateDto {
  @IsString()
  @IsNotEmpty()
  templateId: string;

  @IsString()
  @IsOptional()
  projectId?: string;
}
