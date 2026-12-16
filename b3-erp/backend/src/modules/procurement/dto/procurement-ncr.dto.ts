import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsDateString,
  MaxLength,
  Min,
} from 'class-validator';

export const NCR_SEVERITIES = ['minor', 'major', 'critical'] as const;
export const NCR_STATUSES = [
  'open',
  'investigating',
  'capa',
  'verification',
  'closed',
  'cancelled',
] as const;
export const NCR_DISPOSITIONS = ['use_as_is', 'rework', 'return_to_supplier', 'scrap'] as const;

export type NcrStatus = (typeof NCR_STATUSES)[number];

/** Details of a supplier non-conformance that can be edited until it is closed. */
class NcrDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ enum: NCR_SEVERITIES })
  @IsOptional()
  @IsIn(NCR_SEVERITIES)
  severity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  supplier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  rootCause?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  correctiveAction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  containmentAction?: string;

  @ApiPropertyOptional({ enum: NCR_DISPOSITIONS })
  @IsOptional()
  @IsIn(NCR_DISPOSITIONS)
  disposition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  quantityAffected?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  assignedTo?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class UpdateNcrDto extends NcrDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;
}

export class CreateNcrDto extends NcrDetailsDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title: string;

  @ApiPropertyOptional({ description: 'Inspection the NCR was raised from' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  inspectionId?: string;
}

/** Moves an NCR along its lifecycle; the login decides who acted. */
export class TransitionNcrDto {
  @ApiProperty({ enum: NCR_STATUSES })
  @IsIn(NCR_STATUSES)
  status: NcrStatus;

  @ApiPropertyOptional({ description: 'Required to move to capa if not already recorded' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  rootCause?: string;

  @ApiPropertyOptional({ description: 'Required to move to verification if not already recorded' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  correctiveAction?: string;

  @ApiPropertyOptional({ description: 'Required to close: how the fix was verified' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  verificationNotes?: string;

  @ApiPropertyOptional({ enum: NCR_DISPOSITIONS })
  @IsOptional()
  @IsIn(NCR_DISPOSITIONS)
  disposition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
