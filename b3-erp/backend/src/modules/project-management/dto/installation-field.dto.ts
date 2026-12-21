import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ReadinessStatus } from '../entities/site-readiness.entity';
import { InstallationStatus } from '../entities/installation-task.entity';

/** A field supervisor verifies one site-readiness check. */
export class UpdateReadinessDto {
  @IsEnum(ReadinessStatus)
  @IsOptional()
  status?: ReadinessStatus;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;

  /** Attachment ids (attachments module) of photos taken for this check. */
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  photos?: string[];
}

/** Add an extra check to a project's site-readiness list. */
export class CreateReadinessDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  item: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

/** Add an installation task to a project's field feed. */
export class CreateInstallationTaskDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  taskName: string;

  @IsString()
  @IsOptional()
  installerId?: string;
}

/** Update an installation task's progress, status, evidence or snag notes. */
export class UpdateInstallationTaskDto {
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  progress?: number;

  @IsEnum(InstallationStatus)
  @IsOptional()
  status?: InstallationStatus;

  /** Attachment ids (attachments module) logged as completion evidence. */
  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  completionPhotos?: string[];

  @IsString()
  @IsOptional()
  @MaxLength(4000)
  snagNotes?: string;
}

/** Installer team confirms it reached the site. */
export class ConfirmAttendanceDto {
  @IsNumber()
  @Min(0)
  @IsOptional()
  manpowerCount?: number;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

/** Field supervisor declares installation work on site complete. */
export class CompleteSiteDto {
  @IsString()
  @IsOptional()
  @MaxLength(4000)
  notes?: string;
}
