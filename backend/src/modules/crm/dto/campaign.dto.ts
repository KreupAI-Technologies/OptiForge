import { PartialType } from '@nestjs/mapped-types';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/**
 * Body of POST crm/campaigns. Holds the crm_campaigns columns plus the
 * campaign-model names the CRM screens send (assignedToName, objective,
 * totalLeads, actualCost); the service stores those in owner, goals,
 * metrics and spent.
 */
export class CreateCampaignDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @IsOptional() @IsString() @MaxLength(50) type?: string;
  @IsOptional() @IsString() @MaxLength(50) status?: string;
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;

  @IsOptional() @IsNumber() @Min(0) budget?: number;
  @IsOptional() @IsNumber() @Min(0) spent?: number;
  /** Campaign-model name for `spent`. */
  @IsOptional() @IsNumber() @Min(0) actualCost?: number;

  @IsOptional() @IsObject() targetAudience?: Record<string, unknown>;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsObject({ each: true }) stages?: Record<
    string,
    unknown
  >[];
  @IsOptional() @IsObject() metrics?: Record<string, unknown>;
  @IsOptional() @IsObject() goals?: Record<string, unknown>;

  @IsOptional() @IsString() @MaxLength(255) owner?: string;
  /** Campaign-model name for `owner`. */
  @IsOptional() @IsString() @MaxLength(255) assignedToName?: string;
  /** Stored as goals.objective. */
  @IsOptional() @IsString() @MaxLength(2000) objective?: string;
  /** Planned audience; stored as metrics.totalLeads. */
  @IsOptional() @IsInt() @Min(0) totalLeads?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  tags?: string[];
}

/** Body of PUT crm/campaigns/:id: any subset of the create fields. */
export class UpdateCampaignDto extends PartialType(CreateCampaignDto) {}
