import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const ENGAGEMENT_TYPES = [
  'qbr',
  'meeting',
  'review',
  'audit',
  'training',
  'development',
  'survey',
  'event',
] as const;
/** Types whose completion must record a 0-100 score. */
export const SCORED_ENGAGEMENTS = ['review', 'survey'];

class EngagementDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  supplierName?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(255, { each: true })
  attendees?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  agenda?: string;
}

export class CreateEngagementDto extends EngagementDetailsDto {
  @ApiProperty({ enum: ENGAGEMENT_TYPES })
  @IsIn(ENGAGEMENT_TYPES)
  type: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  subject: string;

  @ApiProperty({ example: '2027-01-15' })
  @IsDateString()
  scheduledDate: string;
}

export class UpdateEngagementDto extends EngagementDetailsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledDate?: string;
}

export class CompleteEngagementDto {
  @ApiProperty({ description: 'What was agreed / found' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  outcome: string;

  @ApiPropertyOptional({ minimum: 0, maximum: 100 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  score?: number;
}

export class CancelEngagementDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  reason: string;
}

export class AddActionItemDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  owner?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dueDate?: string;
}

export class UpdateActionItemDto {
  @ApiProperty()
  @IsBoolean()
  done: boolean;
}
