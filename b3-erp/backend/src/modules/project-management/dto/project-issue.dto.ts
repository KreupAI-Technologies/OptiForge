import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export const ISSUE_TYPES = ['Issue', 'Risk'];
export const ISSUE_CATEGORIES = [
  'Technical',
  'Financial',
  'Resource',
  'Schedule',
  'Quality',
  'Safety',
  'Client',
];
export const ISSUE_LEVELS = ['Critical', 'High', 'Medium', 'Low'];
export const ISSUE_PROBABILITIES = ['Very High', 'High', 'Medium', 'Low'];
export const ISSUE_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed', 'Deferred'];
export const ISSUE_PRIORITIES = ['P1', 'P2', 'P3', 'P4'];

class IssueFieldsDto {
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsIn(ISSUE_TYPES) type?: string;
  @IsOptional() @IsIn(ISSUE_CATEGORIES) category?: string;
  @IsOptional() @IsString() @MaxLength(64) projectNumber?: string;
  @IsOptional() @IsString() @MaxLength(200) projectName?: string;
  @IsOptional() @IsString() @MaxLength(8000) description?: string;
  @IsOptional() @IsIn(ISSUE_LEVELS) impact?: string;
  @IsOptional() @IsIn(ISSUE_PROBABILITIES) probability?: string;
  @IsOptional() @IsIn(ISSUE_PRIORITIES) priority?: string;
  @IsOptional() @IsString() @MaxLength(120) assignedTo?: string;
  @IsOptional() @IsString() @MaxLength(20) targetDate?: string;
  @IsOptional() @IsString() @MaxLength(8000) mitigationPlan?: string;
  @IsOptional() @Type(() => Number) @IsNumber() costImpact?: number;
  @IsOptional() @Type(() => Number) @IsInt() scheduleImpact?: number;
}

export class CreateIssueDto extends IssueFieldsDto {
  @IsString() @MaxLength(200) title!: string;
}

export class UpdateIssueDto extends IssueFieldsDto {}

export class IssueCommentDto {
  @IsString() @MaxLength(4000) comment!: string;
  @IsOptional() @IsBoolean() isPrivate?: boolean;
}

export class IssueAssignDto {
  @IsString() @MaxLength(120) assignedTo!: string;
  @IsOptional() @IsString() @MaxLength(4000) comment?: string;
}

export class IssueStatusDto {
  @IsIn(ISSUE_STATUSES) status!: string;
  @IsOptional() @IsString() @MaxLength(4000) comment?: string;
}

export class IssueLinkDto {
  @IsString() @MaxLength(40) itemType!: string;
  @IsString() @MaxLength(120) itemId!: string;
  @IsOptional() @IsString() @MaxLength(40) relationshipType?: string;
}

export class IssueEscalateDto {
  @IsString() @MaxLength(120) escalateTo!: string;
  @IsString() @MaxLength(4000) reason!: string;
  @IsOptional() @IsIn(ISSUE_LEVELS) urgency?: string;
}

export class IssueResolveDto {
  @IsString() @MaxLength(8000) resolution!: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) actualCost?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) actualDays?: number;
  @IsOptional() @IsString() @MaxLength(8000) lessonsLearned?: string;
}

export class IssueCloseDto {
  @IsOptional() @IsString() @MaxLength(4000) closureNotes?: string;
  @IsBoolean() verified!: boolean;
}

export class IssueRootCauseDto {
  @IsString() @MaxLength(4000) rootCause!: string;
  @IsOptional() @IsString() @MaxLength(8000) analysis?: string;
  @IsOptional() @IsString() @MaxLength(8000) preventiveMeasures?: string;
}

export class IssueBulkDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @IsString({ each: true }) ids!: string[];
  @IsIn(['status', 'priority', 'assign', 'category']) action!:
    | 'status'
    | 'priority'
    | 'assign'
    | 'category';
  @IsString() @MaxLength(120) value!: string;
}
