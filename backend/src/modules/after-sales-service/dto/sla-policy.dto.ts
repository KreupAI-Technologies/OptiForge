import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SR_PRIORITIES, SR_TYPES } from '../entities/service-request-record.entity';

export class SlaEscalationStepDto {
  @IsInt()
  @Min(1)
  @Max(5)
  level!: number;

  @IsNumber()
  @Min(0.1)
  @Max(3)
  atPercent!: number;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  notifyTo?: string;
}

export class SlaPolicyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsIn(SR_PRIORITIES as unknown as string[])
  priority!: string;

  @IsOptional()
  @IsIn(SR_TYPES as unknown as string[])
  serviceType?: string;

  @IsInt()
  @Min(1)
  @Max(720)
  responseTimeHours!: number;

  @IsInt()
  @Min(1)
  @Max(2160)
  resolutionTimeHours!: number;

  @IsOptional()
  @IsBoolean()
  businessHours?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SlaEscalationStepDto)
  escalationRules?: SlaEscalationStepDto[];

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
