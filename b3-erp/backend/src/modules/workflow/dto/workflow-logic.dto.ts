import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class BranchRuleDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({
    description: 'Branches with condition groups and THEN/ELSE actions (validated by the service)',
  })
  @IsArray()
  @ArrayMaxSize(50)
  branches: Record<string, unknown>[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  defaultAction?: string;
}

export class UpdateBranchRuleDto extends PartialType(BranchRuleDto) {
  @ApiPropertyOptional({ enum: ['draft', 'active', 'inactive'] })
  @IsOptional()
  @IsIn(['draft', 'active', 'inactive'])
  status?: string;
}

export class TestDataDto {
  @ApiProperty({ description: 'Sample record the rule reads (dotted paths allowed)' })
  @IsObject()
  data: Record<string, unknown>;
}

export class TestScenarioDto {
  @ApiProperty()
  @IsUUID()
  ruleId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty()
  @IsObject()
  mockData: Record<string, unknown>;

  @ApiProperty({ description: 'Branch name the data should take, or "default"' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  expectedBranch: string;
}

export class UpdateTestScenarioDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  mockData?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  expectedBranch?: string;
}

export const RECOVERY_ACTIONS = ['retry', 'skip', 'fallback', 'notify', 'manual'];

export class ErrorPolicyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ description: 'Regular expression matched against the error message' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  errorPattern: string;

  @ApiProperty({ enum: ['critical', 'high', 'medium', 'low'] })
  @IsIn(['critical', 'high', 'medium', 'low'])
  severity: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(20)
  maxRetries: number;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(86_400_000)
  retryDelayMs: number;

  @ApiProperty({ enum: RECOVERY_ACTIONS, isArray: true })
  @IsArray()
  @IsIn(RECOVERY_ACTIONS, { each: true })
  recoveryActions: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  fallbackWorkflow?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationChannels?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdateErrorPolicyDto extends PartialType(ErrorPolicyDto) {}

export class ResolveFailureDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  resolution: string;
}

export class CreateVersionDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  changeDescription: string;
}
