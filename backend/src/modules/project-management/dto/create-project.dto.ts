import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ProjectStatus, ProjectPriority } from '../../project/entities/project.entity';

export class ProjectTeamMemberDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  role?: string;

  /** Employee id, or a name typed by hand. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(100)
  allocation?: number;
}

export class ProjectDeliverableDto {
  /** Left out for a new deliverable. */
  @IsUUID()
  @IsOptional()
  id?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  type?: string;

  @IsDateString()
  @IsOptional()
  plannedDate?: string;

  @IsString()
  @IsOptional()
  @MaxLength(5000)
  details?: string;
}

export class CreateProjectDto {
  @IsString()
  projectName: string;

  @IsString()
  projectType: string;

  @IsString()
  customer: string;

  @IsString()
  location: string;

  @IsString()
  @IsOptional()
  salesOrderNumber?: string;

  @IsString()
  @IsOptional()
  projectManager?: string;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;

  @IsEnum(ProjectStatus)
  @IsOptional()
  status?: ProjectStatus;

  @IsNumber()
  @IsOptional()
  budget?: number;

  @IsEnum(ProjectPriority)
  @IsOptional()
  priority?: ProjectPriority;

  @IsDateString()
  @IsOptional()
  awardDate?: string;

  @IsString()
  @IsOptional()
  clientContactPerson?: string;

  @IsString()
  @IsOptional()
  clientContactEmail?: string;

  /** Agreed contract value; kept in the project's metadata. */
  @IsNumber()
  @IsOptional()
  contractValue?: number;

  /** Owning department name; kept in the project's metadata. */
  @IsString()
  @IsOptional()
  department?: string;

  @IsString()
  @IsOptional()
  @MaxLength(5000)
  description?: string;

  /** Scope, requirements and the planned team are kept in the project's metadata. */
  @IsString()
  @IsOptional()
  @MaxLength(10000)
  scope?: string;

  @IsString()
  @IsOptional()
  @MaxLength(10000)
  specialRequirements?: string;

  @IsString()
  @IsOptional()
  @MaxLength(10000)
  safetyRequirements?: string;

  @IsString()
  @IsOptional()
  @MaxLength(10)
  currency?: string;

  @IsArray()
  @IsOptional()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ProjectTeamMemberDto)
  team?: ProjectTeamMemberDto[];

  /** The workflow checklist set up on the project form. */
  @IsObject()
  @IsOptional()
  checklist?: Record<string, unknown>;

  /** The whole list: a planned deliverable left out of it is removed. */
  @IsArray()
  @IsOptional()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ProjectDeliverableDto)
  deliverables?: ProjectDeliverableDto[];
}
