import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ProjectPriority, ProjectStatus } from '../../project/entities/project.entity';

export class CloneProjectDto {
  @IsString() @MaxLength(200) name!: string;
  /** Leave empty to number the copy from the project sequence. */
  @IsOptional() @IsString() @MaxLength(50) projectCode?: string;
  @IsOptional() @IsBoolean() includeBudget?: boolean;
  /** Shift the copy's dates so it starts here (keeps the duration). */
  @IsOptional() @IsDateString() newStartDate?: string;
}

export class ArchiveProjectDto {
  @IsString() @MaxLength(2000) reason!: string;
}

export class ProjectNoteDto {
  @IsString() @MaxLength(4000) text!: string;
  @IsOptional() @IsString() @MaxLength(40) category?: string;
  @IsOptional() @IsBoolean() pinned?: boolean;
}

export class BulkUpdateProjectsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsString({ each: true }) ids!: string[];
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsEnum(ProjectPriority) priority?: ProjectPriority;
  @IsOptional() @IsString() @MaxLength(120) projectManager?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class AssignManagerDto {
  @IsString() @MaxLength(120) projectManager!: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export const PROJECT_LIST_SCOPES = ['active', 'archived', 'all'] as const;
export class ProjectListQuery {
  @IsOptional() @IsIn(PROJECT_LIST_SCOPES as unknown as string[]) scope?: string;
  @IsOptional() @Type(() => String) @IsString() search?: string;
}
