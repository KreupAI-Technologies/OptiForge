import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * A department (or category) budget for a fiscal year. Only the amount is set
 * here: committed and spent are maintained by purchase-order approval, cancel
 * and close (services/budget-commitment.ts).
 */
export class CreateProcurementBudgetDto {
  @ApiProperty({ description: 'Department or category name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional({ enum: ['department', 'category'] })
  @IsOptional()
  @IsIn(['department', 'category'])
  budgetType?: string;

  @ApiPropertyOptional({ description: 'e.g. 2026 or FY2026-27' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  fiscalYear?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  budget: number;

  /** Ignored: the signed-in user's company is used. */
  @ApiPropertyOptional({ deprecated: true })
  @IsOptional()
  @IsString()
  companyId?: string;
}

export class UpdateProcurementBudgetDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({ enum: ['department', 'category'] })
  @IsOptional()
  @IsIn(['department', 'category'])
  budgetType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  fiscalYear?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  budget?: number;

  @ApiPropertyOptional({ description: 'Why the amount changes; kept in the history of the budget' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  adjustmentReason?: string;
}
