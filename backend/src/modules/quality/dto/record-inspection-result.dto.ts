import { IsEnum, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InspectionResultEnum } from '../entities/inspection.entity';

/** Outcome of an inspection, recorded by the inspector. */
export class RecordInspectionResultDto {
  @ApiProperty({ enum: InspectionResultEnum })
  @IsEnum(InspectionResultEnum)
  result: InspectionResultEnum;

  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() acceptedQuantity?: number;
  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() rejectedQuantity?: number;
  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() reworkQuantity?: number;
  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() scrapQuantity?: number;
  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() criticalDefects?: number;
  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() majorDefects?: number;
  @ApiPropertyOptional() @IsInt() @Min(0) @IsOptional() minorDefects?: number;
  @ApiPropertyOptional() @IsString() @IsOptional() notes?: string;
  @ApiPropertyOptional() @IsString() @IsOptional() @MaxLength(255) inspectedByName?: string;
}
