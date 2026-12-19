import {
  IsString,
  IsEnum,
  IsNotEmpty,
  IsDateString,
  IsNumber,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EvaluationPeriod } from '../entities/vendor-evaluation.entity';

export class CreateVendorEvaluationDto {
  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  evaluationDate: string;

  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  evaluationPeriodStart: string;

  @ApiProperty()
  @IsDateString()
  @IsNotEmpty()
  evaluationPeriodEnd: string;

  @ApiProperty({ enum: EvaluationPeriod })
  @IsEnum(EvaluationPeriod)
  @IsNotEmpty()
  evaluationPeriod: EvaluationPeriod;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  vendorName: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vendorCode?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  vendorCategory?: string;

  /** Ignored when signed in: the evaluator is the signed-in user. */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  evaluatorId?: string;

  /** Ignored when signed in: the evaluator is the signed-in user. */
  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  evaluatorName?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  qualityScore: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  deliveryScore: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  priceScore: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  responsivenessScore: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(100)
  @Type(() => Number)
  complianceScore: number;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  recommendations?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notes?: string;
}

export class UpdateVendorEvaluationDto extends CreateVendorEvaluationDto {}

export class VendorEvaluationResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  evaluationNumber: string;

  @ApiProperty()
  evaluationDate: Date;

  @ApiProperty()
  vendorName: string;

  @ApiProperty()
  evaluationPeriod: string;

  @ApiProperty()
  overallScore: number;

  @ApiProperty()
  performanceGrade: string;

  @ApiProperty()
  status: string;

  @ApiProperty()
  isApproved: boolean;

  @ApiProperty()
  createdAt: Date;
}
