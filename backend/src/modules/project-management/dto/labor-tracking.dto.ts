import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

export class ImportLaborRowsDto {
  @ApiProperty({
    description:
      'Spreadsheet rows keyed by header (Date, Project, Work Package, Workers, Hours, ...)',
    type: 'array',
    items: { type: 'object' },
  })
  @IsArray()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  rows: Record<string, unknown>[];
}

export class LaborDecisionDto {
  @ApiPropertyOptional({ description: 'Approval notes, or the reason when rejecting' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
