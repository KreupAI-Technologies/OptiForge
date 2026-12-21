import {
  IsArray,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { InstallationToolStatus } from '../entities/installation-tool.entity';

export const TOOL_CATEGORIES = ['Power Tool', 'Hand Tool', 'Safety Gear', 'Measuring'] as const;
export const TOOL_CONDITIONS = ['Good', 'Fair', 'Poor'] as const;
export const RETURN_OUTCOMES = ['RETURNED', 'DAMAGED', 'LOST'] as const;

export class CreateInstallationToolDto {
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._\-\/]{1,59}$/, {
    message: 'code must be 2-60 letters, digits or . _ - /',
  })
  code: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  name: string;

  @IsIn(TOOL_CATEGORIES)
  @IsOptional()
  category?: string;

  @IsIn(TOOL_CONDITIONS)
  @IsOptional()
  condition?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

export class UpdateInstallationToolDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  @IsOptional()
  name?: string;

  @IsIn(TOOL_CATEGORIES)
  @IsOptional()
  category?: string;

  @IsIn(TOOL_CONDITIONS)
  @IsOptional()
  condition?: string;

  /** Stores may move a tool between available, maintenance and missing; issue/return go through deployments. */
  @IsEnum(InstallationToolStatus)
  @IsOptional()
  status?: InstallationToolStatus;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  notes?: string;
}

export class IssueToolDto {
  /** Tool code from the register. */
  @IsString()
  @MinLength(1)
  toolId: string;

  @IsString()
  @MinLength(1)
  projectId: string;

  @IsString()
  @IsOptional()
  @MaxLength(60)
  condition?: string;

  @IsString()
  @IsOptional()
  @MaxLength(120)
  issuedBy?: string;
}

export class IssueToolsDto {
  @IsString()
  @MinLength(1)
  projectId: string;

  @IsArray()
  @IsString({ each: true })
  toolIds: string[];
}

export class ReturnToolDto {
  @IsString()
  @MinLength(1)
  deploymentId: string;

  @IsString()
  @IsOptional()
  @MaxLength(60)
  condition?: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  depreciation?: number;

  @IsIn(RETURN_OUTCOMES)
  @IsOptional()
  outcome?: (typeof RETURN_OUTCOMES)[number];

  @IsString()
  @IsOptional()
  @MaxLength(120)
  returnedBy?: string;
}
