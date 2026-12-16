import {
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  AdjustmentReasonStatus,
  AdjustmentReasonType,
} from '../entities/adjustment-reason.entity';

export class CreateAdjustmentReasonDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  code: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ enum: AdjustmentReasonType })
  @IsEnum(AdjustmentReasonType)
  @IsOptional()
  reasonType?: AdjustmentReasonType;

  @ApiPropertyOptional({ enum: AdjustmentReasonStatus })
  @IsEnum(AdjustmentReasonStatus)
  @IsOptional()
  status?: AdjustmentReasonStatus;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  requiresApproval?: boolean;

  @ApiPropertyOptional()
  @IsNumber()
  @Min(0)
  @IsOptional()
  @Type(() => Number)
  approvalThreshold?: number;
}

export class UpdateAdjustmentReasonDto extends PartialType(CreateAdjustmentReasonDto) {}
